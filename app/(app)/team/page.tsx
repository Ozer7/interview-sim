import Link from "next/link";
import { notFound } from "next/navigation";
import { isStaff, requirePageProfile } from "@/lib/auth";
import { summarize, teamInterviews } from "@/lib/team";
import { StatusPill } from "@/components/InterviewDetail";

export const metadata = { title: "Team view" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const profile = await requirePageProfile("/team");
  if (!isStaff(profile)) notFound();
  const { show } = await searchParams;
  const all = await teamInterviews();
  const s = summarize(all);
  const rows = show === "deleted" ? all.filter((r) => r.deleted_by_user)
    : show === "failed" ? all.filter((r) => r.status === "failed")
    : all;
  const tab = (key: string | undefined, label: string, n: number) => (
    <Link href={key ? `/team?show=${key}` : "/team"} className={`btn sm ${show === key ? "dark" : ""}`}>{label} ({n})</Link>
  );
  return (
    <main className="main">
      <div className="page-head row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div className="eyebrow">{profile.role === "instructor" ? "Instructor" : "Team"} only</div>
          <h1>Team view</h1>
          <p style={{ margin: 0 }}>All users, all interviews. Every interview from every user, including failed ones and ones users deleted. Use it to evaluate and improve the product.</p>
        </div>
        <a className="btn dark" href="/api/team/export" download>Export interviews</a>
      </div>

      <div className="grid-4" style={{ marginBottom: "0.75rem" }}>
        <div className="stat"><div className="k">Started</div><div className="v">{s.started}</div><div className="tiny muted">{s.users} user{s.users === 1 ? "" : "s"}</div></div>
        <div className="stat"><div className="k">Completed</div><div className="v">{s.completed}</div><div className="tiny muted">{s.endedEarly} ended early · {s.inProgress} in progress</div></div>
        <div className="stat"><div className="k">Failed</div><div className="v" style={{ color: s.failed ? "var(--bad)" : undefined }}>{s.failed}</div></div>
        <div className="stat"><div className="k">Report rating</div><div className="v">{s.avgRating == null ? "None yet" : `${s.avgRating.toFixed(1)} of 5`}</div><div className="tiny muted">{s.ratings} rating{s.ratings === 1 ? "" : "s"}</div></div>
      </div>
      <div className="grid-4" style={{ marginBottom: "1.5rem" }}>
        <div className="stat"><div className="k">Average AI cost</div><div className="v">${s.avgCost.toFixed(3)}</div><div className="tiny muted">Per interview, at Gemini 3.5 Flash-Lite paid prices. We use the free tier, so the real cost is $0.</div></div>
        <div className="stat"><div className="k">Total AI cost</div><div className="v">${s.totalCost.toFixed(3)}</div></div>
      </div>

      <div className="row" style={{ marginBottom: "0.75rem" }}>
        {tab(undefined, "All", all.length)}
        {tab("failed", "Failed", s.failed)}
        {tab("deleted", "Deleted by user", all.filter((r) => r.deleted_by_user).length)}
      </div>

      {rows.length === 0 ? (
        <div className="card muted">Nothing here yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>User</th><th>Date (ET)</th><th>Role · length</th><th>Status</th><th>Answers</th><th>Report</th><th>Rating</th><th>AI cost</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="small"><strong>{r.owner_name ?? r.owner_email}</strong><div className="tiny muted">{r.owner_email}</div></td>
                  <td className="small">{new Date(r.started_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}</td>
                  <td className="small">{r.target_role ?? <span className="muted">General</span>} · {r.length}</td>
                  <td className="small">
                    <div className="row" style={{ gap: "0.3rem" }}>
                      <StatusPill status={r.status} />
                      {r.deleted_by_user && <span className="pill bad">Deleted by user</span>}
                    </div>
                    {r.status === "failed" && r.failure_reason && <div className="tiny" style={{ color: "var(--bad)", marginTop: "0.2rem" }}>{r.failure_reason}</div>}
                  </td>
                  <td>{r.answers}</td>
                  <td className="small">{r.report_status ?? <span className="muted">—</span>}</td>
                  <td>{r.rating ?? <span className="muted">None</span>}</td>
                  <td className="small">${r.cost_usd.toFixed(4)}{r.ai_errors ? <div className="tiny" style={{ color: "var(--bad)" }}>{r.ai_errors} error(s)</div> : null}</td>
                  <td><Link className="btn sm" href={`/team/interviews/${r.id}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
