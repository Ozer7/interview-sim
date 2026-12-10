import Link from "next/link";

export const metadata = { title: "How it works" };

export default function Help() {
  return (
    <main className="main narrow">
      <div className="page-head">
        <div className="eyebrow">Guide</div>
        <h1>How it works</h1>
        <p>Three steps, about 15 minutes. Everything else is below if you need it.</p>
      </div>

      <ol className="steps">
        <li>
          <h3>Set up</h3>
          <p className="muted small">Pick a role (optional) and a length, then check your mic and speakers.</p>
        </li>
        <li>
          <h3>Answer out loud</h3>
          <p className="muted small">Pause as long as you like. Click <strong>Done answering</strong> or press <kbd>Space</kbd> when finished.</p>
        </li>
        <li>
          <h3>Read your report</h3>
          <p className="muted small">Your top 3 fixes, a note on every answer, and four delivery measures.</p>
        </li>
      </ol>

      <div className="row" style={{ margin: "1.5rem 0 2.5rem" }}>
        <Link className="btn primary" href="/setup">Start a practice interview</Link>
      </div>

      <h2 style={{ marginBottom: "0.75rem" }}>Details</h2>
      <div className="faq">
        <details>
          <summary>What do I need?</summary>
          <ul className="small muted" style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
            <li>Current Chrome, Edge or Safari on a laptop or desktop.</li>
            <li>A microphone and speakers or headphones. A quiet room helps.</li>
            <li>Up to 3 interviews a day (New York time). Ones that fail for technical reasons don&apos;t count.</li>
          </ul>
        </details>

        <details>
          <summary>How long is an interview?</summary>
          <p className="small muted" style={{ margin: "0.5rem 0 0" }}>
            <strong>Short:</strong> 3 questions, about 10–15 minutes. <strong>Standard:</strong> 5 questions, about 20–25 minutes.
            Each question gets 1 or 2 follow-ups about what you said.
          </p>
        </details>

        <details>
          <summary>What happens during the interview?</summary>
          <ul className="small muted" style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
            <li>The interviewer reads each question aloud. It&apos;s also shown on screen.</li>
            <li>Pauses never end your turn. Only <strong>Done answering</strong> (or <kbd>Space</kbd>) does.</li>
            <li>Answers can run 3 minutes. You get a warning at 2:30.</li>
            <li>No scores during the interview. Feedback waits for the report.</li>
            <li>You can click <strong>End interview</strong> any time and still get a report.</li>
          </ul>
        </details>

        <details>
          <summary>What does the report measure?</summary>
          <div className="table-wrap" style={{ marginTop: "0.6rem" }}>
            <table className="table">
              <thead><tr><th>Measure</th><th>Flagged when</th></tr></thead>
              <tbody>
                <tr><td><strong>Filler words</strong><div className="tiny muted">um, uh, like, you know, I mean, sort of, kind of, basically</div></td><td>More than 5 per minute</td></tr>
                <tr><td><strong>Answer length</strong><div className="tiny muted">first word to Done answering</div></td><td>Under 30 s or over 2 min</td></tr>
                <tr><td><strong>Rambling</strong><div className="tiny muted">repeats a point or never reaches a result</div></td><td>The analyzer judges so, and quotes where</td></tr>
                <tr><td><strong>Time to start</strong><div className="tiny muted">end of question to your first word</div></td><td>Over 10 s</td></tr>
              </tbody>
            </table>
          </div>
        </details>

        <details>
          <summary>Can I review old interviews?</summary>
          <p className="small muted" style={{ margin: "0.5rem 0 0" }}>
            Yes. <strong>History</strong> keeps every interview with its audio, transcript and report, plus a progress chart once you have two reports.
            Deleting one removes it from your History.
          </p>
        </details>

        <details id="privacy">
          <summary>What do you save, and who can see it?</summary>
          <ul className="small muted" style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
            <li>Your Google name and email, your answers&apos; audio and transcripts, your reports and ratings.</li>
            <li>Only you, the course team and the instructor can open them. Audio is never public.</li>
            <li>Deleting hides an interview from your History. The team keeps its copy, marked as deleted.</li>
            <li>Audio and transcripts go only to the AI services that process them (Google Gemini and your browser&apos;s speech recognition).</li>
            <li>HTTPS only. No API keys are ever sent to your browser.</li>
          </ul>
        </details>

        <details>
          <summary>Something isn&apos;t working</summary>
          <ul className="small muted" style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
            <li><strong>Microphone blocked:</strong> click the icon left of the address bar, set Microphone to Allow, and reload.</li>
            <li><strong>Can&apos;t hear the interviewer:</strong> use <em>Play test</em> on Setup. Questions are always shown on screen too.</li>
            <li><strong>&ldquo;We didn&apos;t catch that&rdquo;:</strong> check the right mic is selected, then answer again.</li>
            <li><strong>The AI didn&apos;t respond:</strong> it retries once. If it fails again, the interview is saved as failed and doesn&apos;t count toward your limit.</li>
            <li><strong>Report failed:</strong> open it from History and press <em>Retry</em>.</li>
          </ul>
        </details>

        <details>
          <summary>For testers: the API</summary>
          <p className="small muted" style={{ margin: "0.5rem 0 0" }}>Every feature is also reachable as JSON (signed-in session required):</p>
          <pre className="log">{`GET    /api/me                         daily limit status
POST   /api/interviews                 {targetRole?, length: 3|5}
GET    /api/interviews                 your history
GET    /api/interviews/:id             interview, turns, report, rating
POST   /api/interviews/:id/turns       submit an answer → next question
POST   /api/interviews/:id/end         end the interview
POST   /api/interviews/:id/report      generate or retry the report
POST   /api/interviews/:id/rating      {score 1–5, comment?}
DELETE /api/interviews/:id             remove from your history
GET    /api/audio/:turnId              answer audio (owner and team)
GET    /api/team/summary | interviews | export   (team only)`}</pre>
        </details>
      </div>
    </main>
  );
}
