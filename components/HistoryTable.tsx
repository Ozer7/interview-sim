"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { StatusPill } from "@/components/InterviewDetail";

type Row = { id: string; target_role: string | null; length: number; status: string; started_at: string; report: string | null };

export default function HistoryTable({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function del() {
    if (!confirm) return;
    setBusy(true);
    setError("");
    const res = await api(`/api/interviews/${confirm.id}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) {
      setConfirm(null);
      router.refresh();
    } else setError(res.data?.message ?? "Couldn't delete. Please try again.");
  }

  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Date</th><th>Target role</th><th>Length</th><th>Status</th><th className="hide-sm">Report</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const d = new Date(r.started_at);
              const active = r.status === "in_progress";
              const href = active ? `/interview/${r.id}` : `/interviews/${r.id}`;
              return (
                <tr key={r.id}>
                  <td>
                    <Link href={href} style={{ color: "var(--ink)", fontWeight: 600 }}>
                      {d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" })}
                    </Link>
                    <div className="tiny muted">{d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET</div>
                  </td>
                  <td>{r.target_role ?? <span className="muted">No role given</span>}</td>
                  <td>{r.length === 3 ? "Short" : "Standard"}</td>
                  <td><StatusPill status={r.status} /></td>
                  <td className="hide-sm small">{r.report === "ready" ? "Ready" : r.report === "failed" ? "Needs retry" : <span className="muted">—</span>}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <Link className="btn sm" href={href}>{active ? "Resume" : "Open"}</Link>{" "}
                    {!active && <button className="btn sm danger" onClick={() => setConfirm(r)}>Delete</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tiny muted" style={{ marginTop: "0.6rem" }}>Delete removes an interview from this list. The team keeps its copy.</p>

      {confirm && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="hdel">
          <div className="modal">
            <h2 id="hdel">Delete this interview?</h2>
            <p className="muted">
              {new Date(confirm.started_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}
              {confirm.target_role ? ` · ${confirm.target_role}` : ""}. It will disappear from your History. The course team and instructor keep their copy.
            </p>
            {error && <div className="notice bad small" style={{ marginBottom: "0.75rem" }}>{error}</div>}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setConfirm(null)} disabled={busy}>Cancel</button>
              <button className="btn danger" onClick={del} disabled={busy}>{busy ? "Deleting…" : "Delete"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
