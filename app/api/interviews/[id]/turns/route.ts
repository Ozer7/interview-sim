import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { audioPathFor, getOwnActiveInterview, getTurns, transcribeAudio, transcriptOf } from "@/lib/interviews";
import { callGemini, parseJson } from "@/lib/gemini";
import { FOLLOWUP_VERSION, followupPrompt } from "@/lib/prompts";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

const TRANSITIONS = ["Thank you. Let's move on.", "Okay, thanks. Next question.", "Thanks. Moving on."];

/**
 * Save one answer and return what the interviewer says next (spec I2–I4, I7).
 * Idempotent per turn number, so the browser can safely retry after a network error.
 */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getOwnActiveInterview(profile, (await ctx.params).id);
  const b = await request.json().catch(() => ({}));

  const ord = Number(b.ord);
  const mainIndex = Number(b.mainIndex);
  const followupIndex = Number(b.followupIndex);
  const questionText = String(b.questionText ?? "").slice(0, 600);
  if (!Number.isInteger(ord) || ord < 0) throw new HttpError(400, "bad_ord", "Invalid turn number.");
  if (!Number.isInteger(mainIndex) || mainIndex < 0 || mainIndex >= iv.questions.length) throw new HttpError(400, "bad_question", "Invalid question.");
  if (![0, 1, 2].includes(followupIndex) || !questionText) throw new HttpError(400, "bad_question", "Invalid question.");

  const existing = await getTurns(iv.id);
  if (ord > existing.length) throw new HttpError(409, "out_of_order", "An earlier answer is missing.");

  const audioPath = b.audioUploaded ? audioPathFor(iv, ord) : null;
  let live = String(b.liveTranscript ?? "").trim().slice(0, 20000);
  let verbatim: string | null = null;

  // Spec: never move on with an empty answer. If the browser heard nothing, check the audio.
  if (!live) {
    if (audioPath) {
      try {
        verbatim = await transcribeAudio(iv.id, audioPath);
      } catch {
        verbatim = "";
      }
    }
    if (!verbatim) {
      return NextResponse.json({ error: "empty_answer", message: "We didn't catch any words." }, { status: 422 });
    }
    live = verbatim;
  }

  const row = {
    interview_id: iv.id,
    ord,
    main_index: mainIndex,
    followup_index: followupIndex,
    kind: followupIndex === 0 ? "question" : "followup",
    question_text: questionText,
    live_transcript: live,
    answer_transcript: verbatim,
    audio_path: audioPath,
    time_to_start_ms: Number.isFinite(b.timeToStartMs) ? Math.max(0, Math.round(b.timeToStartMs)) : null,
    answer_length_ms: Number.isFinite(b.answerLengthMs) ? Math.max(0, Math.round(b.answerLengthMs)) : 0,
    auto_ended: !!b.autoEnded,
  };
  const { data: saved, error } = await db().from("turns").upsert(row, { onConflict: "interview_id,ord" }).select("*").single();
  if (error || !saved) throw new HttpError(500, "save_failed", "We couldn't save that answer. Please try again.");
  await db().from("interviews").update({ last_activity_at: new Date().toISOString() }).eq("id", iv.id);

  if (b.endAfter) return NextResponse.json({ saved: true, next: { action: "end" } });

  // Follow-ups (I3): always 1 after a main answer, a 2nd only if something is still missing.
  if (followupIndex < 2) {
    const thread = [...existing.filter((t) => t.main_index === mainIndex && t.ord < ord), saved]
      .sort((a, c) => a.ord - c.ord)
      .map((t) => ({ question: t.question_text, answer: transcriptOf(t) }));
    const p = followupPrompt({
      role: iv.target_role,
      mainQuestion: iv.questions[mainIndex],
      thread,
      followupsSoFar: followupIndex,
      required: followupIndex === 0,
    });
    let followup: string | null = null;
    try {
      const raw = await callGemini({
        step: "followup",
        promptVersion: FOLLOWUP_VERSION,
        interviewId: iv.id,
        system: p.system,
        parts: [{ text: p.user }],
        logInput: { system: p.system, user: p.user },
        json: p.schema,
        fast: true,
        temperature: 0.6,
        timeoutMs: 12_000,
      });
      followup = parseJson<{ followup: string | null }>(raw).followup?.trim() || null;
    } catch {
      throw new HttpError(502, "ai_failed", "The AI interviewer didn't respond.");
    }
    if (followupIndex === 0 && !followup) throw new HttpError(502, "ai_failed", "The AI interviewer didn't respond.");
    if (followup) {
      return NextResponse.json({
        saved: true,
        next: { action: "ask", mainIndex, followupIndex: followupIndex + 1, text: followup, spoken: followup },
      });
    }
  }

  if (mainIndex + 1 < iv.questions.length) {
    const q = iv.questions[mainIndex + 1];
    const t = TRANSITIONS[(mainIndex + 1) % TRANSITIONS.length];
    return NextResponse.json({
      saved: true,
      next: { action: "ask", mainIndex: mainIndex + 1, followupIndex: 0, text: q, spoken: `${t} ${q}` },
    });
  }
  return NextResponse.json({ saved: true, next: { action: "end" } });
});
