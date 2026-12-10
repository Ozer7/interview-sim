/** Grey placeholder shapes shown while a page loads, roughly matching the page that's coming. */
export function Bar({ w = "100%", h = 14, style }: { w?: string | number; h?: number; style?: React.CSSProperties }) {
  return <span className="sk" style={{ width: w, height: h, ...style }} />;
}

export function SkeletonPage({ kind }: { kind: "list" | "report" | "setup" | "generic" }) {
  return (
    <main className={`main ${kind === "report" ? "narrow" : ""}`} aria-busy="true" aria-label="Loading">
      <span className="sr-only" role="status">Loading…</span>
      <div className="page-head" aria-hidden>
        <Bar w={90} h={11} />
        <Bar w={kind === "report" ? "55%" : 260} h={30} style={{ marginTop: 10 }} />
        <Bar w="45%" style={{ marginTop: 12 }} />
      </div>
      <div className="stack" aria-hidden>
        {kind === "list" && (
          <div className="card">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="sk-row">
                <Bar w="22%" /> <Bar w="30%" /> <Bar w="14%" /> <Bar w="12%" />
              </div>
            ))}
          </div>
        )}
        {kind === "report" && (
          <>
            <div className="card"><Bar w="40%" h={20} /><Bar style={{ marginTop: 14 }} /><Bar w="80%" style={{ marginTop: 8 }} /></div>
            <div className="sk-grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="card"><Bar w="60%" h={11} /><Bar w="45%" h={24} style={{ marginTop: 10 }} /></div>)}</div>
            <div className="card"><Bar w="30%" h={18} /><Bar style={{ marginTop: 14 }} /><Bar w="90%" style={{ marginTop: 8 }} /><Bar w="70%" style={{ marginTop: 8 }} /></div>
          </>
        )}
        {kind === "setup" && (
          <>
            <div className="card"><Bar w="35%" h={18} /><Bar w="100%" h={40} style={{ marginTop: 14 }} /></div>
            <div className="card"><Bar w="40%" h={18} /><Bar w={180} h={38} style={{ marginTop: 14 }} /></div>
          </>
        )}
        {kind === "generic" && (
          <div className="card"><Bar w="40%" h={18} /><Bar style={{ marginTop: 14 }} /><Bar w="85%" style={{ marginTop: 8 }} /></div>
        )}
      </div>
    </main>
  );
}
