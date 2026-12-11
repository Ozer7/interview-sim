import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getOptionalProfile, isStaff } from "@/lib/auth";
import NavLinks from "@/components/NavLinks";
import OfflineBanner from "@/components/OfflineBanner";

export const metadata: Metadata = {
  title: { default: "Interview Simulator — practice behavioral interviews by voice", template: "%s · Interview Simulator" },
  description:
    "Run a realistic mock behavioral interview by voice with an AI interviewer that follows up on what you say, then get a specific feedback report.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f6f5f1" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let profile = null;
  try {
    profile = await getOptionalProfile();
  } catch {
    profile = null;
  }
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <header className="topbar">
            <div className="topbar-inner">
              <Link href="/" className="brand" aria-label="Interview Simulator home">
                <span className="brand-mark" aria-hidden>
                  <svg viewBox="0 0 64 64" width="18" height="18"><g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"><rect x="24" y="10" width="16" height="28" rx="8" fill="currentColor" stroke="none" /><path d="M16 31a16 16 0 0 0 32 0" /><path d="M32 47v8" /></g></svg>
                </span>
                <span>Interview Simulator</span>
              </Link>
              <NavLinks signedIn={!!profile} staff={!!profile && isStaff(profile)} email={profile?.email ?? null} name={profile?.name ?? null} noticePending={!!profile && !profile.notice_accepted_at} />
            </div>
          </header>
          <OfflineBanner />
          {children}
          <footer className="footer">
            <div className="footer-inner">
              <span>© 2026 Interview Simulator · Practice for behavioral interviews. It does not replace a real interviewer.</span>
              <span>
                <Link href="/help">How it works</Link> · <Link href="/privacy">Privacy</Link>
              </span>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
