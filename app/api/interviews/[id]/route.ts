import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, isStaff, requireApiProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { getInterviewFor, getReport, getTurns } from "@/lib/interviews";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  const [turns, report, rating] = await Promise.all([
    getTurns(iv.id),
    getReport(iv.id),
    db().from("report_ratings").select("score, comment, created_at").eq("interview_id", iv.id).maybeSingle(),
  ]);
  const payload: Record<string, unknown> = {
    interview: iv,
    turns: turns.map((t) => ({ ...t, audio_url: t.audio_path ? `/api/audio/${t.id}` : null, audio_path: undefined })),
    report,
    rating: rating.data ?? null,
  };
  if (isStaff(profile)) {
    const { data } = await db().from("ai_calls").select("*").eq("interview_id", iv.id).order("created_at");
    payload.aiCalls = data ?? [];
  }
  return NextResponse.json(payload);
});

/** H3: removes it from the owner's History only. Nothing is erased; Team view still shows it. */
export const DELETE = handle(async (_req: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  if (iv.owner_id !== profile.id) throw new HttpError(403, "not_owner", "Only the owner can delete an interview from their History.");
  if (iv.status === "in_progress") throw new HttpError(409, "in_progress", "End the interview before deleting it.");
  await db().from("interviews").update({ deleted_by_user: true, deleted_at: new Date().toISOString() }).eq("id", iv.id);
  return NextResponse.json({ ok: true });
});
