import "server-only";
import { db } from "@/lib/supabase/admin";
import { HttpError, isStaff, type Profile } from "@/lib/auth";
import { closeStaleFor } from "@/lib/interviews";

export function requireStaff(profile: Profile) {
  if (!isStaff(profile)) throw new HttpError(404, "not_found", "Not found.");
}

export type TeamRow = {
  id: string;
  owner_email: string;
  owner_name: string | null;
  target_role: string | null;
  length: number;
  status: string;
  failure_reason: string | null;
  deleted_by_user: boolean;
  started_at: string;
  ended_at: string | null;
  answers: number;
  rating: number | null;
  report_status: string | null;
  cost_usd: number;
  ai_errors: number;
};

/** T1: every interview from every user, including failed and user-deleted ones. */
export async function teamInterviews(): Promise<TeamRow[]> {
  await closeStaleFor(null);
  const [{ data: ivs }, { data: profiles }, { data: turns }, { data: ratings }, { data: reports }, { data: calls }] =
    await Promise.all([
      db().from("interviews").select("id, owner_id, target_role, length, status, failure_reason, deleted_by_user, started_at, ended_at").order("started_at", { ascending: false }),
      db().from("profiles").select("id, email, name"),
      db().from("turns").select("interview_id"),
      db().from("report_ratings").select("interview_id, score"),
      db().from("reports").select("interview_id, status"),
      db().from("ai_calls").select("interview_id, cost_usd, error"),
    ]);
  const byId = <T extends { id: string }>(rows: T[] | null) => new Map((rows ?? []).map((r) => [r.id, r]));
  const owners = byId(profiles);
  const count = new Map<string, number>();
  (turns ?? []).forEach((t) => count.set(t.interview_id, (count.get(t.interview_id) ?? 0) + 1));
  const cost = new Map<string, number>();
  const errs = new Map<string, number>();
  (calls ?? []).forEach((c) => {
    if (!c.interview_id) return;
    cost.set(c.interview_id, (cost.get(c.interview_id) ?? 0) + Number(c.cost_usd ?? 0));
    if (c.error) errs.set(c.interview_id, (errs.get(c.interview_id) ?? 0) + 1);
  });
  const rating = new Map((ratings ?? []).map((r) => [r.interview_id, r.score as number]));
  const rep = new Map((reports ?? []).map((r) => [r.interview_id, r.status as string]));
  return (ivs ?? []).map((iv) => ({
    id: iv.id,
    owner_email: owners.get(iv.owner_id)?.email ?? "(unknown)",
    owner_name: owners.get(iv.owner_id)?.name ?? null,
    target_role: iv.target_role,
    length: iv.length,
    status: iv.status,
    failure_reason: iv.failure_reason,
    deleted_by_user: iv.deleted_by_user,
    started_at: iv.started_at,
    ended_at: iv.ended_at,
    answers: count.get(iv.id) ?? 0,
    rating: rating.get(iv.id) ?? null,
    report_status: rep.get(iv.id) ?? null,
    cost_usd: cost.get(iv.id) ?? 0,
    ai_errors: errs.get(iv.id) ?? 0,
  }));
}

/** T3: started, completed, failed; average rating; average AI cost per interview. */
export function summarize(rows: TeamRow[]) {
  const rated = rows.filter((r) => r.rating != null);
  return {
    started: rows.length,
    completed: rows.filter((r) => r.status === "completed").length,
    endedEarly: rows.filter((r) => r.status === "ended_early").length,
    failed: rows.filter((r) => r.status === "failed").length,
    inProgress: rows.filter((r) => r.status === "in_progress").length,
    users: new Set(rows.map((r) => r.owner_email)).size,
    avgRating: rated.length ? rated.reduce((s, r) => s + (r.rating ?? 0), 0) / rated.length : null,
    ratings: rated.length,
    avgCost: rows.length ? rows.reduce((s, r) => s + r.cost_usd, 0) / rows.length : 0,
    totalCost: rows.reduce((s, r) => s + r.cost_usd, 0),
  };
}

/** T2: everything needed to rerun the analyzer offline (D2), without audio. */
export async function exportAll() {
  const [ivs, profiles, turns, reports, ratings, calls] = await Promise.all([
    db().from("interviews").select("*").order("started_at"),
    db().from("profiles").select("id, email, name, role, first_sign_in_at, notice_accepted_at"),
    db().from("turns").select("id, interview_id, ord, main_index, followup_index, kind, question_text, live_transcript, answer_transcript, time_to_start_ms, answer_length_ms, auto_ended, created_at").order("ord"),
    db().from("reports").select("*"),
    db().from("report_ratings").select("*"),
    db().from("ai_calls").select("*").order("created_at"),
  ]);
  const group = <T extends { interview_id: string | null }>(rows: T[] | null) => {
    const m = new Map<string, T[]>();
    (rows ?? []).forEach((r) => { if (r.interview_id) m.set(r.interview_id, [...(m.get(r.interview_id) ?? []), r]); });
    return m;
  };
  const t = group(turns.data), c = group(calls.data);
  const rep = new Map((reports.data ?? []).map((r) => [r.interview_id, r]));
  const rat = new Map((ratings.data ?? []).map((r) => [r.interview_id, r]));
  const users = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  return {
    exported_at: new Date().toISOString(),
    format: "interview-simulator-export-v1",
    note: "Audio is not included. Each interview has everything needed to rerun the analyzer with a new prompt.",
    interviews: (ivs.data ?? []).map((iv) => ({
      ...iv,
      owner: users.get(iv.owner_id) ?? null,
      turns: t.get(iv.id) ?? [],
      report: rep.get(iv.id) ?? null,
      rating: rat.get(iv.id) ?? null,
      ai_calls: c.get(iv.id) ?? [],
    })),
  };
}
