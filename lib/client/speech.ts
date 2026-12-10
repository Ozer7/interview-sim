// Text-to-speech for the interviewer, using the browser's built-in voices so the
// interviewer starts talking immediately (spec I4).
//
// Voices that live on the computer ("local") are tried first. Online voices such as
// Chrome's "Google US English" stream from the internet and fail on networks or filters
// that block them, so they are only a fallback.

const PREFERRED = [
  /Microsoft (Aria|Jenny|Guy|Andrew|Ava|Emma|Brian).*Natural/i,
  /^Samantha$/i, /Ava \(Premium\)|Ava \(Enhanced\)/i, /^Ava/i, /Daniel/i,
  /Microsoft (Zira|David|Mark)/i,
  /Google US English/i,
];

let ranked: SpeechSynthesisVoice[] | null = null;
const broken = new Set<string>(); // voices that failed this session
let generation = 0; // bumped by stopSpeaking so a cancelled line is not retried

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const v = speechSynthesis.getVoices();
    if (v.length) return resolve(v);
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1200);
  });
}

async function rankedVoices(): Promise<SpeechSynthesisVoice[]> {
  if (ranked?.length) return ranked;
  const english = (await loadVoices()).filter((v) => /^en(-|_)/i.test(v.lang));
  const score = (v: SpeechSynthesisVoice) => {
    const pref = PREFERRED.findIndex((re) => re.test(v.name));
    return (v.localService ? 0 : 100) + (pref === -1 ? 50 : pref) + (/en-US/i.test(v.lang) ? 0 : 5);
  };
  ranked = [...english].sort((a, b) => score(a) - score(b));
  return ranked;
}

function speakOnce(text: string, voice: SpeechSynthesisVoice | null, onStart?: () => void): Promise<"ok" | "failed"> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = "en-US";
    u.rate = 1.0;
    u.pitch = 1.0;
    let settled = false;
    let started = false;
    const words = text.split(/\s+/).length;
    const finish = (r: "ok" | "failed") => {
      if (settled) return;
      settled = true;
      clearTimeout(noStart); clearTimeout(t); clearInterval(keepAlive);
      resolve(r);
    };
    // A voice that never starts within 4 s is treated as broken (common with blocked online voices).
    const noStart = setTimeout(() => { if (!started) { speechSynthesis.cancel(); finish("failed"); } }, 4000);
    const t = setTimeout(() => finish("ok"), 5000 + words * 550);
    // Chrome pauses long utterances after ~15 s; nudging it keeps it going.
    const keepAlive = setInterval(() => { if (speechSynthesis.speaking && !speechSynthesis.paused) { speechSynthesis.pause(); speechSynthesis.resume(); } }, 10000);
    u.onstart = () => { started = true; onStart?.(); };
    u.onend = () => finish(started ? "ok" : "failed");
    u.onerror = (e) => {
      const err = (e as SpeechSynthesisErrorEvent).error;
      finish(err === "interrupted" || err === "canceled" ? (started ? "ok" : "failed") : "failed");
    };
    speechSynthesis.speak(u);
  });
}

/** Speaks text, trying the next voice if one fails. Resolves "failed" only if none work. */
export async function speak(text: string, onStart?: () => void): Promise<"ok" | "failed"> {
  if (!("speechSynthesis" in window)) return "failed";
  speechSynthesis.cancel();
  const myGen = ++generation;
  const voices = (await rankedVoices()).filter((v) => !broken.has(v.voiceURI));
  const tries: (SpeechSynthesisVoice | null)[] = voices.length ? voices.slice(0, 3) : [null];
  for (const v of tries) {
    if (myGen !== generation) return "ok";
    const r = await speakOnce(text, v, onStart);
    if (r === "ok" || myGen !== generation) return "ok";
    if (v) broken.add(v.voiceURI);
    speechSynthesis.cancel();
  }
  return "failed";
}

export function stopSpeaking() {
  generation++;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

/** For the setup screen: can this browser speak at all? Plays a short test line. */
export async function testVoice(): Promise<{ ok: boolean; voice: string | null }> {
  const r = await speak("Hi, I'll be your interviewer today.");
  const v = (await rankedVoices()).find((x) => !broken.has(x.voiceURI));
  return { ok: r === "ok", voice: r === "ok" ? v?.name ?? null : null };
}
