import { NextResponse, after, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { audioPathFor, getInterviewFor, transcribeAudio } from "@/lib/interviews";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/**
 * Called once an answer's audio has finished uploading. Links it to the saved turn and,
 * after responding, makes the verbatim transcript used by the report.
 * Works after the interview ended too (the last upload can finish after End).
 */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getInterviewFor(profile, (await ctx.params).id);
  if (iv.owner_id !== profile.id) throw new HttpError(404, "not_found", "Interview not found.");
  const { ord } = await request.json().catch(() => ({}));
  if (!Number.isInteger(ord)) throw new HttpError(400, "bad_ord", "Invalid turn number.");
  const path = audioPathFor(iv, ord);
  const { data: turn } = await db()
    .from("turns")
    .update({ audio_path: path })
    .eq("interview_id", iv.id)
    .eq("ord", ord)
    .select("id, answer_transcript, live_transcript")
    .maybeSingle();
  if (!turn) throw new HttpError(404, "no_turn", "That answer wasn't saved.");

  if (turn.answer_transcript == null) {
    after(async () => {
      try {
        const text = await transcribeAudio(iv.id, path);
        await db()
          .from("turns")
          .update({ answer_transcript: text || turn.live_transcript || "" })
          .eq("id", turn.id)
          .is("answer_transcript", null);
      } catch (e) {
        console.error("background transcription failed", e);
      }
    });
  }
  return NextResponse.json({ ok: true });
});
