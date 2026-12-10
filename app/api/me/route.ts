import { NextResponse } from "next/server";
import { handle, isStaff, requireApiProfile } from "@/lib/auth";
import { capStatus } from "@/lib/interviews";

export const GET = handle(async () => {
  const profile = await requireApiProfile({ allowNoNotice: true });
  return NextResponse.json({
    email: profile.email,
    name: profile.name,
    role: profile.role,
    staff: isStaff(profile),
    noticeAccepted: !!profile.notice_accepted_at,
    cap: await capStatus(profile),
  });
});
