import { notFound } from "next/navigation";
import { HttpError, isStaff, requirePageProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { getInterviewFor } from "@/lib/interviews";
import { loadDetail } from "@/lib/detail";
import InterviewDetail from "@/components/InterviewDetail";

export const metadata = { title: "Team · interview" };

export default async function TeamInterviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requirePageProfile(`/team/interviews/${id}`);
  if (!isStaff(profile)) notFound();
  let iv;
  try {
    iv = await getInterviewFor(profile, id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const [d, owner, calls] = await Promise.all([
    loadDetail(iv),
    db().from("profiles").select("email, name, first_sign_in_at, notice_accepted_at").eq("id", iv.owner_id).maybeSingle(),
    db().from("ai_calls").select("*").eq("interview_id", id).order("created_at"),
  ]);
  const logs = calls.data ?? [];
  const total = logs.reduce((s, c) => s + Number(c.cost_usd ?? 0), 0);
  return (
    <main className="main narrow">
      <div className="notice info small" style={{ marginBottom: "1rem" }}>
        <strong>Team view.</strong> Interview by {owner.data?.name ?? "(no name)"} · {owner.data?.email}
        {iv.deleted_by_user && " · deleted by the user from their History"}
      </div>
      <InterviewDetail {...d} isOwner={iv.owner_id === profile.id} backHref="/team" backLabel="Team view" />

      <div className="card" style={{ marginTop: "1rem" }}>
        <div className="card-head">
          <h2 style={{ margin: 0 }}>AI call log</h2>
          <span className="small muted">{logs.length} call{logs.length === 1 ? "" : "s"} · ${total.toFixed(4)} estimated</span>
        </div>
        {logs.length === 0 && <p className="muted">No AI calls recorded.</p>}
        {logs.map((c) => (
          <details key={c.id} className="answer">
            <summary>
              <span className="small">
                <strong>{c.step}</strong> · {c.prompt_version} · {c.model ?? "?"} · {c.response_ms ?? "?"} ms · ${Number(c.cost_usd ?? 0).toFixed(5)}
                {c.error && <span className="pill bad" style={{ marginLeft: "0.4rem" }}>error</span>}
              </span>
              <span className="tiny muted">{new Date(c.created_at).toLocaleTimeString("en-US", { timeZone: "America/New_York" })}</span>
            </summary>
            <div className="body">
              {c.error && <><div className="tiny muted">Error</div><pre className="log" style={{ color: "var(--bad)" }}>{c.error}</pre></>}
              <div className="tiny muted">Input</div>
              <pre className="log">{typeof c.input === "string" ? c.input : JSON.stringify(c.input, null, 2)}</pre>
              <div className="tiny muted">Output</div>
              <pre className="log">{c.output ?? "(none)"}</pre>
              <div className="tiny muted">Tokens: {c.input_tokens ?? "?"} in · {c.output_tokens ?? "?"} out</div>
            </div>
          </details>
        ))}
      </div>
    </main>
  );
}
