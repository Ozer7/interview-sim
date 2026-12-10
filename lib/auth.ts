import "server-only";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { supabaseAuth } from "@/lib/supabase/server";
import { db } from "@/lib/supabase/admin";

export type Role = "user" | "team" | "instructor";

export type Profile = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  first_sign_in_at: string;
  notice_accepted_at: string | null;
};

export const isStaff = (p: Pick<Profile, "role">) => p.role === "team" || p.role === "instructor";

async function currentUser(): Promise<User | null> {
  const supabase = await supabaseAuth();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

/**
 * Loads the profile for a signed-in user, creating it on first sign-in.
 * The role is re-read from the staff table every time, so editing that table
 * takes effect on the next page load (spec A6).
 */
export async function loadProfile(user: User): Promise<Profile> {
  const email = (user.email ?? "").toLowerCase();
  const meta = user.user_metadata ?? {};
  const name: string | null = meta.full_name ?? meta.name ?? null;
  const googleSub: string | null =
    user.identities?.find((i) => i.provider === "google")?.id ?? meta.provider_id ?? meta.sub ?? null;

  const { data: staffRow } = await db().from("staff").select("role").ilike("email", email).maybeSingle();
  const role: Role = (staffRow?.role as Role) ?? "user";

  const { data: existing } = await db().from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!existing) {
    const { data, error } = await db()
      .from("profiles")
      .insert({ id: user.id, email, name, google_sub: googleSub, role })
      .select("*")
      .single();
    if (error) {
      // Two tabs signing in at once: the other one created it.
      const { data: again } = await db().from("profiles").select("*").eq("id", user.id).single();
      return again as Profile;
    }
    return data as Profile;
  }
  if (existing.role !== role || existing.email !== email || (name && existing.name !== name)) {
    const { data } = await db()
      .from("profiles")
      .update({ role, email, name: name ?? existing.name })
      .eq("id", user.id)
      .select("*")
      .single();
    return (data ?? existing) as Profile;
  }
  return existing as Profile;
}

/** For pages: signed in and notice accepted, or redirect. */
export async function requirePageProfile(next: string): Promise<Profile> {
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  const profile = await loadProfile(user);
  if (!profile.notice_accepted_at) redirect(`/notice?next=${encodeURIComponent(next)}`);
  return profile;
}

/** For the notice page: signed in, notice not required yet. */
export async function requireSignedInProfile(next: string): Promise<Profile> {
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return loadProfile(user);
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** For API routes. Throws HttpError, which `handle()` turns into JSON. */
export async function requireApiProfile(opts: { allowNoNotice?: boolean } = {}): Promise<Profile> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "signed_out", "Please sign in.");
  const profile = await loadProfile(user);
  if (!opts.allowNoNotice && !profile.notice_accepted_at) {
    throw new HttpError(403, "notice_required", "Please accept the recording notice first.");
  }
  return profile;
}

export async function getOptionalProfile(): Promise<Profile | null> {
  const user = await currentUser();
  return user ? loadProfile(user) : null;
}

/** Wraps a route handler so thrown HttpErrors become clean JSON error responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
      }
      console.error(e);
      return NextResponse.json(
        { error: "server_error", message: "Something went wrong on our side. Please try again." },
        { status: 500 },
      );
    }
  };
}
