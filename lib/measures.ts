// The four measures from the spec, with their flag thresholds.
// Filler words are counted in code from the verbatim transcript; only "like" (which needs
// judgment to tell filler from verb) comes from the analyzer.

export const THRESHOLDS = {
  fillersPerMinute: 5,      // flagged when more than 5 per minute
  minAnswerSec: 30,         // flagged when under 30 s
  maxAnswerSec: 120,        // or over 2 min
  maxTimeToStartSec: 10,    // flagged when over 10 s
};

const FILLER_PATTERNS: [string, RegExp][] = [
  ["um", /\b(?:u+m+|u+h+m+|e+r+m+)\b/gi],
  ["uh", /\b(?:u+h+|e+r+)\b/gi],
  ["you know", /\byou know\b/gi],
  ["I mean", /\bi mean\b/gi],
  ["sort of", /\bsort of\b/gi],
  ["kind of", /\bkind of\b/gi],
  ["basically", /\bbasically\b/gi],
];

export function countFillers(transcript: string, likeCount: number) {
  const breakdown: Record<string, number> = {};
  let total = 0;
  for (const [label, re] of FILLER_PATTERNS) {
    const n = (transcript.match(re) ?? []).length;
    if (n) breakdown[label] = n;
    total += n;
  }
  if (likeCount > 0) {
    breakdown["like"] = likeCount;
    total += likeCount;
  }
  return { total, breakdown };
}

export type AnswerMeasures = {
  fillers: { total: number; perMinute: number; breakdown: Record<string, number>; flagged: boolean };
  answerLength: { seconds: number; flagged: boolean; reason: string | null };
  rambling: { flagged: boolean; quote: string | null; reason: string | null };
  timeToStart: { seconds: number | null; flagged: boolean };
};

export function buildMeasures(input: {
  transcript: string;
  answerLengthMs: number;
  timeToStartMs: number | null;
  likeCount: number;
  rambling: boolean;
  ramblingQuote: string | null;
  ramblingReason: string | null;
}): AnswerMeasures {
  const seconds = Math.max(0, input.answerLengthMs / 1000);
  const f = countFillers(input.transcript, Math.max(0, input.likeCount || 0));
  const minutes = Math.max(seconds / 60, 0.25); // avoid wild rates on very short answers
  const perMinute = Math.round((f.total / minutes) * 10) / 10;
  const tts = input.timeToStartMs == null ? null : Math.round(input.timeToStartMs / 100) / 10;
  return {
    fillers: { ...f, perMinute, flagged: perMinute > THRESHOLDS.fillersPerMinute },
    answerLength: {
      seconds: Math.round(seconds),
      flagged: seconds < THRESHOLDS.minAnswerSec || seconds > THRESHOLDS.maxAnswerSec,
      reason:
        seconds < THRESHOLDS.minAnswerSec ? "Under 30 seconds" : seconds > THRESHOLDS.maxAnswerSec ? "Over 2 minutes" : null,
    },
    rambling: {
      flagged: !!input.rambling,
      quote: input.rambling ? input.ramblingQuote : null,
      reason: input.rambling ? input.ramblingReason : null,
    },
    timeToStart: { seconds: tts, flagged: tts != null && tts > THRESHOLDS.maxTimeToStartSec },
  };
}

export function formatDuration(totalSec: number) {
  const s = Math.round(totalSec);
  const m = Math.floor(s / 60);
  return m ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

/**
 * Split a transcript into plain text and filler-word pieces so the report can highlight them.
 * Uses the same patterns as countFillers. "like" is left alone: telling filler from verb needs judgment.
 */
export function splitFillers(transcript: string): { text: string; filler: boolean }[] {
  const all = new RegExp(FILLER_PATTERNS.map(([, re]) => re.source).join("|"), "gi");
  const out: { text: string; filler: boolean }[] = [];
  let last = 0;
  for (const m of transcript.matchAll(all)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: transcript.slice(last, at), filler: false });
    out.push({ text: m[0], filler: true });
    last = at + m[0].length;
  }
  if (last < transcript.length) out.push({ text: transcript.slice(last), filler: false });
  return out;
}
