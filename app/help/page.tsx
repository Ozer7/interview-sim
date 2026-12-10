import Link from "next/link";

export const metadata = { title: "How it works" };

export default function Help() {
  return (
    <main className="main narrow">
      <div className="page-head">
        <div className="eyebrow">Guide</div>
        <h1>How Interview Simulator works</h1>
        <p>Everything you need to run your first practice interview, understand your report, and know what we save.</p>
      </div>

      <div className="card stack">
        <section>
          <h2>1. Before you start</h2>
          <ul>
            <li><strong>Browser:</strong> current Chrome, Edge or Safari on a laptop or desktop. Firefox can&apos;t do live speech recognition, so it isn&apos;t supported.</li>
            <li><strong>Microphone:</strong> any built-in or headset mic. A quiet room and headphones give the best transcript.</li>
            <li><strong>Limit:</strong> each account can start 3 interviews per calendar day (New York time). An interview that fails because of a technical problem doesn&apos;t count.</li>
          </ul>
        </section>

        <section>
          <h2>2. Setting up</h2>
          <p>On <strong>New interview</strong>, optionally type the role you&apos;re preparing for (for example &ldquo;Software intern&rdquo;) so the questions fit it, then choose:</p>
          <ul>
            <li><strong>Short</strong>: 3 main questions (about 10–15 minutes)</li>
            <li><strong>Standard</strong>: 5 main questions (about 20–25 minutes)</li>
          </ul>
          <p>Each main question gets 1 or 2 follow-ups. Then run the microphone check: speak and watch the meter until it says <em>We can hear you</em>. The Start button unlocks after that.</p>
        </section>

        <section>
          <h2>3. During the interview</h2>
          <ul>
            <li>The interviewer reads each question aloud and shows it on screen.</li>
            <li>Answer out loud. <strong>Pausing never ends your turn.</strong> Take as long as you need to think.</li>
            <li>Click <strong>Done answering</strong> when you&apos;re finished. The interviewer replies within a few seconds, usually with a follow-up about something specific you said.</li>
            <li>Each answer can run up to 3 minutes. You&apos;ll see a warning at 2:30, and the turn ends automatically at 3:00.</li>
            <li>Your live transcript is shown as you speak. Use the <em>Show</em> switch to hide it if you find it distracting.</li>
            <li>No scores are shown during the interview. All feedback waits for the report.</li>
            <li>Click <strong>End interview</strong> any time. You still get a report on the answers you gave.</li>
          </ul>
          <div className="notice warn small">Don&apos;t close or reload the tab mid-interview. Your answers so far are saved, but the interview is marked <em>ended early</em>.</div>
        </section>

        <section>
          <h2>4. Your report</h2>
          <p>Ready within about a minute of the interview ending. It starts with the <strong>top 3 things to fix</strong>, each pointing to a specific answer. Then every answer gets a short note with a quote from what you said and four measures:</p>
          <div className="table-wrap" style={{ margin: "0.75rem 0" }}>
            <table className="table">
              <thead><tr><th>Measure</th><th>What it is</th><th>Flagged when</th></tr></thead>
              <tbody>
                <tr><td>Filler words</td><td>&ldquo;um&rdquo;, &ldquo;uh&rdquo;, &ldquo;like&rdquo; (as filler), &ldquo;you know&rdquo;, &ldquo;I mean&rdquo;, &ldquo;sort of&rdquo;, &ldquo;kind of&rdquo;, &ldquo;basically&rdquo;</td><td>More than 5 per minute</td></tr>
                <tr><td>Answer length</td><td>From your first word to Done answering</td><td>Under 30 s or over 2 min</td></tr>
                <tr><td>Rambling</td><td>The answer repeats a point or never reaches a result</td><td>The analyzer judges so, and quotes where</td></tr>
                <tr><td>Time to start</td><td>From the end of the question to your first word</td><td>Over 10 s</td></tr>
              </tbody>
            </table>
          </div>
          <p>At the bottom, rate how useful the report was (1–5) and leave a comment. It helps the team improve the analyzer.</p>
        </section>

        <section>
          <h2>5. History</h2>
          <p>Every interview is saved. Open <strong>History</strong> to replay your audio for each answer, reread the transcript and the report. Deleting an interview removes it from your History.</p>
        </section>

        <section id="privacy">
          <h2>Privacy: what we save</h2>
          <ul>
            <li>Your Google name and email, your answers&apos; audio, transcripts, reports and ratings are stored in our database and private file storage.</li>
            <li>Only you, the course team and the instructor can open your interviews. No link works for anyone else, and audio files are never public.</li>
            <li>Deleting an interview hides it from your History. The team keeps its copy for evaluation, marked as deleted by you.</li>
            <li>Recordings and transcripts go only to the AI services that process them (Google Gemini, and your browser&apos;s built-in speech recognition for the live transcript). They are not shared or used for anything else.</li>
            <li>The site runs only over HTTPS, and no API keys are ever sent to your browser.</li>
          </ul>
        </section>

        <section>
          <h2>Troubleshooting</h2>
          <ul>
            <li><strong>&ldquo;Microphone blocked&rdquo;:</strong> click the lock or settings icon left of the address bar, set Microphone to <em>Allow</em>, then reload. On a Mac, also check System Settings → Privacy &amp; Security → Microphone.</li>
            <li><strong>&ldquo;We didn&apos;t catch that&rdquo;:</strong> nothing was transcribed. Check your mic is the one selected in your browser and answer again.</li>
            <li><strong>The AI didn&apos;t respond:</strong> we retry once automatically. If it fails again, the interview is saved as failed (not counted toward your limit) and you can start another.</li>
            <li><strong>Report failed:</strong> open the interview from History and press <em>Retry</em>.</li>
          </ul>
        </section>

        <section>
          <h2>For testers: the API</h2>
          <p className="small muted">Every feature is also reachable through JSON endpoints (signed-in session cookie required):</p>
          <pre className="log">{`GET    /api/me                         daily limit status
POST   /api/interviews                 {targetRole?, length: 3|5} → start
GET    /api/interviews                 your history
GET    /api/interviews/:id             interview, turns, report, rating
POST   /api/interviews/:id/upload-url  {ord} → signed audio upload URL
POST   /api/interviews/:id/turns       submit an answer → next question
POST   /api/interviews/:id/end         end (completed / ended early)
POST   /api/interviews/:id/report      generate or retry the report
POST   /api/interviews/:id/rating      {score 1–5, comment?}
DELETE /api/interviews/:id             remove from your history
GET    /api/audio/:turnId              answer audio (owner and team only)
GET    /api/team/summary | /api/team/interviews | /api/team/export   (team only)`}</pre>
        </section>
      </div>
      <p style={{ marginTop: "1.5rem" }}><Link className="btn primary" href="/setup">Start a practice interview</Link></p>
    </main>
  );
}
