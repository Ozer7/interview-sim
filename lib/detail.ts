import "server-only";
import { db } from "@/lib/supabase/admin";
import { getReport, getTurns, type Interview } from "@/lib/interviews";

/** Everything the detail screen needs, with audio exposed only via the access-checked route. */
/**
 * The owner's most recent earlier interview that has a finished report, for "Compared to last time".
 * Only the per-answer measures are returned.
 */
async function loadPrevious(iv: Interview) {
  const { data: earlier } = await db()
    .from("interviews")
    .select("id, started_at")
    .eq("owner_id", iv.owner_id)
    .eq("deleted_by_user", false)
    .in("status", ["completed", "ended_early"])
    .lt("started_at", iv.started_at)
    .order("started_at", { ascending: false })
    .limit(5);
  for (const e of earlier ?? []) {
    const r = await getReport(e.id);
    const answers = (r?.status === "ready" ? (r.answers as any[] | null) : null) ?? [];
    if (answers.length) return { id: e.id as string, started_at: e.started_at as string, answers: answers.map((a) => ({ measures: a.measures })) };
  }
  return null;
}

export async function loadDetail(iv: Interview, opts: { withPrevious?: boolean } = {}) {
  const [turns, report, rating, previous] = await Promise.all([
    getTurns(iv.id),
    getReport(iv.id),
    db().from("report_ratings").select("score, comment").eq("interview_id", iv.id).maybeSingle(),
    opts.withPrevious ? loadPrevious(iv).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    interview: {
      id: iv.id, target_role: iv.target_role, length: iv.length, status: iv.status, started_at: iv.started_at,
      ended_at: iv.ended_at, deleted_by_user: iv.deleted_by_user, failure_reason: iv.failure_reason,
    },
    turns: turns.map((t) => ({
      id: t.id, ord: t.ord, main_index: t.main_index, followup_index: t.followup_index, question_text: t.question_text,
      live_transcript: t.live_transcript, answer_transcript: t.answer_transcript,
      audio_url: t.audio_path ? `/api/audio/${t.id}` : null,
      time_to_start_ms: t.time_to_start_ms, answer_length_ms: t.answer_length_ms, auto_ended: t.auto_ended,
    })),
    report: report as any,
    previous,
    rating: (rating.data as { score: number; comment: string | null } | null) ?? null,
  };
}
