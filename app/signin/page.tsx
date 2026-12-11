import Link from "next/link";
import { redirect } from "next/navigation";
import { getOptionalProfile } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled. Try again when you're ready.",
  failed: "Google sign-in didn't complete. Please try again.",
  start: "We couldn't reach the sign-in service. Please try again in a moment.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const profile = await getOptionalProfile().catch(() => null);
  if (profile) redirect(profile.notice_accepted_at ? next : `/notice?next=${encodeURIComponent(next)}`);
  return (
    <main className="main narrow">
      <div className="card" style={{ maxWidth: 460, margin: "2rem auto", textAlign: "center" }}>
        <h1>Sign in to Interview Simulator</h1>
        <p className="muted">Sign in with your Google account to start practicing.</p>
        {sp.error && ERRORS[sp.error] && <div className="notice bad" style={{ textAlign: "left", margin: "1rem 0" }}>{ERRORS[sp.error]}</div>}
        <a className="btn big google-btn" style={{ width: "100%", marginTop: "0.75rem" }} href={`/auth/signin?next=${encodeURIComponent(next)}`}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
          </svg>
          Sign in with Google
        </a>
        <p className="small muted" style={{ marginTop: "1rem" }}>
          On your first visit you&apos;ll be asked to read and accept a short recording notice. <Link href="/privacy">What we save</Link>
        </p>
      </div>
    </main>
  );
}
