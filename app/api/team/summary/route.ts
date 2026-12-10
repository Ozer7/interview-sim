import { NextResponse } from "next/server";
import { handle, requireApiProfile } from "@/lib/auth";
import { requireStaff, summarize, teamInterviews } from "@/lib/team";

export const GET = handle(async () => {
  const profile = await requireApiProfile();
  requireStaff(profile);
  return NextResponse.json(summarize(await teamInterviews()));
});
