import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { getInterviewFor, getReport } from "@/lib/interviews";

type Ctx = { params: Promise<{ id: string }> };

/** F5: the owner rates the report 1–5 with an optional comment. */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  if (iv.owner_id !== profile.id) throw new HttpError(403, "not_owner", "Only the person interviewed can rate the report.");
  const report = await getReport(iv.id);
  if (report?.status !== "ready") throw new HttpError(409, "no_report", "There's no report to rate yet.");
  const b = await request.json().catch(() => ({}));
  const score = Number(b.score);
  if (!Number.isInteger(score) || score < 1 || score > 5) throw new HttpError(400, "bad_score", "Pick a score from 1 to 5.");
  const comment = typeof b.comment === "string" ? b.comment.trim().slice(0, 2000) || null : null;
  const { error } = await db()
    .from("report_ratings")
    .upsert({ interview_id: iv.id, user_id: profile.id, score, comment, created_at: new Date().toISOString() });
  if (error) throw new HttpError(500, "save_failed", "We couldn't save your rating. Please try again.");
  return NextResponse.json({ ok: true, rating: { score, comment } });
});
