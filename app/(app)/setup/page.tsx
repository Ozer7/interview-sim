import { requirePageProfile } from "@/lib/auth";
import { capStatus, closeStaleFor } from "@/lib/interviews";
import SetupClient from "./SetupClient";

export const metadata = { title: "New interview" };

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ role?: string; length?: string }> }) {
  // "Practice again" on a report links here with the last role and length filled in.
  const sp = await searchParams;
  const initialRole = (sp.role ?? "").slice(0, 80);
  const initialLength = sp.length === "5" ? 5 : 3;
  const profile = await requirePageProfile("/setup");
  await closeStaleFor(profile.id);
  const cap = await capStatus(profile);
  return (
    <main className="main">
      <div className="page-head">
        <div className="eyebrow">Practice</div>
        <h1>New interview</h1>
        <p>
          Behavioral interview.{" "}
          {cap.exempt ? "Team account: no daily limit." : `${cap.remaining} of ${cap.cap} interviews left today.`}{" "}
          Feedback comes after the interview ends.
        </p>
      </div>
      <SetupClient cap={cap} firstName={profile.name?.split(" ")[0] ?? null} initialRole={initialRole} initialLength={initialLength} />
    </main>
  );
}
