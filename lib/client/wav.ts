// Converts a MediaRecorder recording (webm/opus in Chrome, mp4/aac in Safari) to a
// 16 kHz mono 16-bit WAV. WAV plays in every browser and is accepted by the transcriber.
export const TARGET_RATE = 16000;

export async function toWav16k(blob: Blob): Promise<Blob> {
  return encodeWav(await decodeTo16k(blob), TARGET_RATE);
}

/** Decodes a recording to 16 kHz mono samples. */
export async function decodeTo16k(blob: Blob): Promise<Float32Array> {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  const ctx: AudioContext = new Ctx();
  try {
    const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      blob.arrayBuffer().then((ab) => {
        const p = ctx.decodeAudioData(ab, resolve, reject);
        if (p && typeof (p as Promise<AudioBuffer>).then === "function") (p as Promise<AudioBuffer>).then(resolve, reject);
      }, reject);
    });
    const frames = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE));
    const OfflineCtx = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
    const off: OfflineAudioContext = new OfflineCtx(1, frames, TARGET_RATE);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start(0);
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  } finally {
    ctx.close().catch(() => {});
  }
}

export function encodeWav(samples: Float32Array, rate = TARGET_RATE): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function pickRecorderMime(): string | undefined {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return options.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(m));
}
