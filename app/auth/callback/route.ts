import { publicOrigin } from "@/lib/origin";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAuth } from "@/lib/supabase/server";
import { loadProfile } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  if (!code) return NextResponse.redirect(`${origin}/signin?error=cancelled`);

  const supabase = await supabaseAuth();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/signin?error=failed`);

  const profile = await loadProfile(data.user); // creates the account record on first sign-in
  const dest = profile.notice_accepted_at ? next : `/notice?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(`${origin}${dest}`);
}
