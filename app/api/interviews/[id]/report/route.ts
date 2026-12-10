import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { generateReport, getInterviewFor, getReport } from "@/lib/interviews";

export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  return NextResponse.json({ report: await getReport(iv.id) });
});

/** Generates the report, or retries a failed one (spec F1, "Report cannot be produced"). */
export const POST = handle(async (_req: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  if (iv.status === "in_progress") throw new HttpError(409, "in_progress", "The interview hasn't ended yet.");
  const existing = await getReport(iv.id);
  if (existing?.status === "ready") return NextResponse.json({ report: existing });
  if (existing?.status === "pending" && Date.now() - new Date(existing.started_at).getTime() < 100_000) {
    return NextResponse.json({ report: existing }, { status: 202 });
  }
  const report = await generateReport(iv);
  return NextResponse.json({ report });
});
