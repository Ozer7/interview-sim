import "server-only";
import { db, AUDIO_BUCKET } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { HttpError, isStaff, type Profile } from "@/lib/auth";
import { capDayBounds, DAILY_CAP } from "@/lib/time";
import { callGemini, parseJson } from "@/lib/gemini";
import { REPORT_VERSION, TRANSCRIBE_INSTRUCTION, TRANSCRIBE_VERSION, reportPrompt } from "@/lib/prompts";
import { buildMeasures, type AnswerMeasures } from "@/lib/measures";

export type Interview = {
  id: string;
  owner_id: string;
  interview_type: string;
  target_role: string | null;
  length: 3 | 5;
  questions: string[];
  status: "in_progress" | "completed" | "ended_early" | "failed";
  failure_reason: string | null;
  deleted_by_user: boolean;
  deleted_at: string | null;
  started_at: string;
  ended_at: string | null;
  last_activity_at: string;
};

export type Turn = {
  id: string;
  interview_id: string;
  ord: number;
  main_index: number;
  followup_index: number;
  kind: "question" | "followup";
  question_text: string;
  live_transcript: string | null;
  answer_transcript: string | null;
  audio_path: string | null;
  time_to_start_ms: number | null;
  answer_length_ms: number | null;
  auto_ended: boolean;
  created_at: string;
};

export type ReportAnswer = {
  ord: number;
  turnId: string;
  label: string;
  question: string;
  note: string;
  quote: string;
  measures: AnswerMeasures;
};

export type Report = {
  interview_id: string;
  status: "pending" | "ready" | "failed";
  summary: string | null;
  answers: ReportAnswer[] | null;
  fixes: { answer_ord: number; title: string; detail: string }[] | null;
  totals: { fillers: number; avgAnswerSec: number; longStarts: number; answers: number } | null;
  prompt_version: string | null;
  model: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STALE_MS = 15 * 60 * 1000;

/**
 * Loads an interview the caller may see (spec P1). Users see only their own, non-deleted
 * interviews; team and instructor accounts see all. Anything else is a plain 404, so a
 * user can't even learn that another user's interview exists.
 */
export async function getInterviewFor(profile: Profile, id: string): Promise<Interview> {
  if (!UUID.test(id)) throw new HttpError(404, "not_found", "Interview not found.");
  const { data } = await db().from("interviews").select("*").eq("id", id).maybeSingle();
  const iv = data as Interview | null;
  const ok = iv && (isStaff(profile) || (iv.owner_id === profile.id && !iv.deleted_by_user));
  if (!iv || !ok) throw new HttpError(404, "not_found", "Interview not found.");
  return markIfStale(iv);
}

export async function getOwnActiveInterview(profile: Profile, id: string): Promise<Interview> {
  const iv = await getInterviewFor(profile, id);
  if (iv.owner_id !== profile.id) throw new HttpError(404, "not_found", "Interview not found.");
  if (iv.status !== "in_progress") {
    throw new HttpError(409, "not_active", "This interview has already ended.");
  }
  return iv;
}

/** A tab closed mid-interview leaves it in progress; after 15 quiet minutes it's "ended early". */
export async function markIfStale(iv: Interview): Promise<Interview> {
  if (iv.status === "in_progress" && Date.now() - new Date(iv.last_activity_at).getTime() > STALE_MS) {
    const { data } = await db()
      .from("interviews")
      .update({ status: "ended_early", ended_at: iv.last_activity_at })
      .eq("id", iv.id)
      .eq("status", "in_progress")
      .select("*")
      .maybeSingle();
    return (data as Interview) ?? { ...iv, status: "ended_early" };
  }
  return iv;
}

export async function closeStaleFor(ownerId: string | null) {
  let q = db()
    .from("interviews")
    .select("id, last_activity_at")
    .eq("status", "in_progress")
    .lt("last_activity_at", new Date(Date.now() - STALE_MS).toISOString());
  if (ownerId) q = q.eq("owner_id", ownerId);
  const { data } = await q;
  for (const row of data ?? []) {
    await db()
      .from("interviews")
      .update({ status: "ended_early", ended_at: row.last_activity_at })
      .eq("id", row.id)
      .eq("status", "in_progress");
  }
}

/** Spec A3: 3 started interviews per calendar day; failed ones don't count; staff are exempt. */
export async function capStatus(profile: Profile) {
  const { start, end } = capDayBounds();
  const { count } = await db()
    .from("interviews")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", profile.id)
    .neq("status", "failed")
    .gte("started_at", start.toISOString())
    .lt("started_at", end.toISOString());
  const used = count ?? 0;
  const exempt = isStaff(profile);
  return {
    used,
    cap: DAILY_CAP,
    remaining: exempt ? null : Math.max(0, DAILY_CAP - used),
    exempt,
    blocked: !exempt && used >= DAILY_CAP,
    resetsAt: end.toISOString(),
  };
}

export async function getTurns(interviewId: string): Promise<Turn[]> {
  const { data } = await db().from("turns").select("*").eq("interview_id", interviewId).order("ord");
  return (data ?? []) as Turn[];
}

export function audioPathFor(iv: Pick<Interview, "id" | "owner_id">, ord: number) {
  return `${iv.owner_id}/${iv.id}/${ord}.wav`;
}

/** Verbatim transcription of one answer's audio (keeps every "um"). Returns "" if silent. */
export async function transcribeAudio(interviewId: string, audioPath: string): Promise<string> {
  const { data, error } = await db().storage.from(AUDIO_BUCKET).download(audioPath);
  if (error || !data) throw new Error(`Audio not found: ${audioPath}`);
  const bytes = Buffer.from(await data.arrayBuffer());
  const text = await callGemini({
    step: "transcription",
    promptVersion: TRANSCRIBE_VERSION,
    interviewId,
    parts: [
      { text: TRANSCRIBE_INSTRUCTION },
      { inlineData: { mimeType: "audio/wav", data: bytes.toString("base64") } },
    ],
    logInput: { instruction: TRANSCRIBE_INSTRUCTION, audio: audioPath, bytes: bytes.length },
    fast: true,
    temperature: 0,
    timeoutMs: 45_000,
  });
  return text.trim();
}

/** Fills in any missing verbatim transcripts. Falls back to the live transcript if transcription fails. */
export async function ensureTranscripts(turns: Turn[]): Promise<Turn[]> {
  return Promise.all(
    turns.map(async (t) => {
      if (t.answer_transcript != null || !t.audio_path) return t;
      try {
        const text = await transcribeAudio(t.interview_id, t.audio_path);
        const answer = text || t.live_transcript || "";
        await db().from("turns").update({ answer_transcript: answer }).eq("id", t.id);
        return { ...t, answer_transcript: answer };
      } catch {
        return t;
      }
    }),
  );
}

export const transcriptOf = (t: Turn) => (t.answer_transcript ?? t.live_transcript ?? "").trim();

export function turnLabel(t: Turn) {
  return t.followup_index === 0 ? `Question ${t.main_index + 1}` : `Question ${t.main_index + 1} · follow-up ${t.followup_index}`;
}

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** If the model's "quote" isn't really in the transcript, replace it with a real excerpt. */
function verifyQuote(quote: string | null | undefined, transcript: string): string {
  if (quote && normalize(transcript).includes(normalize(quote)) && normalize(quote).length > 0) return quote.trim();
  const words = transcript.split(/\s+/).filter(Boolean);
  return words.slice(0, Math.min(14, words.length)).join(" ") + (words.length > 14 ? "…" : "");
}

/**
 * Builds the feedback report (spec F1–F4). The four measures are computed here from the
 * saved timings and the verbatim transcript; the AI writes the notes, judges rambling and
 * filler "like", and picks the 3 fixes.
 */
export async function generateReport(iv: Interview): Promise<Report> {
  let turns = await getTurns(iv.id);
  if (turns.length === 0) throw new HttpError(409, "no_answers", "No answers were recorded, so there's nothing to report.");

  await db()
    .from("reports")
    .upsert({ interview_id: iv.id, status: "pending", error: null, started_at: new Date().toISOString(), finished_at: null });

  try {
    turns = await ensureTranscripts(turns);
    const p = reportPrompt({
      role: iv.target_role,
      answers: turns.map((t, i) => ({
        ord: i + 1,
        label: turnLabel(t),
        question: t.question_text,
        transcript: transcriptOf(t),
        answerSeconds: (t.answer_length_ms ?? 0) / 1000,
        timeToStartSeconds: t.time_to_start_ms == null ? null : t.time_to_start_ms / 1000,
      })),
    });
    const raw = await callGemini({
      step: "report",
      promptVersion: REPORT_VERSION,
      interviewId: iv.id,
      system: p.system,
      parts: [{ text: p.user }],
      logInput: { system: p.system, user: p.user },
      json: p.schema,
      timeoutMs: 50_000,
      temperature: 0.4,
    });
    type Out = {
      summary: string;
      answers: {
        ord: number; note: string; quote: string; like_filler_count: number;
        rambling: boolean; rambling_quote: string | null; rambling_reason: string | null;
      }[];
      fixes: { answer_ord: number; title: string; detail: string }[];
    };
    const out = parseJson<Out>(raw);
    if (!Array.isArray(out.fixes) || out.fixes.length < 3) throw new Error("The analyzer did not return 3 fixes.");

    const answers: ReportAnswer[] = turns.map((t, i) => {
      const a = out.answers?.find((x) => x.ord === i + 1) ?? out.answers?.[i];
      const transcript = transcriptOf(t);
      return {
        ord: i + 1,
        turnId: t.id,
        label: turnLabel(t),
        question: t.question_text,
        note: a?.note ?? "No note was produced for this answer.",
        quote: verifyQuote(a?.quote, transcript),
        measures: buildMeasures({
          transcript,
          answerLengthMs: t.answer_length_ms ?? 0,
          timeToStartMs: t.time_to_start_ms,
          likeCount: a?.like_filler_count ?? 0,
          rambling: !!a?.rambling,
          ramblingQuote: a?.rambling ? verifyQuote(a?.rambling_quote, transcript) : null,
          ramblingReason: a?.rambling_reason ?? null,
        }),
      };
    });
    const fixes = out.fixes.slice(0, 3).map((f) => ({
      answer_ord: Math.min(Math.max(1, Number(f.answer_ord) || 1), answers.length),
      title: f.title,
      detail: f.detail,
    }));
    const totals = {
      answers: answers.length,
      fillers: answers.reduce((s, a) => s + a.measures.fillers.total, 0),
      avgAnswerSec: Math.round(answers.reduce((s, a) => s + a.measures.answerLength.seconds, 0) / answers.length),
      longStarts: answers.filter((a) => a.measures.timeToStart.flagged).length,
    };
    const { data, error } = await db()
      .from("reports")
      .upsert({
        interview_id: iv.id,
        status: "ready",
        summary: out.summary,
        answers,
        fixes,
        totals,
        prompt_version: REPORT_VERSION,
        model: env.geminiModel(),
        error: null,
        finished_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as Report;
  } catch (e) {
    const message = e instanceof HttpError ? e.message : String((e as Error)?.message ?? e).slice(0, 500);
    await db()
      .from("reports")
      .upsert({ interview_id: iv.id, status: "failed", error: message, finished_at: new Date().toISOString() });
    throw new HttpError(502, "report_failed", "We couldn't produce your report. Your interview is saved — press Retry.");
  }
}

export async function getReport(interviewId: string): Promise<Report | null> {
  const { data } = await db().from("reports").select("*").eq("interview_id", interviewId).maybeSingle();
  return (data as Report) ?? null;
}
