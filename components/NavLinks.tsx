"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

function shortName(name: string | null, email: string | null) {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
  }
  return email?.split("@")[0] ?? "";
}

export default function NavLinks({ signedIn, staff, email, name, noticePending = false }: { signedIn: boolean; staff: boolean; email: string | null; name: string | null; noticePending?: boolean }) {
  const path = usePathname();
  const cls = (href: string) => (path === href || (href !== "/" && path.startsWith(href)) ? "active" : undefined);
  if (!signedIn) {
    return (
      <nav className="nav" aria-label="Main">
        <Link href="/help" className={cls("/help")}>How it works</Link>
        <Link href="/signin" className={cls("/signin")}>Sign in</Link>
      </nav>
    );
  }
  const signOut = (
    <form action="/auth/signout" method="post" style={{ display: "inline" }}>
      <button className="linklike" type="submit" title={email ?? undefined} style={{ padding: "0.4rem 0.7rem", color: "var(--muted)", fontSize: "0.95rem" }}>
        Sign out
      </button>
    </form>
  );
  // Until the recording notice is accepted, every other page bounces back to it, so don't offer them.
  if (noticePending) {
    return (
      <nav className="nav" aria-label="Main">
        <span className="small" style={{ padding: "0 0.4rem", fontWeight: 600 }} title={email ?? undefined}>{shortName(name, email)}</span>
        {signOut}
      </nav>
    );
  }
  return (
    <nav className="nav" aria-label="Main">
      <Link href="/setup" className={cls("/setup")}>New interview</Link>
      <Link href="/history" className={cls("/history")}>History</Link>
      {staff && <Link href="/team" className={cls("/team")}>Team view</Link>}
      <Link href="/help" className={cls("/help")}>How it works</Link>
      <span className="small nav-name" style={{ padding: "0 0.4rem", fontWeight: 600 }} title={email ?? undefined}>{shortName(name, email)}</span>
      <form action="/auth/signout" method="post" style={{ display: "inline" }}>
        <button className="linklike" type="submit" title={email ?? undefined} style={{ padding: "0.4rem 0.7rem", color: "var(--muted)", fontSize: "0.95rem" }}>
          Sign out
        </button>
      </form>
    </nav>
  );
}
