import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { getOwnActiveInterview } from "@/lib/interviews";
import { callGemini } from "@/lib/gemini";
import { LIVE_TRANSCRIBE_INSTRUCTION, LIVE_TRANSCRIBE_VERSION } from "@/lib/prompts";

export const maxDuration = 30;
type Ctx = { params: Promise<{ id: string }> };
const MAX_BYTES = 1_500_000; // about 45 s of 16 kHz WAV

/**
 * Live-transcript fallback for browsers whose own speech recognition doesn't work
 * (blocked by a network filter, unsupported, or denied). The browser sends the last few
 * seconds of the answer as WAV and gets the words back, just for display while speaking.
 */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getOwnActiveInterview(profile, (await ctx.params).id);
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("audio/wav")) throw new HttpError(415, "bad_type", "Send audio/wav.");
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length < 1000 || bytes.length > MAX_BYTES) throw new HttpError(413, "bad_size", "Audio clip is the wrong size.");
  const text = await callGemini({
    step: "transcription",
    promptVersion: LIVE_TRANSCRIBE_VERSION,
    interviewId: iv.id,
    parts: [
      { text: LIVE_TRANSCRIBE_INSTRUCTION },
      { inlineData: { mimeType: "audio/wav", data: bytes.toString("base64") } },
    ],
    logInput: { instruction: LIVE_TRANSCRIBE_VERSION, live_clip_bytes: bytes.length },
    fast: true,
    temperature: 0,
    timeoutMs: 15_000,
  });
  return NextResponse.json({ text: text.trim() });
});
