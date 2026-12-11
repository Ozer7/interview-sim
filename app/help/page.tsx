import Link from "next/link";

export const metadata = { title: "How it works" };

function Card({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section className="card" id={id} style={{ margin: 0 }}>
      <h2 className="h3" style={{ marginBottom: "0.5rem" }}>{title}</h2>
      <div className="small" style={{ color: "var(--ink-2)" }}>{children}</div>
    </section>
  );
}

const list = { margin: 0, paddingLeft: "1.1rem", lineHeight: 1.65 } as const;

export default function Help() {
  return (
    <main className="main">
      <div className="page-head">
        <div className="eyebrow">Guide</div>
        <h1>How it works</h1>
        <p>Three steps, about 15 minutes.</p>
      </div>

      <ol className="steps">
        <li>
          <h2 className="h3">Set up</h2>
          <p className="muted small">Pick a role (optional) and a length, then check your mic and speakers.</p>
        </li>
        <li>
          <h2 className="h3">Answer out loud</h2>
          <p className="muted small">Pause as long as you like. Click <strong>Done answering</strong><span className="kbd-hint"> or press <kbd>Space</kbd></span> when finished.</p>
        </li>
        <li>
          <h2 className="h3">Read your report</h2>
          <p className="muted small">Your top 3 fixes, a note on every answer, and four delivery measures.</p>
        </li>
      </ol>

      <div className="row" style={{ margin: "1.25rem 0 2.5rem" }}>
        <Link className="btn primary" href="/setup">Start a practice interview</Link>
        <Link className="btn" href="/example">See an example report</Link>
      </div>

      <div className="grid-2" style={{ gap: "1rem" }}>
        <Card title="What you need">
          <ul style={list}>
            <li>Chrome, Edge or Safari on a laptop or desktop</li>
            <li>A microphone and speakers or headphones</li>
            <li>3 interviews a day. Failed ones don&apos;t count.</li>
          </ul>
        </Card>

        <Card title="During the interview">
          <ul style={list}>
            <li>Each question is read aloud and shown on screen</li>
            <li>Pauses never end your turn. Only <strong>Done answering</strong> does.</li>
            <li>Answers can run 3 minutes (warning at 2:30)</li>
            <li><strong>End interview</strong> any time and still get a report</li>
          </ul>
        </Card>

        <Card title="Interview length">
          <ul style={list}>
            <li><strong>Short:</strong> 3 questions, about 10–15 min</li>
            <li><strong>Standard:</strong> 5 questions, about 20–25 min</li>
            <li>Each question gets 1–2 follow-ups about what you said</li>
          </ul>
        </Card>

        <Card title="What the report measures">
          <ul style={list}>
            <li><strong>Filler words:</strong> flagged over 5 per minute</li>
            <li><strong>Answer length:</strong> flagged under 30 s or over 2 min</li>
            <li><strong>Rambling:</strong> repeats a point or never reaches a result</li>
            <li><strong>Time to start:</strong> flagged over 10 s</li>
          </ul>
        </Card>

        <Card title="What we save" id="privacy">
          <ul style={list}>
            <li>Your answers&apos; audio, transcripts and reports, so you can review them in History</li>
            <li>Only you, the team and the instructor can open them</li>
            <li>Deleting removes it from your History. The team keeps its copy.</li>
            <li>Audio goes only to the AI services that process it</li>
          </ul>
          <p style={{ margin: "0.5rem 0 0" }}><Link href="/privacy">Full privacy details</Link></p>
        </Card>

        <Card title="If something goes wrong">
          <ul style={list}>
            <li><strong>Mic blocked:</strong> click the icon left of the address bar, allow Microphone, reload</li>
            <li><strong>Can&apos;t hear the interviewer:</strong> try <em>Play test</em> on Setup</li>
            <li><strong>Report failed:</strong> open it from History and press Retry</li>
          </ul>
        </Card>
      </div>

      <p className="tiny muted" style={{ marginTop: "2rem" }}>
        For developers: every feature is also available as a JSON API under <code>/api</code> (signed in).
        Start with <code>GET /api/me</code>, <code>GET /api/interviews</code> and <code>GET /api/interviews/:id</code>.
      </p>
    </main>
  );
}
