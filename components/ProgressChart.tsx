// Two small line charts on History: filler words per minute and average answer length,
// one point per interview with a report. Plain SVG, rendered on the server.

export type ProgressPoint = { date: string; fillersPerMin: number; avgAnswerSec: number };

function Line({
  points, value, max, color, threshold, thresholdLabel, label, format,
}: {
  points: ProgressPoint[];
  value: (p: ProgressPoint) => number;
  max: number;
  color: string;
  threshold?: [number, number];
  thresholdLabel?: string;
  label: string;
  format: (v: number) => string;
}) {
  const W = 320, H = 140, L = 34, R = 10, T = 14, B = 26;
  const x = (i: number) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
  const y = (v: number) => T + (1 - Math.min(v, max) / max) * (H - T - B);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(value(p)).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <figure style={{ margin: 0 }}>
      <figcaption className="small" style={{ marginBottom: "0.3rem" }}>
        <strong>{label}</strong> <span className="muted">· latest {format(value(last))}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} across your last ${points.length} interviews`}>
        {threshold && (
          <rect x={L} y={y(threshold[1])} width={W - L - R} height={Math.max(0, y(threshold[0]) - y(threshold[1]))} fill="var(--good-soft)" />
        )}
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 6} y={y(v) + 4} fontSize="10" textAnchor="end" fill="var(--muted)">{format(v)}</text>
          </g>
        ))}
        <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(value(p))} r="3.5" fill="var(--surface)" stroke={color} strokeWidth="2">
            <title>{`${p.date}: ${format(value(p))}`}</title>
          </circle>
        ))}
        <text x={L} y={H - 8} fontSize="10" fill="var(--muted)">{points[0].date}</text>
        <text x={W - R} y={H - 8} fontSize="10" fill="var(--muted)" textAnchor="end">{last.date}</text>
      </svg>
      {thresholdLabel && <div className="tiny muted">Green band: {thresholdLabel}</div>}
    </figure>
  );
}

export default function ProgressChart({ points }: { points: ProgressPoint[] }) {
  if (points.length < 2) return null;
  const maxF = Math.max(10, Math.ceil(Math.max(...points.map((p) => p.fillersPerMin)) / 5) * 5);
  const maxL = Math.max(150, Math.ceil(Math.max(...points.map((p) => p.avgAnswerSec)) / 30) * 30);
  return (
    <div className="card chart-card" style={{ marginBottom: "1.25rem" }}>
      <div className="card-head" style={{ marginBottom: "0.75rem" }}>
        <h2 style={{ margin: 0 }}>Your progress</h2>
        <span className="small muted">Last {points.length} interviews with a report</span>
      </div>
      <div className="grid-2">
        <Line points={points} value={(p) => p.fillersPerMin} max={maxF} color="var(--accent)" threshold={[0, 5]} thresholdLabel="5 or fewer per minute" label="Filler words per minute" format={(v) => (Math.round(v * 10) / 10).toString()} />
        <Line points={points} value={(p) => p.avgAnswerSec} max={maxL} color="var(--good)" threshold={[30, 120]} thresholdLabel="30 s to 2 min" label="Average answer length" format={(v) => `${Math.round(v)}s`} />
      </div>
    </div>
  );
}
