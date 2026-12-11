/**
 * Re-run the feedback analyzer offline on saved interviews and compare the new reports with the old ones
 * (spec D2). Needs no database: it reads the file from Team view → Export interviews.
 *
 *   npx tsx --env-file=.env.local scripts/rerun-reports.mts <export.json> [--limit 5] [--id <interview id>] [--model gemini-3.5-flash-lite]
 *
 * To try a new prompt, edit reportPrompt (and bump REPORT_VERSION) in lib/prompts.ts, then run this.
 * It prints old vs new for each interview and writes everything to rerun-results-<time>.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { reportPrompt, REPORT_VERSION } from "../lib/prompts";
import { buildMeasures } from "../lib/measures";

type Turn = {
  main_index: number; followup_index: number; question_text: string;
  answer_transcript: string | null; live_transcript: string | null;
  answer_length_ms: number | null; time_to_start_ms: number | null;
};
type OldReport = { status: string; prompt_version?: string; summary?: string; answers?: any[]; fixes?: { answer_ord: number; title: string }[] } | null;
type Interview = { id: string; target_role: string | null; status: string; turns: Turn[]; report: OldReport };

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

const file = process.argv[2];
if (!file || file.startsWith("--")) {
  console.error("Usage: npx tsx --env-file=.env.local scripts/rerun-reports.mts <export.json> [--limit N] [--id ID] [--model NAME]");
  process.exit(1);
}
const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("GEMINI_API_KEY is not set. Run with --env-file=.env.local or export it first.");
  process.exit(1);
}
const model = arg("model") ?? process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const limit = Number(arg("limit") ?? 5);
const onlyId = arg("id");

const data = JSON.parse(readFileSync(file, "utf8")) as { interviews: Interview[] };
const pool = data.interviews
  .filter((iv) => (onlyId ? iv.id === onlyId : iv.turns.length > 0 && iv.report?.status === "ready"))
  .slice(-limit);
if (!pool.length) {
  console.error("No interviews with answers and a finished report found in that file.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: key });
const transcriptOf = (t: Turn) => (t.answer_transcript ?? t.live_transcript ?? "").trim();
const label = (t: Turn) => (t.followup_index === 0 ? `Question ${t.main_index + 1}` : `Question ${t.main_index + 1} · follow-up ${t.followup_index}`);
const flags = (answers: any[] | undefined) => (answers ?? []).filter((a) => a.measures?.rambling?.flagged).length;

const results: unknown[] = [];
console.log(`Re-running ${pool.length} interview(s) with ${REPORT_VERSION} on ${model}\n`);

for (const iv of pool) {
  const p = reportPrompt({
    role: iv.target_role,
    answers: iv.turns.map((t, i) => ({
      ord: i + 1,
      label: label(t),
      question: t.question_text,
      transcript: transcriptOf(t),
      answerSeconds: (t.answer_length_ms ?? 0) / 1000,
      timeToStartSeconds: t.time_to_start_ms == null ? null : t.time_to_start_ms / 1000,
    })),
  });
  const started = Date.now();
  let out: any;
  try {
    const r = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: p.user }] }],
      config: { systemInstruction: p.system, responseMimeType: "application/json", responseJsonSchema: p.schema, temperature: 0.4 },
    });
    out = JSON.parse(r.text ?? "{}");
  } catch (e) {
    console.log(`✗ ${iv.id}: ${(e as Error).message}\n`);
    results.push({ id: iv.id, error: (e as Error).message });
    continue;
  }
  const newAnswers = iv.turns.map((t, i) => {
    const a = out.answers?.find((x: any) => x.ord === i + 1) ?? out.answers?.[i];
    return {
      ord: i + 1,
      note: a?.note ?? "",
      quote: a?.quote ?? "",
      measures: buildMeasures({
        transcript: transcriptOf(t),
        answerLengthMs: t.answer_length_ms ?? 0,
        timeToStartMs: t.time_to_start_ms,
        likeCount: a?.like_filler_count ?? 0,
        rambling: !!a?.rambling,
        ramblingQuote: a?.rambling_quote ?? null,
        ramblingReason: a?.rambling_reason ?? null,
      }),
    };
  });
  const old = iv.report!;
  console.log(`● ${iv.id}  (${iv.turns.length} answers, ${((Date.now() - started) / 1000).toFixed(1)} s)`);
  console.log(`  Old (${old.prompt_version ?? "?"}): ${old.summary ?? ""}`);
  console.log(`  New (${REPORT_VERSION}): ${out.summary ?? ""}`);
  console.log(`  Rambling flags: old ${flags(old.answers)}, new ${flags(newAnswers)}`);
  console.log(`  Old fixes: ${(old.fixes ?? []).map((f) => `${f.title} (answer ${f.answer_ord})`).join(" | ")}`);
  console.log(`  New fixes: ${(out.fixes ?? []).slice(0, 3).map((f: any) => `${f.title} (answer ${f.answer_ord})`).join(" | ")}\n`);
  results.push({ id: iv.id, old, new: { prompt_version: REPORT_VERSION, model, summary: out.summary, answers: newAnswers, fixes: (out.fixes ?? []).slice(0, 3) } });
}

const outFile = `rerun-results-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
writeFileSync(outFile, JSON.stringify({ prompt_version: REPORT_VERSION, model, results }, null, 2));
console.log(`Saved ${outFile}`);
