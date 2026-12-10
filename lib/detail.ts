import "server-only";
import { db } from "@/lib/supabase/admin";
import { getReport, getTurns, type Interview } from "@/lib/interviews";

/** Everything the detail screen needs, with audio exposed only via the access-checked route. */
export async function loadDetail(iv: Interview) {
  const [turns, report, rating] = await Promise.all([
    getTurns(iv.id),
    getReport(iv.id),
    db().from("report_ratings").select("score, comment").eq("interview_id", iv.id).maybeSingle(),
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
    rating: (rating.data as { score: number; comment: string | null } | null) ?? null,
  };
}
