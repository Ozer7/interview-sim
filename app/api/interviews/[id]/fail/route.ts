import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { getInterviewFor } from "@/lib/interviews";
import { finishInterview } from "@/lib/end";

type Ctx = { params: Promise<{ id: string }> };

/** After an AI error and one failed retry: save as failed with whatever was captured. */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  if (iv.owner_id !== profile.id) throw new HttpError(404, "not_found", "Interview not found.");
  const { reason } = await request.json().catch(() => ({}));
  const r = await finishInterview(iv.id, "failed", typeof reason === "string" ? reason.slice(0, 300) : undefined);
  return NextResponse.json({ status: r.status ?? iv.status, answers: r.answers });
});
