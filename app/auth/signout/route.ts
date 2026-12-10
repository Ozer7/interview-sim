import { publicOrigin } from "@/lib/origin";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAuth } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await supabaseAuth();
  await supabase.auth.signOut();
  return NextResponse.redirect(`${publicOrigin(request)}/`, { status: 303 });
}
