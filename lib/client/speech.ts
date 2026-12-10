// Text-to-speech for the interviewer, using the browser's built-in voices so the
// interviewer starts talking immediately (spec I4).
let chosen: SpeechSynthesisVoice | null = null;

const PREFERRED = [
  /Microsoft (Aria|Jenny|Guy|Andrew|Ava|Emma|Brian).*Natural/i,
  /Google US English/i,
  /^Samantha$/i, /Ava \(Premium\)|Ava \(Enhanced\)/i, /^Ava/i, /Daniel/i,
  /Microsoft (Zira|David)/i,
];

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const v = speechSynthesis.getVoices();
    if (v.length) return resolve(v);
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1200);
  });
}

async function voice(): Promise<SpeechSynthesisVoice | null> {
  if (chosen) return chosen;
  const voices = (await loadVoices()).filter((v) => /^en(-|_)/i.test(v.lang));
  for (const re of PREFERRED) {
    const hit = voices.find((v) => re.test(v.name));
    if (hit) return (chosen = hit);
  }
  return (chosen = voices.find((v) => /en-US/i.test(v.lang)) ?? voices[0] ?? null);
}

/** Speaks text; resolves when done (or after a safety timeout if the browser never says so). */
export async function speak(text: string, onStart?: () => void): Promise<"ok" | "failed"> {
  if (!("speechSynthesis" in window)) return "failed";
  speechSynthesis.cancel();
  const v = await voice();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = 1.0;
    u.pitch = 1.0;
    let settled = false;
    const finish = (r: "ok" | "failed") => { if (!settled) { settled = true; clearTimeout(t); clearInterval(keepAlive); resolve(r); } };
    const words = text.split(/\s+/).length;
    const t = setTimeout(() => finish("ok"), 4000 + words * 550);
    // Chrome pauses long utterances after ~15 s; nudging it keeps it going.
    const keepAlive = setInterval(() => { if (speechSynthesis.speaking && !speechSynthesis.paused) { speechSynthesis.pause(); speechSynthesis.resume(); } }, 10000);
    u.onstart = () => onStart?.();
    u.onend = () => finish("ok");
    u.onerror = (e) => finish((e as SpeechSynthesisErrorEvent).error === "interrupted" || (e as SpeechSynthesisErrorEvent).error === "canceled" ? "ok" : "failed");
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
