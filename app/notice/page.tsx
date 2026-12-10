import { redirect } from "next/navigation";
import { requireSignedInProfile } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export const metadata = { title: "Recording notice" };

export default async function NoticePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const profile = await requireSignedInProfile(`/notice?next=${encodeURIComponent(next)}`);
  if (profile.notice_accepted_at) redirect(next);
  return (
    <main className="main narrow">
      <div className="card" style={{ maxWidth: 620, margin: "1rem auto" }}>
        <div className="eyebrow">Before your first interview</div>
        <h1>Recording notice</h1>
        <p className="muted">Hi{profile.name ? ` ${profile.name.split(" ")[0]}` : ""}. Please read this before you continue.</p>
        <ul style={{ paddingLeft: "1.2rem", lineHeight: 1.7 }}>
          <li><strong>Your voice and transcript are recorded and saved</strong> for every interview you do here.</li>
          <li><strong>The course team and the instructor can read and listen to them</strong> to evaluate and improve the product.</li>
          <li><strong>Deleting an interview removes it from your History, but the team keeps its copy.</strong></li>
          <li>Recordings and transcripts are sent only to the AI services that process them (Google Gemini and your browser&apos;s speech recognition). They are not shared or used for anything else.</li>
        </ul>
        <form action="/api/notice" method="post" className="row" style={{ marginTop: "1.25rem" }}>
          <input type="hidden" name="next" value={next} />
          <button className="btn primary big" type="submit">I understand and accept</button>
        </form>
        <form action="/auth/signout" method="post" style={{ marginTop: "0.75rem" }}>
          <button className="linklike small muted" type="submit">Don&apos;t accept, sign me out</button>
        </form>
      </div>
    </main>
  );
}
