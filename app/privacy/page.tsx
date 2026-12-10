import Link from "next/link";

export const metadata = { title: "Privacy" };

const list = { margin: 0, paddingLeft: "1.1rem", lineHeight: 1.7 } as const;

export default function Privacy() {
  return (
    <main className="main narrow">
      <div className="page-head">
        <div className="eyebrow">Privacy</div>
        <h1>What we save and who sees it</h1>
        <p>Interview Simulator is a class project for MCON 368 at Touro. This page explains what happens to your data.</p>
      </div>

      <div className="stack">
        <section className="card">
          <h2 className="h3">What we save</h2>
          <ul style={list}>
            <li><strong>Your Google name and email</strong>, from signing in. We never see your Google password.</li>
            <li><strong>The audio and transcript of each answer</strong>, and the questions you were asked.</li>
            <li><strong>Your feedback reports</strong>, and any rating you give a report.</li>
            <li><strong>Timing</strong>, such as how long each answer took and how long before you started speaking.</li>
          </ul>
        </section>

        <section className="card">
          <h2 className="h3">Who can see it</h2>
          <ul style={list}>
            <li><strong>You</strong>, in your History.</li>
            <li><strong>The course team and the instructor</strong>, to evaluate and improve the product.</li>
            <li>No one else. Recordings are stored privately and each one opens only for a signed-in person allowed to see it.</li>
          </ul>
        </section>

        <section className="card">
          <h2 className="h3">Where it goes</h2>
          <ul style={list}>
            <li><strong>Google Gemini</strong> writes the questions, transcribes your answers and writes the report.</li>
            <li><strong>Your browser&apos;s speech recognition</strong> may show the live transcript while you talk. In Chrome this goes through Google.</li>
            <li><strong>Supabase</strong> stores the data, and <strong>Render</strong> runs the website.</li>
            <li>Nothing is sold, shared for ads, or used for anything outside this project.</li>
          </ul>
        </section>

        <section className="card">
          <h2 className="h3">Deleting</h2>
          <ul style={list}>
            <li>You can delete any interview from your History or its report.</li>
            <li>Deleting removes it from your History. The course team keeps its copy, as the recording notice says.</li>
          </ul>
        </section>

        <section className="card">
          <h2 className="h3">On your device</h2>
          <ul style={list}>
            <li>A sign-in cookie keeps you signed in.</li>
            <li>Your browser remembers that you finished the welcome tour and passed the mic check, so you aren&apos;t asked every time.</li>
          </ul>
        </section>
      </div>

      <p className="small muted" style={{ marginTop: "1.5rem" }}>
        Questions? Email the course team at <a href="mailto:ozer@student.touro.edu">ozer@student.touro.edu</a>. See also <Link href="/help">How it works</Link>.
      </p>
    </main>
  );
}
