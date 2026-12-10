"use client";
import Link from "next/link";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="main narrow">
      <div className="card" style={{ textAlign: "center", padding: "2.5rem 1.5rem" }}>
        <h1>Something went wrong</h1>
        <p className="muted">This page couldn&apos;t load. Your saved interviews are safe.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn primary" onClick={reset}>Try again</button>
          <Link className="btn" href="/">Home</Link>
        </div>
      </div>
    </main>
  );
}
