import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { capStatus, closeStaleFor } from "@/lib/interviews";
import { callGemini, parseJson } from "@/lib/gemini";
import { PLAN_VERSION, planPrompt } from "@/lib/prompts";

export const maxDuration = 60;

/** Start an interview: check the daily cap (A3), save it, and plan the main questions. */
export const POST = handle(async (request: NextRequest) => {
  const profile = await requireApiProfile();
  const body = await request.json().catch(() => ({}));
  const length = Number(body.length);
  if (length !== 3 && length !== 5) throw new HttpError(400, "bad_length", "Length must be Short (3) or Standard (5).");
  const targetRole = typeof body.targetRole === "string" ? body.targetRole.trim().slice(0, 80) || null : null;

  await closeStaleFor(profile.id);
  const cap = await capStatus(profile);
  if (cap.blocked) {
    return NextResponse.json(
      { error: "daily_cap", message: "You've used today's 3 interviews.", resetsAt: cap.resetsAt },
      { status: 429 },
    );
  }

  const { data: iv, error } = await db()
    .from("interviews")
    .insert({ owner_id: profile.id, target_role: targetRole, length })
    .select("*")
    .single();
  if (error || !iv) throw new HttpError(500, "save_failed", "We couldn't start the interview. Please try again.");

  try {
    const p = planPrompt(targetRole, length);
    const raw = await callGemini({
      step: "question",
      promptVersion: PLAN_VERSION,
      interviewId: iv.id,
      system: p.system,
      parts: [{ text: p.user }],
      logInput: { system: p.system, user: p.user },
      json: p.schema,
      fast: true,
      temperature: 0.9,
      timeoutMs: 25_000,
    });
    const questions = (parseJson<{ questions: string[] }>(raw).questions ?? [])
      .map((q) => String(q).trim())
      .filter(Boolean)
      .slice(0, length);
    if (questions.length < length) throw new Error("Too few questions returned.");
    await db().from("interviews").update({ questions, last_activity_at: new Date().toISOString() }).eq("id", iv.id);
    return NextResponse.json({ id: iv.id, questions }, { status: 201 });
  } catch {
    // Spec: an AI failure is saved as a failed interview and doesn't count toward the cap.
    await db()
      .from("interviews")
      .update({ status: "failed", failure_reason: "Could not plan questions (AI service error).", ended_at: new Date().toISOString() })
      .eq("id", iv.id);
    throw new HttpError(502, "ai_failed", "The AI interviewer didn't respond.");
  }
});

/** The signed-in user's own History (H1): newest first, deleted ones excluded. */
export const GET = handle(async () => {
  const profile = await requireApiProfile();
  await closeStaleFor(profile.id);
  const { data } = await db()
    .from("interviews")
    .select("id, target_role, length, status, started_at, ended_at")
    .eq("owner_id", profile.id)
    .eq("deleted_by_user", false)
    .order("started_at", { ascending: false });
  return NextResponse.json({ interviews: data ?? [] });
});
