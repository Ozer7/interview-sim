// Feature checks for the interview (spec: unsupported browser is reported on Setup).
export type Support = {
  ok: boolean;
  reasons: string[];
  browser: string;
  mobile: boolean;
};

export function getSpeechRecognition(): any {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function checkSupport(): Support {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua) || /CriOS\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "this browser";
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const reasons: string[] = [];
  if (!window.isSecureContext) reasons.push("The page must be opened over HTTPS.");
  if (!navigator.mediaDevices?.getUserMedia) reasons.push("It can't use the microphone.");
  if (typeof window.MediaRecorder === "undefined") reasons.push("It can't record audio.");
  if (!getSpeechRecognition()) reasons.push("It has no live speech recognition.");
  if (!("speechSynthesis" in window)) reasons.push("It can't read questions aloud.");
  if (!(window.AudioContext || (window as any).webkitAudioContext)) reasons.push("It has no Web Audio support.");
  return { ok: reasons.length === 0, reasons, browser, mobile };
}

export function micHelp(browser: string): string[] {
  if (browser === "Safari")
    return [
      "In the menu bar choose Safari → Settings for This Website (or Settings → Websites → Microphone).",
      "Set Microphone to Allow for this site.",
      "Reload the page.",
      "On a Mac, also check System Settings → Privacy & Security → Microphone and turn Safari on.",
    ];
  return [
    `Click the icon to the left of the address bar (a lock or sliders icon).`,
    "Set Microphone to Allow.",
    "Reload the page.",
    "If it's still blocked: on Windows check Settings → Privacy & security → Microphone; on a Mac check System Settings → Privacy & Security → Microphone and turn your browser on.",
  ];
}
