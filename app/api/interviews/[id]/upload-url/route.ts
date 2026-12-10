import { NextResponse, type NextRequest } from "next/server";
import { handle, HttpError, requireApiProfile } from "@/lib/auth";
import { AUDIO_BUCKET, db } from "@/lib/supabase/admin";
import { audioPathFor, getOwnActiveInterview } from "@/lib/interviews";

type Ctx = { params: Promise<{ id: string }> };

/**
 * A one-time upload URL for one answer's audio, scoped to this interview and turn.
 * The browser uploads straight to private storage; it never sees a storage key.
 */
export const POST = handle(async (request: NextRequest, ctx: Ctx) => {
  const profile = await requireApiProfile();
  const iv = await getOwnActiveInterview(profile, (await ctx.params).id);
  const { ord } = await request.json().catch(() => ({}));
  if (!Number.isInteger(ord) || ord < 0 || ord > 40) throw new HttpError(400, "bad_ord", "Invalid turn number.");
  const path = audioPathFor(iv, ord);
  const { data, error } = await db().storage.from(AUDIO_BUCKET).createSignedUploadUrl(path, { upsert: true });
  if (error || !data) throw new HttpError(502, "storage_failed", "Couldn't prepare audio storage.");
  return NextResponse.json({ url: data.signedUrl });
});
