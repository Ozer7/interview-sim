import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { AUDIO_BUCKET, db } from "@/lib/supabase/admin";
import { getInterviewFor } from "@/lib/interviews";

type Ctx = { params: Promise<{ turnId: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Streams one answer's audio to the owner, the team or the instructor only (P1, P2).
 * Supports Range requests, which Safari needs to play audio.
 */
export const GET = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const { turnId } = await ctx.params;
  if (!UUID.test(turnId)) throw new HttpError(404, "not_found", "Not found.");
  const { data: turn } = await db().from("turns").select("interview_id, audio_path").eq("id", turnId).maybeSingle();
  if (!turn?.audio_path) throw new HttpError(404, "not_found", "Not found.");
  await getInterviewFor(profile, turn.interview_id); // throws 404 unless allowed

  const { data, error } = await db().storage.from(AUDIO_BUCKET).download(turn.audio_path);
  if (error || !data) throw new HttpError(404, "not_found", "Audio not found.");
  const buf = Buffer.from(await data.arrayBuffer());
  const size = buf.length;
  const base = { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Cache-Control": "private, no-store" };

  const range = request.headers.get("range");
  const m = range?.match(/bytes=(\d*)-(\d*)/);
  if (m) {
    let start = m[1] ? Number(m[1]) : NaN;
    let end = m[2] ? Number(m[2]) : size - 1;
    if (Number.isNaN(start)) { start = Math.max(0, size - end); end = size - 1; }
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new NextResponse(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
    }
    return new NextResponse(buf.subarray(start, end + 1), {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new NextResponse(buf, { status: 200, headers: { ...base, "Content-Length": String(size) } });
});
