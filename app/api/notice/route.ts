import { publicOrigin } from "@/lib/origin";
import { NextResponse, type NextRequest } from "next/server";
import { handle, requireApiProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { safeNext } from "@/lib/safe-next";

// Spec A4: record when the user accepted the recording notice.
export const POST = handle(async (request: NextRequest) => {
  const profile = await requireApiProfile({ allowNoNotice: true });
  if (!profile.notice_accepted_at) {
    await db().from("profiles").update({ notice_accepted_at: new Date().toISOString() }).eq("id", profile.id);
  }
  const isForm = (request.headers.get("content-type") ?? "").includes("form");
  if (isForm) {
    const form = await request.formData();
    const next = safeNext(String(form.get("next") ?? ""));
    return NextResponse.redirect(new URL(next, publicOrigin(request)), { status: 303 });
  }
  return NextResponse.json({ ok: true });
});
