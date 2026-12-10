import Link from "next/link";
import { requirePageProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { closeStaleFor } from "@/lib/interviews";
import HistoryTable from "@/components/HistoryTable";
import ProgressChart, { type ProgressPoint } from "@/components/ProgressChart";

export const metadata = { title: "History" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const profile = await requirePageProfile("/history");
  const { deleted } = await searchParams;
  await closeStaleFor(profile.id);
  const { data } = await db()
    .from("interviews")
    .select("id, target_role, length, status, started_at")
    .eq("owner_id", profile.id)
    .eq("deleted_by_user", false)
    .order("started_at", { ascending: false });
  const rows = data ?? [];
  const ids = rows.map((r) => r.id);
  const { data: reports } = ids.length
    ? await db().from("reports").select("interview_id, status, answers").in("interview_id", ids)
    : { data: [] as { interview_id: string; status: string; answers: any }[] };
  const rep = new Map((reports ?? []).map((r) => [r.interview_id, r.status]));

  // Progress points: oldest to newest, last 10 interviews that have a finished report.
  const answersById = new Map((reports ?? []).filter((r) => r.status === "ready" && Array.isArray(r.answers)).map((r) => [r.interview_id, r.answers as any[]]));
  const points: ProgressPoint[] = [...rows].reverse().flatMap((r) => {
    const a = answersById.get(r.id);
    if (!a?.length) return [];
    const secs = a.reduce((s: number, x: any) => s + (x.measures?.answerLength?.seconds ?? 0), 0);
    const fillers = a.reduce((s: number, x: any) => s + (x.measures?.fillers?.total ?? 0), 0);
    return [{
      date: new Date(r.started_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }),
      fillersPerMin: Math.round((fillers / Math.max(secs / 60, 0.25)) * 10) / 10,
      avgAnswerSec: Math.round(secs / a.length),
    }];
  }).slice(-10);

  return (
    <main className="main">
      <div className="page-head row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div className="eyebrow">Your interviews</div>
          <h1>History</h1>
          <p style={{ margin: 0 }}>Every interview you&apos;ve done, newest first. Open one to replay your answers and reread the report.</p>
        </div>
        <Link className="btn primary" href="/setup">New interview</Link>
      </div>
      {deleted && <div className="notice good" style={{ marginBottom: "1rem" }}>Interview deleted from your History.</div>}
      <ProgressChart points={points} />
      {rows.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "2.5rem 1.5rem" }}>
          <h2>No interviews yet</h2>
          <p className="muted">Your practice interviews will appear here once you&apos;ve done one.</p>
          <Link className="btn primary" href="/setup">Start your first interview</Link>
        </div>
      ) : (
        <HistoryTable rows={rows.map((r) => ({ ...r, report: rep.get(r.id) ?? null }))} />
      )}
    </main>
  );
}
