import { NextResponse, type NextRequest } from "next/server";
import { getOptionalProfile } from "@/lib/auth";
import { getInterviewFor } from "@/lib/interviews";
import { finishInterview } from "@/lib/end";

type Ctx = { params: Promise<{ id: string }> };

/** Sent by the browser (sendBeacon) when the tab closes mid-interview. Answers stay saved. */
export async function POST(_req: NextRequest, ctx: Ctx) {
  try {
    const profile = await getOptionalProfile();
    if (profile) {
      const iv = await getInterviewFor(profile, (await ctx.params).id);
      if (iv.owner_id === profile.id) await finishInterview(iv.id, "ended_early");
    }
  } catch {
    // Best effort only; stale interviews are also closed after 15 minutes.
  }
  return new NextResponse(null, { status: 204 });
}
