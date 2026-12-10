export default function Loading() {
  return (
    <main className="main narrow">
      <div className="card" style={{ textAlign: "center", padding: "2.5rem 1.5rem" }}>
        <div className="status-line" style={{ justifyContent: "center" }}><span className="spinner" /> <strong>Opening your interview…</strong></div>
        <p className="muted small" style={{ marginTop: "0.6rem" }}>Your questions are ready. This takes a second or two.</p>
      </div>
    </main>
  );
}
