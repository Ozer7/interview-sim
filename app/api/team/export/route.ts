import { NextResponse } from "next/server";
import { handle, requireApiProfile } from "@/lib/auth";
import { exportAll, requireStaff } from "@/lib/team";

export const maxDuration = 60;

export const GET = handle(async () => {
  const profile = await requireApiProfile();
  requireStaff(profile);
  const data = await exportAll();
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="interview-simulator-export-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
