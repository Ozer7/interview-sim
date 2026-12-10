"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, sleep } from "@/lib/client/api";
import { checkSupport, micHelp, type Support } from "@/lib/client/browser";
import { testVoice } from "@/lib/client/speech";

type Cap = { used: number; cap: number; remaining: number | null; exempt: boolean; blocked: boolean; resetsAt: string };
type MicState = "idle" | "remembered" | "asking" | "listening" | "heard" | "blocked" | "missing" | "busy" | "error";

/** A passed mic check is remembered on this browser for two weeks, as long as the mic is still allowed. */
const MIC_KEY = "is.micCheckedAt";
const MIC_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function resetText(iso: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const mins = Math.max(0, Math.round((d.getTime() - Date.now()) / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${time} your time (in ${h ? `${h} h ` : ""}${m} min)`;
}

export default function SetupClient({
  cap: initialCap, firstName, initialRole = "", initialLength = 3,
}: { cap: Cap; firstName: string | null; initialRole?: string; initialLength?: 3 | 5 }) {
  const router = useRouter();
  const [cap, setCap] = useState(initialCap);
  const [support, setSupport] = useState<Support | null>(null);
  const [role, setRole] = useState(initialRole);
  const [length, setLength] = useState<3 | 5>(initialLength);
  const [mic, setMic] = useState<MicState>("idle");
  const [level, setLevel] = useState(0);
  const [micLabel, setMicLabel] = useState("");
  const [starting, setStarting] = useState(false);
  const [startMsg, setStartMsg] = useState<{ kind: "info" | "bad"; text: string } | null>(null);
  const [startSecs, setStartSecs] = useState(0);
  const [voice, setVoice] = useState<"idle" | "playing" | "ok" | "failed">("idle");
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [showTour, setShowTour] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const heardMsRef = useRef(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try { setShowTour(localStorage.getItem("is.tourDone") !== "1"); } catch { setShowTour(true); }
    setSupport(checkSupport());
    // If the mic is already blocked, say so before the user even clicks.
    (navigator as any).permissions?.query({ name: "microphone" }).then((p: any) => {
      if (p.state === "denied") setMic("blocked");
      else if (p.state === "granted") {
        let at = 0;
        try { at = Number(localStorage.getItem(MIC_KEY) || 0); } catch {}
        if (at && Date.now() - at < MIC_TTL_MS) setMic((m) => (m === "idle" ? "remembered" : m));
      }
    }).catch(() => {});
    return stopMic;
  }, []);

  function stopMic() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  }

  async function runMicCheck() {
    stopMic();
    heardMsRef.current = 0;
    setMic("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      setMicLabel(stream.getAudioTracks()[0]?.label || "Default microphone");
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new Ctx();
      ctxRef.current = ctx;
      await ctx.resume();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      setMic("listening");
      let last = performance.now();
      const tick = () => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const now = performance.now();
        setLevel(Math.min(1, rms * 9));
        if (rms > 0.03) heardMsRef.current += now - last;
        last = now;
        if (heardMsRef.current > 700) {
          setMic((m) => {
            if (m !== "listening") return m;
            try { localStorage.setItem(MIC_KEY, String(Date.now())); } catch {}
            return "heard";
          });
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (e: any) {
      const name = e?.name ?? "";
      try { localStorage.removeItem(MIC_KEY); } catch {}
      if (name === "NotAllowedError" || name === "SecurityError") setMic("blocked");
      else if (name === "NotFoundError" || name === "OverconstrainedError") setMic("missing");
      else if (name === "NotReadableError" || name === "AbortError") setMic("busy");
      else setMic("error");
    }
  }

  async function checkVoice() {
    setVoice("playing");
    const r = await testVoice();
    setVoice(r.ok ? "ok" : "failed");
    setVoiceName(r.voice);
  }

  async function start() {
    if (starting) return;
    setStarting(true);
    setStartSecs(0);
    const t0 = Date.now();
    const timer = window.setInterval(() => setStartSecs(Math.round((Date.now() - t0) / 1000)), 500);
    const opened = await doStart().catch(() => false);
    // Keep the timer running while the interview page opens; it stops when this page goes away.
    if (!opened) { clearInterval(timer); setStarting(false); }
  }

  async function doStart(): Promise<boolean> {
    setStartMsg({ kind: "info", text: "Preparing your questions…" });
    let res = await api("/api/interviews", { method: "POST", json: { targetRole: role, length } });
    if (res.status === 502 || res.status === 0 || res.status >= 500) {
      setStartMsg({ kind: "info", text: "The AI interviewer didn't respond. Trying again…" });
      await sleep(1200);
      res = await api("/api/interviews", { method: "POST", json: { targetRole: role, length } });
    }
    if (res.ok && res.data?.id) {
      stopMic();
      setStartMsg({ kind: "info", text: "Questions ready. Opening the interview…" });
      router.push(`/interview/${res.data.id}`);
      return true;
    }
    setStarting(false);
    if (res.status === 429) {
      setCap((c) => ({ ...c, blocked: true, remaining: 0, resetsAt: res.data?.resetsAt ?? c.resetsAt }));
      setStartMsg(null);
    } else if (res.status === 502) {
      setStartMsg({
        kind: "bad",
        text: "The AI service isn't responding right now, so the interview couldn't start. It was saved as failed and doesn't count toward your daily limit. Please try again in a minute.",
      });
    } else {
      setStartMsg({ kind: "bad", text: res.data?.message ?? "Something went wrong. Please try again." });
    }
    return false;
  }

  function closeTour() {
    setShowTour(false);
    try { localStorage.setItem("is.tourDone", "1"); } catch {}
  }

  const micOk = mic === "heard" || mic === "remembered";
  const supported = support?.ok ?? false;
  const canStart = supported && micOk && !cap.blocked && !starting;
  const help = micHelp(support?.browser ?? "Chrome");

  return (
    <>
    {showTour ? (
      <div className="tour" role="region" aria-label="How it works">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <strong>First time here? Here&apos;s how it works.</strong>
          <button className="btn sm" onClick={closeTour}>Got it</button>
        </div>
        <ol>
          <li><b><span className="num">1</span>Check your setup</b>Allow the microphone, say a few words until it shows <em>We can hear you</em>, and play the test voice.</li>
          <li><b><span className="num">2</span>Answer out loud</b>The interviewer asks, you answer. Pauses are fine. Click <strong>Done answering</strong><span className="kbd-hint"> or press <kbd>Space</kbd></span> when you finish.</li>
          <li><b><span className="num">3</span>Read your report</b>When the questions run out (or you end early), your report with the top 3 fixes is ready in under a minute.</li>
        </ol>
      </div>
    ) : mounted ? (
      <p className="small" style={{ marginTop: "-0.75rem", marginBottom: "1rem" }}>
        <button className="linklike small" style={{ color: "var(--accent)", padding: 0 }} onClick={() => setShowTour(true)}>How does it work?</button>
      </p>
    ) : null}
    <div className="grid-2" style={{ alignItems: "start" }}>
      <div className="card stack">
        <div>
          <span className="field-label">Interview type</span>
          <div className="segmented">
            <button type="button" className="seg" aria-pressed="true">
              <strong>Behavioral</strong>
              <span>Past experiences: teamwork, conflict, mistakes…</span>
            </button>
            <button type="button" className="seg" disabled aria-pressed="false" title="Not available in v1">
              <strong>Technical</strong>
              <span>Coming later</span>
            </button>
          </div>
        </div>

        <label className="field">
          <span className="field-label">Target role <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></span>
          <input
            className="input"
            value={role}
            maxLength={80}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. Software engineering intern"
            autoComplete="off"
          />
          <span className="tiny muted">The questions will fit this role.</span>
        </label>

        <div>
          <span className="field-label">Length</span>
          <div className="segmented">
            {([3, 5] as const).map((n) => (
              <button key={n} type="button" className="seg" aria-pressed={length === n} onClick={() => setLength(n)}>
                <strong>{n === 3 ? "Short" : "Standard"}</strong>
                <span>{n} questions · about {n === 3 ? "10–15" : "20–25"} min</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field-label">Interviewer</span>
          <p className="muted small" style={{ margin: 0 }}>Balanced and businesslike. Asks 1–2 follow-up questions about what you said.</p>
        </div>
      </div>

      <div className="stack">
        {support && !support.ok && (
          <div className="notice bad" role="alert">
            <h3>This browser isn&apos;t supported</h3>
            <p className="small" style={{ margin: 0 }}>
              {support.browser} can&apos;t run the voice interview: {support.reasons.join(" ")} Please open this page in
              current <strong>Chrome</strong>, <strong>Edge</strong> or <strong>Safari</strong> on a laptop or desktop.
            </p>
          </div>
        )}
        {support?.ok && support.mobile && (
          <div className="notice warn small">
            Interviews are designed for a laptop or desktop. On a phone it may work in Chrome or Safari, but it isn&apos;t
            officially supported. History and reports work fine on a phone.
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <h2 style={{ margin: 0 }}>Microphone check</h2>
            {micOk && <span className="pill good">{mic === "remembered" ? "✓ Checked before" : "✓ We can hear you"}</span>}
          </div>
          {mic === "idle" && (
            <>
              <p className="muted small">Your browser will ask to use the microphone. Allow it, then say a few words.</p>
              <button className="btn dark" onClick={runMicCheck} disabled={!supported}>Check my microphone</button>
            </>
          )}
          {mic === "remembered" && (
            <>
              <p className="small" style={{ marginBottom: "0.6rem" }}>Your microphone passed the check on this browser recently, so you can start right away.</p>
              <div className="row" style={{ gap: "0.5rem" }}>
                <button className="btn sm" onClick={runMicCheck}>Check again</button>
                <button className="btn sm" onClick={checkVoice} disabled={voice === "playing"}>
                  {voice === "playing" ? "Playing…" : "Test speakers"}
                </button>
              </div>
              {voice === "ok" && <p className="tiny muted" style={{ margin: "0.4rem 0 0" }}>Voice: {voiceName ?? "browser default"}. Didn&apos;t hear it? Turn your volume up.</p>}
              {voice === "failed" && (
                <div className="notice warn small" style={{ marginTop: "0.5rem" }}>
                  Your browser couldn&apos;t play the interviewer&apos;s voice. You can still do the interview: each question appears on screen.
                </div>
              )}
            </>
          )}
          {mic === "asking" && <p className="muted small">Waiting for you to allow the microphone…</p>}
          {(mic === "listening" || mic === "heard") && (
            <>
              <p className="small" style={{ marginBottom: "0.6rem" }}>
                {micOk ? "Your voice is coming through. You're ready." : "Say something like “testing, one, two, three”…"}
              </p>
              <div className={`wave you ${level > 0.05 ? "on" : ""}`} style={{ height: 40, gap: 4 }} aria-label="Microphone level">
                {Array.from({ length: 16 }, (_, i) => {
                  const shape = 0.4 + 0.6 * Math.abs(Math.sin((i + 1) * 1.3));
                  return <i key={i} style={{ width: 5, height: `${Math.max(4, Math.min(38, level * 44 * shape + 4))}px` }} />;
                })}
              </div>
              <p className="tiny muted" style={{ margin: "0.4rem 0 0" }}>Microphone: {micLabel}</p>
              {micOk && (
                <div style={{ marginTop: "0.9rem", paddingTop: "0.8rem", borderTop: "1px solid var(--line)" }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className="small"><strong>Speakers:</strong> can you hear the interviewer?</span>
                    <button className="btn sm" onClick={checkVoice} disabled={voice === "playing"}>
                      {voice === "playing" ? "Playing…" : voice === "idle" ? "Play test" : "Play again"}
                    </button>
                  </div>
                  {voice === "ok" && <p className="tiny muted" style={{ margin: "0.4rem 0 0" }}>Voice: {voiceName ?? "browser default"}. Didn&apos;t hear it? Turn your volume up.</p>}
                  {voice === "failed" && (
                    <div className="notice warn small" style={{ marginTop: "0.5rem" }}>
                      Your browser couldn&apos;t play the interviewer&apos;s voice. You can still do the interview: each question appears on screen.
                      For voice, try Microsoft Edge or update your browser.
                    </div>
                  )}
                </div>
              )}
              {!micOk && <p className="tiny muted" style={{ marginTop: "0.5rem" }}>Not moving? Check the right microphone is selected in your browser or system settings.</p>}
            </>
          )}
          {mic === "blocked" && (
            <div className="notice bad" role="alert">
              <h3>Microphone blocked</h3>
              <p className="small" style={{ margin: 0 }}>The interview can&apos;t start without a microphone. To allow it:</p>
              <ol className="small">{help.map((h) => <li key={h}>{h}</li>)}</ol>
              <button className="btn sm" style={{ marginTop: "0.6rem" }} onClick={runMicCheck}>Try again</button>
            </div>
          )}
          {mic === "missing" && (
            <div className="notice bad" role="alert">
              <h3>No microphone found</h3>
              <p className="small">Plug in a headset or check your computer&apos;s microphone is turned on, then try again.</p>
              <button className="btn sm" onClick={runMicCheck}>Try again</button>
            </div>
          )}
          {mic === "busy" && (
            <div className="notice bad" role="alert">
              <h3>Microphone in use</h3>
              <p className="small">Another app (Zoom, Teams, Discord…) may be using it. Close that app, then try again.</p>
              <button className="btn sm" onClick={runMicCheck}>Try again</button>
            </div>
          )}
          {mic === "error" && (
            <div className="notice bad" role="alert">
              <p className="small">We couldn&apos;t start the microphone. Reload the page and try again.</p>
              <button className="btn sm" onClick={runMicCheck}>Try again</button>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head" style={{ marginBottom: "0.6rem" }}>
            <h2 style={{ margin: 0 }}>{firstName ? `Ready, ${firstName}?` : "Ready?"}</h2>
            {cap.exempt ? (
              <span className="pill info">Team account · no daily limit</span>
            ) : (
              <span className={`pill ${cap.blocked ? "bad" : "good"}`}>{cap.remaining} of {cap.cap} left today</span>
            )}
          </div>
          {cap.blocked ? (
            <div className="notice warn small">
              You&apos;ve used today&apos;s {cap.cap} interviews. Start unlocks at <strong>{mounted ? resetText(cap.resetsAt) : "midnight New York time"}</strong>.
              Meanwhile you can review past interviews in <Link href="/history">History</Link>.
            </div>
          ) : (
            <p className="muted small">
              The interviewer speaks each question. Answer out loud, take your time, and click <strong>Done answering</strong> when you finish.
            </p>
          )}
          <button className="btn primary big" style={{ width: "100%", marginTop: "0.6rem" }} disabled={!canStart} onClick={start}>
            {starting ? <><span className="spinner" style={{ borderTopColor: "#fff" }} /> Starting…</> : cap.blocked ? (mounted ? `Start unlocks at ${new Date(cap.resetsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Start unlocks at midnight ET") : "Start interview"}
          </button>
          <p className="tiny muted" style={{ marginTop: "0.5rem", textAlign: "center" }}>Works in current Chrome, Edge and Safari on a laptop or desktop.</p>
          {!cap.blocked && !micOk && supported && <p className="tiny muted" style={{ marginTop: "0.5rem", textAlign: "center" }}>Finish the microphone check to unlock Start.</p>}
          {starting && (
            <div className="notice info small" style={{ marginTop: "0.75rem" }} role="status">
              <div className="row" style={{ gap: "0.5rem" }}><span className="spinner" /><strong>{startMsg?.text ?? "Starting…"}</strong><span className="muted">{startSecs} s</span></div>
              <p style={{ margin: "0.4rem 0 0" }}>
                {startSecs < 8 ? "Writing questions for you. This usually takes a few seconds."
                  : startSecs < 25 ? "Still working. The server may be waking up after a quiet period."
                  : "Taking longer than usual. Hang on — it will either start or tell you what went wrong (up to about a minute)."}
              </p>
            </div>
          )}
          {startMsg && !starting && <div className={`notice ${startMsg.kind}`} style={{ marginTop: "0.75rem" }} role="status">{startMsg.text}</div>}
        </div>
      </div>
    </div>
    </>
  );
}
