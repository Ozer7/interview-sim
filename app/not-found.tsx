import Link from "next/link";

export default function NotFound() {
  return (
    <main className="main narrow">
      <div className="card" style={{ textAlign: "center", padding: "2.5rem 1.5rem" }}>
        <h1>Page not found</h1>
        <p className="muted">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="btn primary" href="/history">Go to History</Link>
          <Link className="btn" href="/">Home</Link>
        </div>
      </div>
    </main>
  );
}
