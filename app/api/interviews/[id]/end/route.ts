import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { getInterviewFor } from "@/lib/interviews";
import { finishInterview } from "@/lib/end";

type Ctx = { params: Promise<{ id: string }> };

/** I7: ends when questions run out ("completed") or on End interview ("ended_early"). */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  if (iv.owner_id !== profile.id) throw new HttpError(404, "not_found", "Interview not found.");
  const { reason } = await request.json().catch(() => ({}));
  const r = await finishInterview(iv.id, reason === "completed" ? "completed" : "ended_early");
  return NextResponse.json({ status: r.status ?? iv.status, answers: r.answers });
});
