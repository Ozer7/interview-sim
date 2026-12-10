import "server-only";
import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse, type Part } from "@google/genai";
import { env } from "@/lib/env";
import { db } from "@/lib/supabase/admin";

export type Step = "question" | "followup" | "transcription" | "report";

let ai: GoogleGenAI | null = null;
const client = () => (ai ??= new GoogleGenAI({ apiKey: env.geminiKey() }));

// If the configured model is retired, fall back rather than break the interview.
// Google retires models often; the first one available to this key is used.
const FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.6-flash", "gemini-flash-latest"];
// Remembers which model worked, so later calls skip the ones that don't.
let workingModel: string | null = null;

export class AiError extends Error {}

type CallOpts = {
  step: Step;
  promptVersion: string;
  interviewId: string | null;
  system?: string;
  parts: Part[];
  /** What to store in the log instead of the raw parts (we never log audio bytes). */
  logInput: unknown;
  json?: unknown;          // JSON schema for structured output
  fast?: boolean;          // low thinking, for steps the user is waiting on
  timeoutMs?: number;
  temperature?: number;
};

function estimateCost(r: GenerateContentResponse | undefined) {
  const u = r?.usageMetadata;
  if (!u) return { input: null, output: null, cost: null };
  const audio = (u.promptTokensDetails ?? [])
    .filter((d) => String(d.modality).toUpperCase() === "AUDIO")
    .reduce((s, d) => s + (d.tokenCount ?? 0), 0);
  const input = u.promptTokenCount ?? 0;
  const output = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
  const p = env.price;
  const cost = ((input - audio) * p.input + audio * p.audio + output * p.output) / 1_000_000;
  return { input, output, cost };
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new AiError(`The AI service took longer than ${Math.round(ms / 1000)} seconds.`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(t!);
  }
}

/**
 * One AI call, logged to ai_calls (spec D1 "AI call log"): step, prompt version,
 * model, input, output, response time, estimated cost, and any error.
 */
export async function callGemini(o: CallOpts): Promise<string> {
  const started = Date.now();
  const configured = process.env.GEMINI_MODEL || null;
  const models = [...new Set([workingModel, configured, ...FALLBACK_MODELS].filter((m): m is string => !!m))];
  const attempts: string[] = [];
  let response: GenerateContentResponse | undefined;
  let usedModel = models[0];
  let lastErr: unknown;
  let useThinkingConfig = !!o.fast;

  for (let i = 0; i < models.length; i++) {
    usedModel = models[i];
    try {
      response = await withTimeout(
        client().models.generateContent({
          model: usedModel,
          contents: [{ role: "user", parts: o.parts }],
          config: {
            systemInstruction: o.system,
            temperature: o.temperature,
            ...(o.json ? { responseMimeType: "application/json", responseJsonSchema: o.json } : {}),
            ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        }),
        o.timeoutMs ?? 30_000,
      );
      lastErr = undefined;
      workingModel = usedModel;
      break;
    } catch (e) {
      lastErr = e;
      const msg = String((e as Error)?.message ?? e);
      attempts.push(`${usedModel}${useThinkingConfig ? " (low thinking)" : ""}: ${msg.slice(0, 300)}`);
      if (useThinkingConfig && /thinking/i.test(msg) && /400|invalid/i.test(msg)) {
        // Older model without thinking levels: same model again, no thinking config.
        useThinkingConfig = false;
        i--;
        continue;
      }
      if (/404|not found|is not supported|no longer available|NOT_FOUND/i.test(msg)) continue; // try next model
      break;
    }
  }

  const text = response?.text ?? "";
  const { input, output, cost } = estimateCost(response);
  const errMsg = lastErr
    ? attempts.join("\n").slice(0, 3000)
    : !text
      ? "Empty response from the AI service."
      : null;

  await db()
    .from("ai_calls")
    .insert({
      interview_id: o.interviewId,
      step: o.step,
      prompt_version: o.promptVersion,
      model: response?.modelVersion ?? usedModel,
      input: o.logInput,
      output: text || null,
      response_ms: Date.now() - started,
      input_tokens: input,
      output_tokens: output,
      cost_usd: cost,
      error: errMsg,
    })
    .then(({ error }) => error && console.error("ai_calls log failed", error));

  if (errMsg && !(o.step === "transcription" && !lastErr)) {
    throw new AiError(errMsg);
  }
  return text;
}

export function parseJson<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]) as T;
    throw new AiError("The AI service returned an answer we couldn't read.");
  }
}
