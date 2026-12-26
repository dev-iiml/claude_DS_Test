import { NextResponse, type NextRequest } from "next/server";

import { ImageUploadError, readCappedImage, sameOrigin, uploadProviders } from "@/app/_lib/image-uploads";
import { rateLimit } from "@/app/_lib/rate-limit";
import { getDb } from "@/db";
import { getServerEnv } from "@/lib/env";
import { describeError, logger } from "@/lib/logger";
import { requireCreator } from "@/modules/identity";
import { resolveProviderByKey } from "@/modules/integrations/router";
import { PHOTO_MAX_BYTES } from "@/modules/public-passport/domain";
import { PassportError } from "@/modules/public-passport/errors";
import { uploadPassportPhoto } from "@/modules/public-passport/photo-service";
import { editingState } from "@/modules/public-passport/draft-service";
import { ensurePassport } from "@/modules/public-passport/settings-service";

/**
 * The creator's own passport photo: POST uploads (a plain same-origin
 * multipart form — no client script), GET serves it to its owner for the
 * Sharing preview — the photo being edited (a pending draft's, if any), or the
 * live one with `?version=live`. Redirects carry codes only, mapped to fixed text.
 */

const NOT_FOUND = () => new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });

export async function GET(request: NextRequest) {
  const user = await requireCreator();
  const db = getDb();
  let photo;
  try {
    const p = await ensurePassport(db, user.userId);
    const content = await editingState(db, p);
    photo = request.nextUrl.searchParams.get("version") === "live" ? content.live.photo : content.editing.photo;
  } catch {
    return NOT_FOUND();
  }
  if (!photo || photo.scan !== "clean") return NOT_FOUND();
  const storage = await resolveProviderByKey(
    { db, production: getServerEnv().APP_ENV === "production" },
    "document_storage",
    photo.provider,
  );
  if (!storage) return NOT_FOUND();
  try {
    const object = await storage.get({ key: photo.key });
    return new NextResponse(Buffer.from(object.bytes), {
      headers: {
        "content-type": photo.mime,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return NOT_FOUND();
  }
}

export async function POST(request: NextRequest) {
  const user = await requireCreator();
  // The form lives on Sharing (not live yet) or on "What people see" (live page): errors go back to it.
  let formPath = "/passport/sharing";
  try {
    if ((await ensurePassport(getDb(), user.userId)).status === "published") formPath = "/passport/sharing/edit";
  } catch {
    // not eligible yet: the upload below reports it
  }
  const back = (q: string, path = formPath) => NextResponse.redirect(new URL(`${path}?${q}#photo`, request.url), 303);
  if (!sameOrigin(request.headers.get("origin"), request.nextUrl.host))
    return new NextResponse("Forbidden", { status: 403 });
  const limited = await rateLimit("passport.photo_upload", user.userId);
  if (!limited.ok) return back("error=rate_limited");
  try {
    const { bytes, type } = await readCappedImage(request, PHOTO_MAX_BYTES);
    const outcome = await uploadPassportPhoto(
      { ...(await uploadProviders()) },
      { userId: user.userId, bytes, declaredType: type },
    );
    if (outcome !== "saved") return back("notice=photo_draft", "/passport/sharing/edit");
  } catch (error) {
    if (error instanceof ImageUploadError) return back(`error=photo_${error.code}`);
    if (error instanceof PassportError) return back(`error=photo_${error.code}`);
    logger.error("passport_sharing.photo_failed", describeError(error));
    return back("error=photo_failed");
  }
  return back("notice=photo");
}
