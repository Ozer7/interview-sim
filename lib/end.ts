import "server-only";
import { db } from "@/lib/supabase/admin";

/** Moves an in-progress interview to a final status. Never overwrites a final status. */
export async function finishInterview(id: string, status: "completed" | "ended_early" | "failed", reason?: string) {
  const { count } = await db().from("turns").select("id", { count: "exact", head: true }).eq("interview_id", id);
  // "Completed" only if answers were actually given; otherwise it ended early.
  const final = status === "completed" && !count ? "ended_early" : status;
  const { data } = await db()
    .from("interviews")
    .update({
      status: final,
      ended_at: new Date().toISOString(),
      failure_reason: final === "failed" ? (reason ?? "AI service error") : null,
    })
    .eq("id", id)
    .eq("status", "in_progress")
    .select("status")
    .maybeSingle();
  return { status: (data?.status as string) ?? null, answers: count ?? 0 };
}
