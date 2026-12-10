import { requirePageProfile } from "@/lib/auth";
import { capStatus, closeStaleFor } from "@/lib/interviews";
import SetupClient from "./SetupClient";

export const metadata = { title: "New interview" };

export default async function SetupPage() {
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
      <SetupClient cap={cap} firstName={profile.name?.split(" ")[0] ?? null} />
    </main>
  );
}
