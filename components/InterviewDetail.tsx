"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, sleep } from "@/lib/client/api";
import { splitFillers } from "@/lib/measures";

type Measures = {
  fillers: { total: number; perMinute: number; breakdown: Record<string, number>; flagged: boolean };
  answerLength: { seconds: number; flagged: boolean; reason: string | null };
  rambling: { flagged: boolean; quote: string | null; reason: string | null };
  timeToStart: { seconds: number | null; flagged: boolean };
};
type ReportAnswer = { ord: number; turnId: string; label: string; question: string; note: string; quote: string; measures: Measures };
type Report = {
  status: "pending" | "ready" | "failed";
  summary: string | null;
  answers: ReportAnswer[] | null;
  fixes: { answer_ord: number; title: string; detail: string }[] | null;
  totals: { fillers: number; avgAnswerSec: number; longStarts: number; answers: number } | null;
  prompt_version: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
};
export type DetailTurn = {
  id: string; ord: number; main_index: number; followup_index: number; question_text: string;
  live_transcript: string | null; answer_transcript: string | null; audio_url: string | null;
  time_to_start_ms: number | null; answer_length_ms: number | null; auto_ended: boolean;
};
export type DetailInterview = {
  id: string; target_role: string | null; length: number; status: string; started_at: string; ended_at: string | null;
  deleted_by_user: boolean; failure_reason: string | null;
};

const STATUS: Record<string, [string, string]> = {
  completed: ["Completed", "good"],
  ended_early: ["Ended early", "warn"],
  failed: ["Failed", "bad"],
  in_progress: ["In progress", "info"],
};
export function StatusPill({ status }: { status: string }) {
  const [label, cls] = STATUS[status] ?? [status, ""];
  return <span className={`pill ${cls}`}>{label}</span>;
}

// Short, concrete practice tips shown under a flagged measure.
const TIPS = {
  fillers: "Swap fillers for a silent pause. Slow down a little and take a breath before each new point.",
  short: "Add the situation, what you personally did, and the result. Aim for about 60–90 seconds.",
  long: "Lead with the result, then give two or three key details. Cut the background.",
  rambling: "Plan your ending before you start: state the result and what you learned, then stop.",
  slow: "It's fine to say \"Let me think for a second.\" Then open with the situation in one sentence.",
};

/** A short chime and tab-title alert when the report finishes (useful if you switched tabs). */
function announceReady() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = "sine";
      const t = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch {}
  if (document.hidden) {
    const old = document.title;
    document.title = "✓ Your report is ready";
    const back = () => { document.title = old; document.removeEventListener("visibilitychange", back); };
    document.addEventListener("visibilitychange", back);
  }
}

function dur(sec: number) {
  const s = Math.round(sec);
  return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

type M = { measures: Measures };

/** The numbers in the "At a glance" card, shared with "Compared to last time". */
function glance(a: M[]) {
  const totalMin = a.reduce((s, x) => s + x.measures.answerLength.seconds, 0) / 60;
  const fillers = a.reduce((s, x) => s + x.measures.fillers.total, 0);
  return {
    clean: a.filter((x) => !x.measures.fillers.flagged && !x.measures.answerLength.flagged && !x.measures.rambling.flagged && !x.measures.timeToStart.flagged).length,
    rate: totalMin > 0 ? Math.round((fillers / Math.max(totalMin, 0.25)) * 10) / 10 : 0,
    avgLen: Math.round(a.reduce((s, x) => s + x.measures.answerLength.seconds, 0) / Math.max(1, a.length)),
    slow: a.filter((x) => x.measures.timeToStart.flagged).length,
    ramble: a.filter((x) => x.measures.rambling.flagged).length,
    n: a.length,
  };
}

/** One line under a verdict tile: last time's value and whether this time is better. */
function Delta({ now, before, label, lowerIsBetter = true }: { now: number; before: number; label: string; lowerIsBetter?: boolean }) {
  const same = Math.abs(now - before) < 1e-9;
  const better = !same && (lowerIsBetter ? now < before : now > before);
  return (
    <div className={`delta ${same ? "same" : better ? "better" : "worse"}`}>
      Last time {label}
      <span className="sr-only">{same ? ", no change" : better ? ", better now" : ", worse now"}</span>
      <span aria-hidden> {same ? "· same" : better ? "↑ better" : "↓ worse"}</span>
    </div>
  );
}

/** How far an average answer length is from the 30 s to 2 min range (0 when inside it). */
const lenOff = (sec: number) => (sec < 30 ? 30 - sec : sec > 120 ? sec - 120 : 0);

export default function InterviewDetail(props: {
  interview: DetailInterview;
  turns: DetailTurn[];
  report: Report | null;
  rating: { score: number; comment: string | null } | null;
  /** The owner's previous interview with a report, for "Compared to last time". */
  previous?: { id: string; started_at: string; answers: M[] } | null;
  isOwner: boolean;
  /** The public example on /example: no saving, rating or deleting. */
  demo?: boolean;
  fresh?: boolean;
  backHref: string;
  backLabel: string;
}) {
  const router = useRouter();
  const { interview, turns } = props;
  // Same role and length as this interview, filled in on the setup screen.
  const practiceAgainHref = `/setup?${new URLSearchParams({ ...(interview.target_role ? { role: interview.target_role } : {}), length: String(interview.length) })}`;
  const [report, setReport] = useState<Report | null>(props.report);
  const [genState, setGenState] = useState<"idle" | "working" | "error">("idle");
  const [genError, setGenError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const started = useRef(false);

  const canReport = interview.status !== "in_progress" && turns.length > 0;
  const autoGenerate = canReport && interview.status !== "failed" && (!report || report.status === "pending");

  async function generate() {
    setGenState("working");
    setGenError("");
    const t0 = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 500);
    try {
      for (let i = 0; i < 60; i++) {
        const res = await api<{ report: Report; message?: string }>(`/api/interviews/${interview.id}/report`, { method: "POST" });
        if (res.ok && res.data.report?.status === "ready") {
          setReport(res.data.report);
          if (Date.now() - t0 > 2500) announceReady();
          setGenState("idle");
          return;
        }
        if (res.status === 202) { await sleep(3000); continue; } // another tab is generating it
        setGenState("error");
        setGenError(res.data?.message ?? "We couldn't produce your report.");
        return;
      }
      setGenState("error");
      setGenError("The report is taking too long.");
    } finally {
      clearInterval(timer);
    }
  }

  useEffect(() => {
    if (autoGenerate && !started.current) {
      started.current = true;
      generate();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function printReport() {
    const all = Array.from(document.querySelectorAll("details.answer")) as HTMLDetailsElement[];
    const was = all.map((d) => d.open);
    all.forEach((d) => (d.open = true));
    const restore = () => { all.forEach((d, i) => (d.open = was[i])); window.removeEventListener("afterprint", restore); };
    window.addEventListener("afterprint", restore);
    window.print();
  }

  async function doDelete() {
    setDeleting(true);
    const res = await api(`/api/interviews/${interview.id}`, { method: "DELETE" });
    if (res.ok) router.replace("/history?deleted=1");
    else { setDeleting(false); setConfirmDelete(false); alertish(res.data?.message ?? "Couldn't delete. Please try again."); }
  }
  const [toast, setToast] = useState("");
  function alertish(m: string) { setToast(m); setTimeout(() => setToast(""), 5000); }

  const date = new Date(interview.started_at);
  const ready = report?.status === "ready" && report.answers && report.fixes;
  const reportByTurn = new Map((report?.answers ?? []).map((a) => [a.turnId, a]));

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <Link href={props.backHref} className="small no-print">← {props.backLabel}</Link>
        <div className="row" style={{ gap: "0.5rem" }}>
          {ready && <button className="btn sm" onClick={printReport} title="Opens your browser's print window. Choose Save as PDF to download.">Print / Save as PDF</button>}
          {props.isOwner && interview.status !== "in_progress" && (
            <button className="btn sm danger" onClick={() => setConfirmDelete(true)}>Delete from History</button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head" style={{ marginBottom: "0.3rem" }}>
          <div>
            <div className="eyebrow">
              {interview.target_role ?? "No role given"}. {interview.length === 3 ? "Short" : "Standard"} interview.{" "}
              {new Date(interview.started_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}.
            </div>
            <h1 style={{ marginBottom: 0 }}>Feedback report</h1>
          </div>
          <div className="row">
            {interview.deleted_by_user && <span className="pill bad">Deleted by user</span>}
            <StatusPill status={interview.status} />
          </div>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          {date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" })} at{" "}
          {date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET · {turns.length} answer{turns.length === 1 ? "" : "s"}
        </p>
        {interview.status === "failed" && (
          <div className="notice bad small" style={{ marginTop: "0.8rem" }}>
            This interview failed{interview.failure_reason ? `: ${interview.failure_reason}` : "."} What was captured is saved below. It doesn&apos;t count toward the daily limit.
          </div>
        )}
        {interview.status === "ended_early" && turns.length > 0 && (
          <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>Ended before all questions were asked. The report covers the answers given.</p>
        )}
      </div>

      {/* ───── Report ───── */}
      {turns.length === 0 ? (
        <div className="notice">No answers were recorded in this interview, so there is no report.</div>
      ) : genState === "working" ? (
        <div className="card" role="status">
          <div className="row"><span className="spinner" /><strong>Analyzing your answers…</strong><span className="muted small">{elapsed} s</span></div>
          <p className="muted small" style={{ margin: "0.6rem 0 0" }}>
            Transcribing your answers word for word, counting filler words and pauses, and writing your notes. Usually under 30 seconds. We&apos;ll play a sound when it&apos;s ready.
          </p>
        </div>
      ) : genState === "error" || report?.status === "failed" ? (
        <div className="notice bad" role="alert">
          <h3>We couldn&apos;t produce the report</h3>
          <p className="small">{genError || "The analyzer didn't finish."} Your interview and answers are saved.</p>
          <button className="btn sm" onClick={generate}>Retry</button>
        </div>
      ) : !ready && canReport ? (
        <div className="card">
          <p style={{ marginTop: 0 }}>No report yet for this interview.</p>
          <button className="btn primary" onClick={generate}>Create report from the {turns.length} saved answer{turns.length === 1 ? "" : "s"}</button>
        </div>
      ) : ready ? (
        <>
          <div className="fixes">
            <h2>Top 3 things to fix</h2>
            <ol>
              {report!.fixes!.map((f, i) => (
                <li key={i}>
                  <strong>{f.title}</strong> <a className="ref" href={`#answer-${f.answer_ord}`}>Answer {f.answer_ord}</a>
                  <div className="small" style={{ color: "var(--ink-2)" }}>{f.detail}</div>
                </li>
              ))}
            </ol>
          </div>
          {(() => {
            const a = report!.answers!;
            const { clean, rate, avgLen, slow, ramble } = glance(a);
            const prev = props.previous && props.previous.answers.length ? glance(props.previous.answers) : null;
            const pct = (x: number, n: number) => x / Math.max(1, n);
            return (
              <div className="card">
                <div className="card-head" style={{ marginBottom: "0.75rem" }}>
                  <h2 style={{ margin: 0 }}>At a glance</h2>
                  <span className={`pill ${clean === a.length ? "good" : "warn"}`}>{clean} of {a.length} answers with no flags</span>
                </div>
                {report!.summary && <p style={{ fontSize: "1.02rem", marginTop: 0 }}>{report!.summary}</p>}
                <div className="summary-grid">
                  <div className={`verdict ${rate > 5 ? "warn" : "good"}`}><div className="k">Filler words</div><div className="v">{rate}/min</div><div className="s">{rate > 5 ? "Above 5 per minute" : "Under control"}</div>{prev && <Delta now={rate} before={prev.rate} label={`${prev.rate}/min`} />}</div>
                  <div className={`verdict ${avgLen < 30 || avgLen > 120 ? "warn" : "good"}`}><div className="k">Average answer</div><div className="v">{dur(avgLen)}</div><div className="s">{avgLen < 30 ? "On the short side" : avgLen > 120 ? "On the long side" : "Good length"}</div>{prev && <Delta now={lenOff(avgLen)} before={lenOff(prev.avgLen)} label={dur(prev.avgLen)} />}</div>
                  <div className={`verdict ${ramble ? "warn" : "good"}`}><div className="k">Rambling</div><div className="v">{ramble} of {a.length}</div><div className="s">{ramble ? "Some answers lost focus" : "Stayed on point"}</div>{prev && <Delta now={pct(ramble, a.length)} before={pct(prev.ramble, prev.n)} label={`${prev.ramble} of ${prev.n}`} />}</div>
                  <div className={`verdict ${slow ? "warn" : "good"}`}><div className="k">Slow starts</div><div className="v">{slow} of {a.length}</div><div className="s">{slow ? "Over 10 s before speaking" : "Started promptly"}</div>{prev && <Delta now={pct(slow, a.length)} before={pct(prev.slow, prev.n)} label={`${prev.slow} of ${prev.n}`} />}</div>
                </div>
                {prev && props.previous && (
                  <p className="tiny muted" style={{ margin: "0.7rem 0 0" }}>
                    Compared to your <Link href={`/interviews/${props.previous.id}`}>last interview</Link> (answers with no flags: {clean} of {a.length} now, {prev.clean} of {prev.n} then).
                  </p>
                )}
              </div>
            );
          })()}
          <div>
            <h2>Answer by answer</h2>
            {report!.answers!.map((a, idx) => {
              const turn = turns.find((t) => t.id === a.turnId);
              const m = a.measures;
              const fillerDetail = Object.entries(m.fillers.breakdown).map(([k, v]) => `${k} ×${v}`).join(", ");
              return (
                <details key={a.ord} className="answer" id={`answer-${a.ord}`} open={idx === 0}>
                  <summary>
                    <span>
                      <strong>Answer {a.ord}</strong> <span className="muted small">· {a.label}</span>
                      <br />
                      <span className="small" style={{ color: "var(--ink-2)" }}>{a.question}</span>
                    </span>
                    {(() => {
                      const n = [m.fillers.flagged, m.answerLength.flagged, m.rambling.flagged, m.timeToStart.flagged].filter(Boolean).length;
                      return n > 0
                        ? <span className="pill warn" style={{ flex: "none" }}>{n} flag{n === 1 ? "" : "s"}</span>
                        : <span className="pill good" style={{ flex: "none" }}>No flags</span>;
                    })()}
                  </summary>
                  <div className="body">
                    <p style={{ marginBottom: "0.3rem" }}>{a.note}</p>
                    <blockquote className="quote"><span className="muted" style={{ fontStyle: "normal" }}>You said: </span>&ldquo;{a.quote}&rdquo;</blockquote>
                    <div className="measures">
                      <div className={`measure ${m.fillers.flagged ? "flag" : ""}`}>
                        <div className="k">Filler words</div>
                        <div className="v">{m.fillers.total} · {m.fillers.perMinute}/min</div>
                        {fillerDetail && <div className="tiny muted">{fillerDetail}</div>}
                        {m.fillers.flagged ? <div className="why">Flagged: over 5 per min</div> : <div className="ok">OK</div>}
                      </div>
                      <div className={`measure ${m.answerLength.flagged ? "flag" : ""}`}>
                        <div className="k">Answer length</div>
                        <div className="v">{dur(m.answerLength.seconds)}</div>
                        {m.answerLength.flagged ? <div className="why">Flagged: {m.answerLength.reason?.toLowerCase()}</div> : <div className="ok">OK</div>}
                        {turn?.auto_ended && <div className="tiny muted">Stopped at the 3:00 limit</div>}
                      </div>
                      <div className={`measure ${m.rambling.flagged ? "flag" : ""}`}>
                        <div className="k">Rambling</div>
                        <div className="v">{m.rambling.flagged ? "Yes" : "No"}</div>
                        {m.rambling.flagged ? <div className="why">Flagged: {m.rambling.reason}</div> : <div className="ok">OK</div>}
                      </div>
                      <div className={`measure ${m.timeToStart.flagged ? "flag" : ""}`}>
                        <div className="k">Time to start</div>
                        <div className="v">{m.timeToStart.seconds == null ? "—" : `${m.timeToStart.seconds} s`}</div>
                        {m.timeToStart.flagged ? <div className="why">Flagged: over 10 seconds</div> : <div className="ok">OK</div>}
                      </div>
                    </div>
                    {(() => {
                      const tips = [
                        m.fillers.flagged && ["Filler words", TIPS.fillers],
                        m.answerLength.flagged && ["Answer length", m.answerLength.seconds < 30 ? TIPS.short : TIPS.long],
                        m.rambling.flagged && ["Rambling", TIPS.rambling],
                        m.timeToStart.flagged && ["Time to start", TIPS.slow],
                      ].filter(Boolean) as [string, string][];
                      return tips.length ? (
                        <div className="tip" style={{ marginTop: "0.7rem", fontSize: "0.86rem", padding: "0.6rem 0.8rem" }}>
                          <strong>How to fix it</strong>
                          <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1.1rem" }}>
                            {tips.map(([k, t]) => <li key={k}><strong>{k}:</strong> {t}</li>)}
                          </ul>
                        </div>
                      ) : null;
                    })()}
                    {m.rambling.flagged && m.rambling.quote && (
                      <p className="small" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
                        <span className="muted">Where it rambled:</span> &ldquo;{m.rambling.quote}&rdquo;
                      </p>
                    )}
                    {turn?.audio_url && <audio controls preload="none" src={turn.audio_url} aria-label={`Recording of answer ${a.ord}`} />}
                  </div>
                </details>
              );
            })}
          </div>
          {props.isOwner && <div className="no-print"><Rating interviewId={interview.id} initial={props.rating} /></div>}
          {!props.isOwner && props.rating && (
            <div className="card">
              <strong>User&apos;s rating: {props.rating.score}/5</strong>
              {props.rating.comment && <p className="muted" style={{ margin: "0.3rem 0 0" }}>&ldquo;{props.rating.comment}&rdquo;</p>}
            </div>
          )}
        </>
      ) : null}

      {/* ───── Full transcript ───── */}
      {turns.length > 0 && (
        <div className="card no-print">
          <h2>Full transcript</h2>
          <p className="muted small">{props.demo ? "Each question and the answer, word for word." : "Each question, your answer word for word, and the recording."}{" "}
            Filler words like <mark className="filler">um</mark> and <mark className="filler">you know</mark> are highlighted.</p>
          {turns.map((t, i) => {
            const text = (t.answer_transcript ?? t.live_transcript ?? "").trim();
            const ra = reportByTurn.get(t.id);
            return (
              <div key={t.id} className="transcript-turn">
                <div className="tiny muted">
                  Answer {i + 1} · Question {t.main_index + 1}{t.followup_index ? ` · follow-up ${t.followup_index}` : ""}
                  {t.answer_length_ms != null && ` · ${dur(t.answer_length_ms / 1000)}`}
                  {ra && " · "}{ra && <a href={`#answer-${ra.ord}`}>see feedback</a>}
                </div>
                <div className="q">Interviewer: {t.question_text}</div>
                <div className="a">
                  You:{" "}
                  {text ? (
                    splitFillers(text).map((p, k) =>
                      p.filler ? <mark key={k} className="filler" title="Filler word">{p.text}</mark> : <span key={k}>{p.text}</span>,
                    )
                  ) : (
                    <span className="muted">(nothing transcribed)</span>
                  )}
                </div>
                {t.audio_url ? (
                  <audio controls preload="none" src={t.audio_url} aria-label={`Recording of answer ${i + 1}`} />
                ) : props.demo ? null : (
                  <div className="tiny muted" style={{ marginTop: "0.3rem" }}>No recording saved for this answer.</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {props.isOwner && (
        <div className="row no-print">
          <Link className="btn primary" href={practiceAgainHref}>Practice again</Link>
          <Link className="btn" href="/history">All my interviews</Link>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="del-title">
          <div className="modal">
            <h2 id="del-title">Delete this interview?</h2>
            <p className="muted">It will disappear from your History. As the recording notice says, the course team and instructor keep their copy.</p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</button>
              <button className="btn danger" onClick={doDelete} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="notice bad" role="alert">{toast}</div>}
    </div>
  );
}

function Rating({ interviewId, initial }: { interviewId: string; initial: { score: number; comment: string | null } | null }) {
  const [score, setScore] = useState<number | null>(initial?.score ?? null);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(initial ? "saved" : "idle");
  const [msg, setMsg] = useState("");
  async function save() {
    if (!score) return;
    setState("saving");
    const res = await api(`/api/interviews/${interviewId}/rating`, { method: "POST", json: { score, comment } });
    if (res.ok) setState("saved");
    else { setState("error"); setMsg(res.data?.message ?? "Couldn't save your rating."); }
  }
  return (
    <div className="card">
      <h2>How useful was this report?</h2>
      <p className="muted small">1 = not useful, 5 = very useful. Your rating helps the team improve the feedback.</p>
      <div className="stars" role="group" aria-label="Rating from 1 to 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="star" aria-pressed={score === n} onClick={() => { setScore(n); if (state === "saved") setState("idle"); }}>
            {n}
          </button>
        ))}
      </div>
      <label className="field" style={{ marginTop: "0.8rem" }}>
        <span className="field-label">Comment <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></span>
        <textarea className="input" rows={3} maxLength={2000} value={comment} onChange={(e) => { setComment(e.target.value); if (state === "saved") setState("idle"); }} placeholder="What was helpful or missing?" />
      </label>
      <div className="row" style={{ marginTop: "0.7rem" }}>
        <button className="btn dark" onClick={save} disabled={!score || state === "saving" || state === "saved"}>
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved with the interview ✓" : "Save rating"}
        </button>
        {!score && <span className="small muted">Pick a number first.</span>}
        {state === "error" && <span className="small" style={{ color: "var(--bad)" }}>{msg}</span>}
      </div>
    </div>
  );
}
