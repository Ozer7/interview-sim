"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, sleep } from "@/lib/client/api";
import { getSpeechRecognition, micHelp, checkSupport } from "@/lib/client/browser";
import { speak, stopSpeaking } from "@/lib/client/speech";
import { decodeTo16k, encodeWav, pickRecorderMime, toWav16k, TARGET_RATE } from "@/lib/client/wav";

type Q = { ord: number; mainIndex: number; followupIndex: number; text: string; spoken: string };
type Phase = "ready" | "starting" | "speaking" | "listening" | "processing" | "ending" | "failed" | "interrupted" | "micError" | "micLost";

const WARN_AT = 150_000; // 2:30
const LIMIT = 180_000;   // 3:00
const BARS = 12;

function fmt(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function InterviewClient(props: {
  id: string;
  questions: string[];
  targetRole: string | null;
  length: number;
  answeredBefore: number;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>(props.answeredBefore > 0 ? "interrupted" : "ready");
  const [q, setQ] = useState<Q | null>(null);
  const [finalText, setFinalText] = useState("");
  const [interim, setInterim] = useState("");
  const [showTranscript, setShowTranscript] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [status, setStatus] = useState<{ kind: "info" | "warn" | "bad"; text: string } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [answers, setAnswers] = useState(0);
  const [failInfo, setFailInfo] = useState<string>("");
  const [micWarning, setMicWarning] = useState(false);
  const startedAtRef = useRef<number | null>(null); // when the first question started, for the time-left estimate
  const silentSinceRef = useRef<number | null>(null);

  // Live objects (refs so callbacks never see stale values)
  const phaseRef = useRef<Phase>(phase);
  const qRef = useRef<Q | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recogRef = useRef<any>(null);
  // Live transcript source: the browser's own recognition, or (if that fails) short clips sent to the server.
  const liveModeRef = useRef<"browser" | "server">(getSpeechRecognition() ? "browser" : "server");
  const [liveMode, setLiveMode] = useState<"browser" | "server">(liveModeRef.current);
  const srHeardRef = useRef(false);
  const serverLiveRef = useRef<{ timer: number; busy: boolean; sent: number; text: string }>({ timer: 0, busy: false, sent: 0, text: "" });
  const [liveBusy, setLiveBusy] = useState(false);
  const committedRef = useRef("");   // finals from earlier recognition sessions this turn
  const sessionFinalRef = useRef("");
  const interimRef = useRef("");
  const qEndRef = useRef(0);         // when the question finished playing
  const firstWordRef = useRef<number | null>(null);
  const vadRef = useRef<{ timer: number; ambient: number[]; runStart: number | null; threshold: number }>({ timer: 0, ambient: [], runStart: null, threshold: 0.02 });
  const tickRef = useRef<number>(0);
  const warnedRef = useRef(false);
  const endRequestedRef = useRef(false);
  const pendingRef = useRef<Promise<unknown>[]>([]);
  const finishedRef = useRef(false);

  const set = useCallback((p: Phase) => { phaseRef.current = p; setPhase(p); }, []);
  const doneRef = useRef<(() => void) | null>(null);
  const confirmOpenRef = useRef(false);

  // Leaving mid-interview: warn, and if they go anyway, mark it "ended early" (answers stay saved).
  useEffect(() => {
    const active = () => ["speaking", "listening", "processing", "starting"].includes(phaseRef.current);
    const before = (e: BeforeUnloadEvent) => { if (active()) { e.preventDefault(); e.returnValue = ""; } };
    const hide = () => { if (active() && !finishedRef.current) navigator.sendBeacon(`/api/interviews/${props.id}/abandon`); };
    window.addEventListener("beforeunload", before);
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("pagehide", hide);
    };
  }, [props.id]);

  useEffect(() => () => teardown(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: Space = Done answering (only while it's your turn, and not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || phaseRef.current !== "listening" || confirmOpenRef.current) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      e.preventDefault();
      doneRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function teardown() {
    clearInterval(tickRef.current);
    clearInterval(serverLiveRef.current.timer);
    clearInterval(vadRef.current.timer);
    stopSpeaking();
    try { recogRef.current?.abort(); } catch {}
    recogRef.current = null;
    try { if (recorderRef.current?.state === "recording") recorderRef.current.stop(); } catch {}
    streamRef.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close().catch(() => {});
  }

  // ───────────────────────────── setup ─────────────────────────────
  /** Opens the microphone and watches it: unplugged, blocked or muted mid-interview is reported. */
  async function openMic(): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      ctxRef.current?.close().catch(() => {});
      const ctx: AudioContext = new Ctx();
      await ctx.resume();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      analyserRef.current = analyser;
      const track = stream.getAudioTracks()[0];
      if (track) {
        track.onended = () => { if (streamRef.current === stream) micLost(); };
        track.onmute = () => { if (streamRef.current === stream && phaseRef.current === "listening") setMicWarning(true); };
        track.onunmute = () => setMicWarning(false);
      }
      return true;
    } catch (e: any) {
      setFailInfo(e?.name ?? "");
      return false;
    }
  }

  /** The microphone was unplugged or turned off: stop this answer and let the user reconnect. */
  function micLost() {
    if (["ending", "failed", "interrupted", "ready", "micLost"].includes(phaseRef.current)) return;
    clearInterval(tickRef.current);
    clearInterval(vadRef.current.timer);
    clearInterval(serverLiveRef.current.timer);
    stopSpeaking();
    const r = recogRef.current;
    recogRef.current = null;
    if (r) { r.onresult = null; r.onend = null; r.onerror = null; try { r.abort(); } catch {} }
    try { if (recorderRef.current?.state === "recording") { recorderRef.current.ondataavailable = null; recorderRef.current.stop(); } } catch {}
    setMicWarning(false);
    setStatus(null);
    set("micLost");
  }

  async function reconnectMic() {
    set("starting");
    if (!(await openMic())) { set("micLost"); setStatus({ kind: "bad", text: "Still no microphone. Check it's plugged in and allowed, then try again." }); return; }
    const cur = qRef.current;
    if (cur) await ask({ ...cur, spoken: `Let's try that again. ${cur.text}` }, { kind: "info", text: "Microphone is back. Please answer this question again." });
  }

  async function begin() {
    set("starting");
    setStatus(null);
    if (!(await openMic())) {
      set("micError");
      return;
    }
    startedAtRef.current = Date.now();
    const first: Q = { ord: 0, mainIndex: 0, followupIndex: 0, text: props.questions[0], spoken: `Hello, and thanks for coming in. Let's begin. ${props.questions[0]}` };
    await ask(first);
  }

  // ───────────────────────────── interviewer turn ─────────────────────────────
  async function ask(next: Q, note?: { kind: "info" | "warn" | "bad"; text: string }) {
    qRef.current = next;
    setQ(next);
    committedRef.current = sessionFinalRef.current = interimRef.current = "";
    setFinalText(""); setInterim("");
    setElapsed(0);
    set("speaking");
    setStatus(note ?? null);
    const r = await speak(next.spoken);
    if (phaseRef.current !== "speaking") return; // ended while speaking
    if (r === "failed") setStatus({ kind: "warn", text: "Your browser couldn't play the question aloud. Read it above and answer when ready." });
    startListening();
  }

  // ───────────────────────────── candidate turn ─────────────────────────────
  function startListening() {
    const stream = streamRef.current;
    if (!stream) return;
    firstWordRef.current = null;
    warnedRef.current = false;
    silentSinceRef.current = null;
    setMicWarning(false);
    chunksRef.current = [];
    qEndRef.current = performance.now();

    // Recording (saved for playback and the verbatim transcript)
    const mime = pickRecorderMime();
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 64000 });
    rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
    rec.start(1000);
    recorderRef.current = rec;

    // Live transcript. Browsers stop recognition after silence, so we restart it:
    // a pause must never end the turn (spec I2). If the browser can't transcribe, the server does.
    srHeardRef.current = false;
    serverLiveRef.current.sent = 0;
    serverLiveRef.current.text = "";
    if (liveModeRef.current === "browser") startRecognition();
    else startServerLive();

    // Voice activity: first word time (time to start) and the "You" waveform.
    const analyser = analyserRef.current!;
    const buf = new Float32Array(analyser.fftSize);
    vadRef.current.ambient = [];
    vadRef.current.runStart = null;
    vadRef.current.threshold = 0.02;
    clearInterval(vadRef.current.timer);
    vadRef.current.timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 9));
      const now = performance.now();
      const v = vadRef.current;
      // A live mic always picks up a little noise. Exact silence for 4 s means it's muted or disconnected.
      if (rms === 0) {
        silentSinceRef.current ??= now;
        if (now - silentSinceRef.current > 4000) setMicWarning(true);
      } else if (silentSinceRef.current != null) {
        silentSinceRef.current = null;
        setMicWarning(false);
      }
      if (now - qEndRef.current < 400) { v.ambient.push(rms); return; }
      if (v.ambient.length && v.threshold === 0.02) {
        const avg = v.ambient.reduce((a, b) => a + b, 0) / v.ambient.length;
        v.threshold = Math.min(0.08, Math.max(0.018, avg * 2.5));
      }
      // Speaking for 6 s with no words from the browser's recognizer: it isn't working here.
      if (liveModeRef.current === "browser" && firstWordRef.current != null && !srHeardRef.current && now - firstWordRef.current > 6000) {
        switchToServerLive();
      }
      if (firstWordRef.current == null) {
        if (rms > v.threshold) {
          v.runStart ??= now;
          if (now - v.runStart >= 160) firstWordRef.current = v.runStart;
        } else v.runStart = null;
      }
    }, 50);

    clearInterval(tickRef.current);
    tickRef.current = window.setInterval(() => {
      const ms = performance.now() - qEndRef.current;
      setElapsed(ms);
      if (ms >= WARN_AT && !warnedRef.current) {
        warnedRef.current = true;
        setStatus({ kind: "warn", text: "30 seconds left for this answer. Start wrapping up." });
      }
      if (ms >= LIMIT && phaseRef.current === "listening") {
        setStatus({ kind: "info", text: "Time's up for this answer (3:00), so we moved on." });
        done({ auto: true });
      }
    }, 250);

    set("listening");
  }

  function startRecognition() {
    const SR = getSpeechRecognition();
    if (!SR) return;
    const r = new SR();
    r.lang = "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    sessionFinalRef.current = "";
    r.onresult = (e: any) => {
      let fin = "", inter = "";
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t; else inter += t;
      }
      sessionFinalRef.current = fin;
      interimRef.current = inter;
      if ((fin || inter).trim()) srHeardRef.current = true;
      if (firstWordRef.current == null && (fin || inter).trim()) firstWordRef.current = performance.now() - 500;
      setFinalText(join(committedRef.current, fin));
      setInterim(inter);
    };
    r.onerror = (e: any) => {
      // Blocked by a network filter, denied, or unavailable: switch to server transcription.
      if (["network", "not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(e.error)) {
        switchToServerLive();
      }
    };
    r.onend = () => {
      // Commit this session's words, then keep listening if the turn isn't over.
      committedRef.current = join(committedRef.current, sessionFinalRef.current || interimRef.current);
      sessionFinalRef.current = ""; interimRef.current = "";
      setFinalText(committedRef.current); setInterim("");
      if (recogRef.current === r && phaseRef.current === "listening") {
        setTimeout(() => { if (recogRef.current === r && phaseRef.current === "listening") startRecognition(); }, 150);
      }
    };
    recogRef.current = r;
    try { r.start(); } catch {}
  }

  function switchToServerLive() {
    if (liveModeRef.current === "server") return;
    liveModeRef.current = "server";
    setLiveMode("server");
    const r = recogRef.current;
    recogRef.current = null;
    if (r) { r.onresult = null; r.onend = null; r.onerror = null; try { r.abort(); } catch {} }
    if (phaseRef.current === "listening") startServerLive();
  }

  function startServerLive() {
    const s = serverLiveRef.current;
    clearInterval(s.timer);
    s.timer = window.setInterval(pumpServerLive, 4000);
  }

  /** Sends the newest few seconds of the answer to the server and appends the words. */
  async function pumpServerLive() {
    const s = serverLiveRef.current;
    if (s.busy || phaseRef.current !== "listening" || !chunksRef.current.length) return;
    s.busy = true;
    setLiveBusy(true);
    try {
      const blob = new Blob(chunksRef.current, { type: recorderRef.current?.mimeType || "audio/webm" });
      const pcm = await decodeTo16k(blob);
      const seg = pcm.subarray(s.sent);
      if (seg.length < TARGET_RATE) return; // wait for at least a second of new audio
      const end = pcm.length;
      let sum = 0;
      for (let i = 0; i < seg.length; i += 4) sum += seg[i] * seg[i];
      if (Math.sqrt(sum / (seg.length / 4)) < 0.006) { s.sent = end; return; } // silence: nothing to send
      const res = await fetch(`/api/interviews/${props.id}/live-transcribe`, {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: encodeWav(seg),
      }).catch(() => null);
      if (!res?.ok || phaseRef.current !== "listening") return;
      const { text } = await res.json();
      s.sent = end;
      if (text) {
        s.text = join(s.text, text);
        setFinalText(s.text);
      }
    } catch {
      // A clip that can't be decoded yet is retried on the next tick.
    } finally {
      s.busy = false;
      setLiveBusy(false);
    }
  }

  function join(a: string, b: string) {
    const x = a.trim(), y = b.trim();
    return x && y ? `${x} ${y}` : x || y;
  }

  /** Stops recognition and waits briefly for its last words. */
  function stopRecognition(): Promise<void> {
    const r = recogRef.current;
    if (!r) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        // Ignore anything this recognizer says from now on, so it can't leak into the next answer.
        r.onresult = null; r.onend = null; r.onerror = null;
        try { r.abort(); } catch {}
        recogRef.current = null; resolve();
      }, 900);
      const prev = r.onend;
      r.onend = (ev: any) => { prev?.(ev); clearTimeout(t); recogRef.current = null; resolve(); };
      try { r.stop(); } catch { clearTimeout(t); recogRef.current = null; resolve(); }
    });
  }

  function stopRecorder(): Promise<Blob> {
    const rec = recorderRef.current;
    return new Promise((resolve) => {
      if (!rec || rec.state === "inactive") return resolve(new Blob(chunksRef.current, { type: rec?.mimeType || "audio/webm" }));
      rec.onstop = () => resolve(new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" }));
      try { rec.stop(); } catch { resolve(new Blob(chunksRef.current)); }
    });
  }

  async function uploadAudio(ord: number, blob: Blob): Promise<boolean> {
    try {
      const wav = await toWav16k(blob);
      const u = await api<{ url: string }>(`/api/interviews/${props.id}/upload-url`, { method: "POST", json: { ord } });
      if (!u.ok) return false;
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(u.data.url, { method: "PUT", headers: { "Content-Type": "audio/wav", "x-upsert": "true" }, body: wav }).catch(() => null);
        if (res?.ok) return true;
        await sleep(800);
      }
      return false;
    } catch {
      return false;
    }
  }

  // ───────────────────────────── Done answering ─────────────────────────────
  async function done(opts: { auto?: boolean; endAfter?: boolean } = {}) {
    if (phaseRef.current !== "listening") return;
    const cur = qRef.current!;
    set("processing");
    const doneAt = performance.now();
    clearInterval(tickRef.current);
    clearInterval(vadRef.current.timer);
    setLevel(0);
    if (!opts.auto) setStatus(null);

    clearInterval(serverLiveRef.current.timer);
    const [, blob] = await Promise.all([stopRecognition(), stopRecorder()]);
    // In server mode the live text is only a preview; the full answer is transcribed on the server.
    const live = liveModeRef.current === "server" ? "" : join(committedRef.current, sessionFinalRef.current || interimRef.current);
    const first = firstWordRef.current;

    if (!live && first == null) {
      if (opts.endAfter) return finish("ended_early");
      return askToRepeat();
    }

    const timing = {
      timeToStartMs: first != null ? Math.max(0, first - qEndRef.current) : null,
      answerLengthMs: Math.max(0, doneAt - (first ?? qEndRef.current)),
    };

    // Upload the audio in the background while the interviewer prepares the next question.
    const upload = uploadAudio(cur.ord, blob);
    // If the browser heard nothing in words, the server needs the audio to check it.
    const audioUploaded = live ? false : await upload;

    const body = {
      ord: cur.ord, mainIndex: cur.mainIndex, followupIndex: cur.followupIndex, questionText: cur.text,
      liveTranscript: live, audioUploaded, autoEnded: !!opts.auto, endAfter: !!opts.endAfter || endRequestedRef.current,
      ...timing,
    };

    let res = await api(`/api/interviews/${props.id}/turns`, { method: "POST", json: body });
    if (!res.ok && res.status !== 422 && res.status !== 409 && res.status !== 400) {
      setStatus({ kind: "warn", text: "The AI interviewer didn't respond. Trying again…" });
      await sleep(1500);
      res = await api(`/api/interviews/${props.id}/turns`, { method: "POST", json: body });
    }

    if (res.status === 422) return askToRepeat();
    if (res.status === 409) return router.replace(`/interviews/${props.id}`);
    if (!res.ok) {
      // The answer may have been saved even though the follow-up failed; link its audio if so.
      if (res.data?.error === "ai_failed") trackAudio(cur.ord, upload, audioUploaded);
      return failInterview(res.data?.error === "ai_failed" ? "The AI interviewer stopped responding." : "We lost contact with the server.");
    }

    setAnswers((n) => n + 1);
    setStatus(null);
    trackAudio(cur.ord, upload, audioUploaded);

    const next = res.data.next as { action: "ask" | "end"; mainIndex?: number; followupIndex?: number; text?: string; spoken?: string };
    if (endRequestedRef.current || opts.endAfter) return finish("ended_early");
    if (next.action === "end") return finish("completed");
    await ask({ ord: cur.ord + 1, mainIndex: next.mainIndex!, followupIndex: next.followupIndex!, text: next.text!, spoken: next.spoken! });
  }

  function trackAudio(ord: number, upload: Promise<boolean>, alreadyLinked: boolean) {
    const p = upload.then(async (ok) => {
      if (ok && !alreadyLinked) await api(`/api/interviews/${props.id}/audio-done`, { method: "POST", json: { ord } });
    });
    pendingRef.current.push(p);
  }

  async function askToRepeat() {
    setStatus({ kind: "warn", text: "We didn't catch any words. Please answer again. (Check your microphone is working.)" });
    set("speaking");
    await speak("Sorry, I didn't catch that. Could you answer again?");
    if (phaseRef.current !== "speaking") return;
    committedRef.current = sessionFinalRef.current = interimRef.current = "";
    setFinalText(""); setInterim("");
    startListening();
  }

  // ───────────────────────────── ending ─────────────────────────────
  async function finish(reason: "completed" | "ended_early") {
    if (finishedRef.current) return;
    finishedRef.current = true;
    set("ending");
    setStatus({ kind: "info", text: reason === "completed" ? "That's the end of the interview. Saving your answers…" : "Ending the interview and saving your answers…" });
    stopSpeaking();
    clearInterval(tickRef.current);
    clearInterval(vadRef.current.timer);
    try { recogRef.current?.abort(); } catch {}
    const bye = reason === "completed" ? speak("That's all my questions. Thank you for your time.") : Promise.resolve();
    // Let the last audio upload finish (up to 15 s) so playback is complete in History.
    await Promise.all([bye, Promise.race([Promise.allSettled(pendingRef.current), sleep(15000)])]);
    await api(`/api/interviews/${props.id}/end`, { method: "POST", json: { reason } });
    teardown();
    router.replace(`/interviews/${props.id}?fresh=1`);
  }

  async function failInterview(why: string) {
    finishedRef.current = true;
    clearInterval(tickRef.current);
    await Promise.race([Promise.allSettled(pendingRef.current), sleep(8000)]);
    const r = await api(`/api/interviews/${props.id}/fail`, { method: "POST", json: { reason: why } });
    teardown();
    setFailInfo(`${why} Your interview was saved as failed with the ${r.data?.answers ?? answers} answer(s) captured. A failed interview doesn't count toward your daily limit.`);
    set("failed");
  }

  function requestEnd() {
    setConfirmEnd(false);
    const p = phaseRef.current;
    if (p === "listening") {
      endRequestedRef.current = true;
      done({ endAfter: true });
    } else if (p === "processing") {
      endRequestedRef.current = true;
      setStatus({ kind: "info", text: "Saving your last answer, then ending…" });
    } else {
      finish("ended_early");
    }
  }

  /**
   * Rough minutes left: questions still to come times the time per question so far
   * (about 3.5 min each until there's a real pace to go on).
   */
  function minutesLeft(cur: Q): number {
    const doneMains = cur.mainIndex + Math.min(cur.followupIndex, 2) / 3; // progress through the current question
    const elapsedMin = startedAtRef.current ? (Date.now() - startedAtRef.current) / 60000 : 0;
    const perQuestion = cur.mainIndex >= 1 && doneMains > 0 ? Math.min(6, Math.max(2, elapsedMin / doneMains)) : 3.5;
    return Math.max(1, Math.round((props.length - doneMains) * perQuestion));
  }

  // ───────────────────────────── render ─────────────────────────────
  doneRef.current = () => done();
  confirmOpenRef.current = confirmEnd;
  const mainsDone = q ? q.mainIndex : 0;
  const speakingNow = phase === "speaking";
  const listeningNow = phase === "listening";

  if (phase === "interrupted") {
    return (
      <div className="card" style={{ maxWidth: 620 }}>
        <h2>This interview was interrupted</h2>
        <p className="muted">The page was reloaded or closed partway through. Your {props.answeredBefore} saved answer(s) are kept and you can still get a report on them.</p>
        <div className="row">
          <button className="btn primary" onClick={() => finish("ended_early")}>End it and see my report</button>
          <Link className="btn" href="/setup">Start a new interview</Link>
        </div>
      </div>
    );
  }
  if (phase === "micLost") {
    return (
      <div className="notice bad" style={{ maxWidth: 620 }} role="alert">
        <h3>Your microphone stopped</h3>
        <p className="small">It may have been unplugged, switched off, or taken by another app. Your earlier answers are saved.</p>
        <ol className="small">
          <li>Check the microphone or headset is plugged in and switched on.</li>
          <li>Close other apps that might be using it (Zoom, Teams, Discord).</li>
          <li>Click <strong>Reconnect</strong>. You&apos;ll answer the current question again.</li>
        </ol>
        {status && <p className="small" style={{ marginTop: "0.5rem" }}>{status.text}</p>}
        <div className="row" style={{ marginTop: "0.6rem" }}>
          <button className="btn primary sm" onClick={reconnectMic}>Reconnect</button>
          <button className="btn sm" onClick={() => finish("ended_early")}>End interview and see report</button>
        </div>
      </div>
    );
  }
  if (phase === "micError") {
    const help = micHelp(checkSupport().browser);
    return (
      <div className="notice bad" style={{ maxWidth: 620 }} role="alert">
        <h3>{failInfo === "NotFoundError" ? "No microphone found" : "Microphone blocked"}</h3>
        <p className="small">The interview can&apos;t start without a working microphone.</p>
        <ol className="small">{help.map((h) => <li key={h}>{h}</li>)}</ol>
        <button className="btn sm" style={{ marginTop: "0.6rem" }} onClick={begin}>Try again</button>
      </div>
    );
  }
  if (phase === "failed") {
    return (
      <div className="card" style={{ maxWidth: 620 }}>
        <span className="pill bad">Interview failed</span>
        <h2 style={{ marginTop: "0.6rem" }}>Sorry, something went wrong</h2>
        <p>{failInfo}</p>
        <div className="row">
          <Link className="btn primary" href="/setup">Start a new interview</Link>
          <Link className="btn" href={`/interviews/${props.id}`}>See what was saved</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="iv-top">
        <div>
          <div className="eyebrow">Behavioral · Businesslike{props.targetRole ? ` · ${props.targetRole}` : ""}</div>
          <h1 className="iv-h1">
            {q ? `Question ${q.mainIndex + 1} of ${props.length}${q.followupIndex ? ` · follow-up ${q.followupIndex}` : ""}` : `${props.length} questions`}
          </h1>
          {q && (
            <span className="small muted" style={{ marginLeft: "0.5rem" }}>
              · about {minutesLeft(q)} min left
            </span>
          )}
        </div>
        <div className="progress-dots" role="img" aria-label={`Question ${mainsDone + 1} of ${props.length}`}>
          {Array.from({ length: props.length }, (_, i) => (
            <span key={i} className={i < mainsDone ? "done" : q && i === mainsDone ? "now" : ""} />
          ))}
        </div>
      </div>

      <div className="iv-grid">
        <div className="card speaker-panel">
          {/* Static image on purpose: no animated avatar (spec). */}
          <img src="/interviewer.svg" alt="Interviewer" className="avatar" />
          <div>
            <div className="who">
              <span className={`label ${speakingNow ? "on" : ""}`}>Interviewer</span>
              <div className={`wave anim ${speakingNow ? "on" : ""}`} aria-hidden>{Array.from({ length: BARS }, (_, i) => <i key={i} />)}</div>
              <span className={`label ${listeningNow ? "on" : ""}`}>You</span>
              <div className={`wave you ${listeningNow ? "on" : ""}`} aria-hidden>
                {Array.from({ length: BARS }, (_, i) => {
                  const shape = 0.45 + 0.55 * Math.abs(Math.sin((i + 1) * 1.7));
                  return <i key={i} style={{ height: listeningNow ? `${Math.max(4, Math.min(24, level * 26 * shape + 4))}px` : undefined }} />;
                })}
              </div>
            </div>
            <p className="tiny muted" style={{ marginTop: "0.6rem" }}>
              {speakingNow ? "Interviewer is speaking…" : listeningNow ? (level > 0.06 ? `You are speaking, ${fmt(elapsed)} so far` : `Listening to you, ${fmt(elapsed)} so far`) : phase === "processing" ? "Interviewer is thinking…" : ""}
            </p>
          </div>
        </div>

        <div className="stack" style={{ marginTop: 0 }}>
          {phase !== "ready" && phase !== "starting" && (
            <div className={`turn-banner ${listeningNow ? "you" : speakingNow ? "them" : "wait"}`} role="status" aria-live="polite">
              <span className="icon" aria-hidden>{listeningNow ? "●" : speakingNow ? "♪" : "…"}</span>
              <span>
                <span className="big">
                  {listeningNow ? "Your turn. Answer out loud." : speakingNow ? "Interviewer is speaking. Listen." : phase === "ending" ? "Wrapping up the interview…" : "One moment. Preparing the next question…"}
                </span>
                <br />
                <span className="sub">
                  {listeningNow ? <>Pausing is fine. Tap <strong>Done answering</strong><span className="kbd-hint"> or press <kbd>Space</kbd></span> when finished.</>
                    : speakingNow ? "The question is also shown below. You'll be recording as soon as it ends."
                    : phase === "ending" ? "Saving your answers. Your report comes next."
                    : "Saving your answer. The interviewer replies within a few seconds."}
                </span>
              </span>
              {listeningNow && <span className="right timer">{fmt(elapsed)}<span className="tiny muted" style={{ display: "block", fontWeight: 400 }}>of 3:00</span></span>}
            </div>
          )}
          <div className="card">
            <div className="eyebrow">{q?.followupIndex ? "Follow-up" : "Question"}</div>
            {phase === "ready" ? (
              <div>
                <p className="question-box">Ready when you are.</p>
                <ul className="muted small" style={{ paddingLeft: "1.1rem", margin: "0 0 1rem" }}>
                  <li>Turn your volume up. The interviewer speaks first.</li>
                  <li>Answer out loud. Pauses are fine. Nothing ends your turn except <strong>Done answering</strong><span className="kbd-hint"> (or <kbd>Space</kbd>)</span>.</li>
                  <li>{props.length} questions{props.targetRole ? `, tailored to ${props.targetRole}` : ""}, each with 1–2 follow-ups. Feedback comes at the end.</li>
                </ul>
                <button className="btn primary big" onClick={begin}>Begin interview</button>
              </div>
            ) : phase === "starting" ? (
              <div className="status-line"><span className="spinner" /> Getting the microphone ready…</div>
            ) : (
              <p className="question-box" aria-live="polite">{q?.text}</p>
            )}
          </div>

          {phase !== "ready" && phase !== "starting" && (
            <>
              <div className="card">
                <div className="card-head" style={{ marginBottom: "0.5rem" }}>
                  <span>
                    <strong>Your live transcript</strong>
                    {liveMode === "server" && <span className="tiny muted"> · updates every few seconds{liveBusy ? " (transcribing…)" : ""}</span>}
                  </span>
                  <button type="button" className="btn sm" onClick={() => setShowTranscript((v) => !v)} aria-pressed={!showTranscript}>
                    {showTranscript ? "Hide" : "Show"}
                  </button>
                </div>
                {showTranscript ? (
                  <div className="transcript-box" aria-live="off">
                    {finalText || interim ? (
                      <>{finalText}{interim && <span className="interim"> {interim}</span>}</>
                    ) : (
                      <span className="muted">{listeningNow ? "Start speaking. Your words will appear here." : "…"}</span>
                    )}
                  </div>
                ) : (
                  <p className="muted small" style={{ margin: 0 }}>Transcript hidden. Your answer is still being recorded.</p>
                )}
              </div>

              <div className="row iv-actions">
                <button className="btn primary big" onClick={() => done()} disabled={!listeningNow} title="Shortcut: Space">
                  Done answering <kbd className="kbd-hint" style={{ background: "transparent", color: "inherit", borderColor: "rgba(255,255,255,.5)" }}>Space</kbd>
                </button>
                <button className="btn big" onClick={() => setConfirmEnd(true)} disabled={phase === "ending"}>
                  End interview
                </button>
                {listeningNow && (
                  <span className={`timer ${elapsed >= WARN_AT ? "" : "muted"}`} style={{ color: elapsed >= WARN_AT ? "var(--warn)" : undefined, marginLeft: "auto" }}>
                    {fmt(elapsed)} / 3:00
                  </span>
                )}
              </div>
              <div className="status-line">
                {listeningNow && <><span className="dot rec" /> Recording · answers can run up to 3 minutes</>}
                {phase === "processing" && <><span className="dot busy" /> Saving your answer…</>}
                {phase === "speaking" && <><span className="dot busy" /> Listen to the question…</>}
                {phase === "ending" && <><span className="spinner" /> Wrapping up…</>}
              </div>
              {micWarning && listeningNow && (
                <div className="notice warn" role="alert">
                  <strong>We can&apos;t hear anything.</strong> Your microphone seems muted or disconnected. Check its mute switch or your system sound settings.
                </div>
              )}
              {status && <div className={`notice ${status.kind}`} role="status">{status.text}</div>}
            </>
          )}
        </div>
      </div>

      {confirmEnd && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="end-title">
          <div className="modal">
            <h2 id="end-title">End the interview now?</h2>
            <p className="muted">
              {phase === "listening" ? "What you've said so far in this answer will be saved. " : ""}
              You&apos;ll get a report on the answers you&apos;ve given.
            </p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setConfirmEnd(false)}>Keep going</button>
              <button className="btn dark" onClick={requestEnd}>End interview</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
