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
          <h1>Practice out loud. Find out how you came across.</h1>
          <p className="lead">
            An AI interviewer asks you real behavioral questions, waits while you think, and follows up on what you
            actually said. Then you get a report with the three things to fix first.
          </p>
          <div className="row" style={{ marginTop: "1.25rem" }}>
            <Link className="btn primary big" href={cta}>
              {profile ? "Start a practice interview" : "Sign in with Google to start"}
            </Link>
            <Link className="btn big" href="/example">See an example report</Link>
          </div>
          <p className="small muted" style={{ marginTop: "0.9rem" }}>
            Free · 3 interviews a day · Chrome, Edge or Safari on a laptop or desktop · <Link href="/help">How it works</Link>
          </p>
        </div>

        <div className="card hero-visual" aria-label="Example of a feedback report">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.6rem" }}>
            <div className="eyebrow" style={{ margin: 0 }}>Example report</div>
            <span className="pill warn">2 flags</span>
          </div>
          <div className="mini-report">
            <div className="fixes" style={{ padding: "0.85rem 1rem" }}>
              <strong className="small">Top fix</strong>
              <div className="small" style={{ color: "var(--ink-2)" }}>
                Answer 2: say the result. You explained the plan but never said whether it worked.
              </div>
            </div>
            <blockquote className="quote small" style={{ margin: 0 }}>
              <span className="muted" style={{ fontStyle: "normal" }}>You said: </span>&ldquo;so basically we, um, kind of just split the work&hellip;&rdquo;
            </blockquote>
            <div className="mini-measures">
              <div className="measure flag"><div className="k">Filler words</div><div className="v">9 · 7.7/min</div><div className="why">Over 5 per min</div></div>
              <div className="measure"><div className="k">Answer length</div><div className="v">1 min 10 s</div><div className="ok">OK</div></div>
              <div className="measure"><div className="k">Rambling</div><div className="v">No</div><div className="ok">OK</div></div>
              <div className="measure flag"><div className="k">Time to start</div><div className="v">12 s</div><div className="why">Over 10 s</div></div>
            </div>
            <Link href="/example" className="small" style={{ fontWeight: 600 }}>See the full example report →</Link>
          </div>
        </div>
      </section>

      <section>
        <h2>How a session works</h2>
        <ol className="steps" style={{ marginTop: "1rem" }}>
          <li>
            <h3>Set up in a minute</h3>
            <p className="muted small">Type the role you&apos;re going for (optional), choose Short (3 questions) or Standard (5), and check your mic and speakers.</p>
          </li>
          <li>
            <h3>Answer out loud</h3>
            <p className="muted small">The interviewer reads each question aloud. Pause as long as you like. Your turn ends only when you click <strong>Done answering</strong>.</p>
          </li>
          <li>
            <h3>Get specific feedback</h3>
            <p className="muted small">Within a minute: your top 3 fixes, a note and a quote for every answer, and four delivery measures.</p>
          </li>
        </ol>
      </section>

      <section className="section">
        <h2>Why it feels like a real interview</h2>
        <div className="feature-grid">
          <div className="feature"><div className="ico">↻</div><h3>Real follow-ups</h3><p className="muted small">It picks up on names, numbers and decisions you mention and asks about them, like a real interviewer would.</p></div>
          <div className="feature"><div className="ico">‖</div><h3>Never cuts you off</h3><p className="muted small">Thinking pauses are fine. Unlike voice assistants, it waits until you say you&apos;re done.</p></div>
          <div className="feature"><div className="ico">#</div><h3>Measures your delivery</h3><p className="muted small">Filler words, answer length, rambling and how long you take to start, each with a clear threshold.</p></div>
          <div className="feature"><div className="ico">✎</div><h3>Fits your target role</h3><p className="muted small">Type &ldquo;Software intern&rdquo; or &ldquo;Marketing associate&rdquo; and the questions match.</p></div>
          <div className="feature"><div className="ico">▶</div><h3>Replay yourself</h3><p className="muted small">Every interview is saved with your audio, transcript and report, so you can listen back and track progress.</p></div>
          <div className="feature"><div className="ico">✓</div><h3>Private by default</h3><p className="muted small">Only you, the team and the instructor can open your interviews. No link works for anyone else.</p></div>
        </div>
      </section>

      <section className="section faq">
        <h2 style={{ marginBottom: "1rem" }}>Questions</h2>
        <details><summary>Do I need to install anything?</summary><p className="small muted" style={{ margin: "0.5rem 0 0" }}>No. It runs in Chrome, Edge or Safari. You just need a microphone and speakers or headphones.</p></details>
        <details><summary>How long does an interview take?</summary><p className="small muted" style={{ margin: "0.5rem 0 0" }}>Short (3 questions) takes about 10–15 minutes and Standard (5 questions) about 20–25, including follow-ups.</p></details>
        <details><summary>What gets recorded?</summary><p className="small muted" style={{ margin: "0.5rem 0 0" }}>Your answers&apos; audio and transcripts, so you can review them. The team and the instructor can also see them to improve the product. <Link href="/privacy">Details</Link>.</p></details>
        <details><summary>Will it tell me how I did during the interview?</summary><p className="small muted" style={{ margin: "0.5rem 0 0" }}>No, on purpose. Like a real interview, all feedback waits until the end.</p></details>
      </section>

      <div className="cta-band">
        <h2 style={{ color: "var(--bg)" }}>Ready for a practice round?</h2>
        <p>It takes about 15 minutes. Your report is ready right after.</p>
        <Link className="btn big" href={cta} style={{ marginTop: "0.5rem" }}>{profile ? "Start an interview" : "Sign in with Google"}</Link>
      </div>
    </main>
  );
}
