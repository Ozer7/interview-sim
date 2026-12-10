import Link from "next/link";
import { requirePageProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { closeStaleFor } from "@/lib/interviews";
import HistoryTable from "@/components/HistoryTable";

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
    ? await db().from("reports").select("interview_id, status").in("interview_id", ids)
    : { data: [] as { interview_id: string; status: string }[] };
  const rep = new Map((reports ?? []).map((r) => [r.interview_id, r.status]));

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
