import Link from "next/link";
import InterviewDetail from "@/components/InterviewDetail";
import { exampleData } from "@/lib/example";
import { getOptionalProfile } from "@/lib/auth";

export const metadata = { title: "Example report" };

export default async function ExamplePage() {
  const { interview, turns, report } = exampleData();
  const profile = await getOptionalProfile().catch(() => null);
  const cta = profile ? "/setup" : "/signin?next=/setup";
  return (
    <main className="main narrow">
      <div className="notice info" style={{ marginBottom: "1rem" }}>
        <strong>This is an example.</strong> The answers below are made up, to show what you get after a practice interview.
        Your own report also has the recording of each answer.
      </div>
      <InterviewDetail interview={interview} turns={turns} report={report as any} rating={null} isOwner={false} demo backHref="/" backLabel="Home" />
      <div className="cta-band">
        <h2 style={{ color: "var(--bg)" }}>Get a report like this about you</h2>
        <p>One practice interview takes about 15 minutes.</p>
        <Link className="btn big" href={cta} style={{ marginTop: "0.5rem" }}>{profile ? "Start an interview" : "Sign in with Google to start"}</Link>
      </div>
    </main>
  );
}
