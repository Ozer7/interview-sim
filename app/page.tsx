import Link from "next/link";
import { getOptionalProfile } from "@/lib/auth";

export default async function Landing() {
  const profile = await getOptionalProfile().catch(() => null);
  const cta = profile ? "/setup" : "/signin?next=/setup";
  return (
    <main className="main">
      <section className="hero">
        <div>
          <div className="eyebrow">Behavioral interview practice</div>
          <h1>Practice the interview out loud. Find out how you came across.</h1>
          <p className="lead">
            An AI interviewer asks you real behavioral questions by voice, waits while you think, and follows up on what
            you actually said. Afterwards you get a report with three specific things to fix.
          </p>
          <div className="row" style={{ marginTop: "1.25rem" }}>
            <Link className="btn primary big" href={cta}>
              {profile ? "Start a practice interview" : "Sign in with Google to start"}
            </Link>
            <Link className="btn big" href="/help">How it works</Link>
          </div>
          <p className="small muted" style={{ marginTop: "0.9rem" }}>
            Free for practice · 3 interviews a day · Works in Chrome, Edge and Safari on a laptop or desktop.
          </p>
        </div>
        <div className="card" aria-hidden>
          <div className="eyebrow">Sample follow-up</div>
          <p className="question-box" style={{ fontSize: "1.05rem" }}>
            &ldquo;You said the launch slipped two weeks after Priya left. What did <em>you</em> change to get it back on track?&rdquo;
          </p>
          <hr className="sep" />
          <div className="eyebrow">From a sample report</div>
          <div className="fixes" style={{ padding: "0.9rem 1rem" }}>
            <strong>Top fix:</strong> In answer 2, say the result. You described the plan but never said whether it worked.
          </div>
        </div>
      </section>

      <h2 style={{ marginBottom: "1rem" }}>How a session works</h2>
      <ol className="steps">
        <li>
          <h3>Set up</h3>
          <p className="muted small">Type the role you&apos;re preparing for (optional), pick Short (3 questions) or Standard (5), and check your microphone.</p>
        </li>
        <li>
          <h3>Interview by voice</h3>
          <p className="muted small">The interviewer speaks each question. Answer out loud, pause as long as you need, and click <strong>Done answering</strong> when you&apos;re finished.</p>
        </li>
        <li>
          <h3>Read your report</h3>
          <p className="muted small">A note on every answer with a quote, filler words, answer length, rambling and time to start, plus your top 3 fixes.</p>
        </li>
      </ol>

      <div className="notice" style={{ marginTop: "2rem" }}>
        <strong>Before you start:</strong> your voice and transcripts are recorded and saved so you can review them later.
        The course team and instructor can also read and listen to them to improve the product. <Link href="/help#privacy">Read more</Link>.
      </div>
    </main>
  );
}
