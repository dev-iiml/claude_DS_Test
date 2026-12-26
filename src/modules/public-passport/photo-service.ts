import { randomBytes } from "node:crypto";

import { eq } from "drizzle-orm";

import type { Database } from "@/db/create-db";
import { publicPassports } from "@/db/schema";
import { recordAuditEvent } from "@/modules/audit";
import { sniffMimeType } from "@/modules/brand-work/rules";
import type { DocumentStorageProvider } from "@/providers/document-storage/types";
import type { FileScanProvider } from "@/providers/file-scan/types";

import { PHOTO_MAX_BYTES, PHOTO_MIME_TYPES } from "./domain";
import { changeContent } from "./draft-service";
import { PassportError } from "./errors";
import { ensurePassport } from "./settings-service";

/**
 * The creator-uploaded passport photo (Stage 19): PNG or JPEG by magic bytes,
 * up to 3 MB, scanned before it's stored under an opaque `pp/<hex>` key. A
 * replaced or withdrawn photo's object is deleted by a job. Follows the draft
 * rules: a new photo on a live page waits for "Publish changes"; removing one
 * applies at once.
 */
export async function uploadPassportPhoto(
  deps: { db: Database; storage: DocumentStorageProvider; scanner: FileScanProvider; storageKey: string },
  input: { userId: string; bytes: Uint8Array; declaredType: string },
) {
  if (!input.bytes.byteLength || input.bytes.byteLength > PHOTO_MAX_BYTES)
    throw new PassportError("file_rejected", "Photos can be up to 3 MB.");
  const sniffed = sniffMimeType(input.bytes);
  if (!sniffed || sniffed !== input.declaredType || !(PHOTO_MIME_TYPES as readonly string[]).includes(sniffed))
    throw new PassportError("file_rejected", "Upload a JPEG or PNG.");
  const { verdict } = await deps.scanner.scan({ bytes: input.bytes, contentType: sniffed });
  if (verdict !== "clean") throw new PassportError("file_rejected", "That file didn't pass our checks.");
  const passport = await ensurePassport(deps.db, input.userId);
  const key = `pp/${randomBytes(16).toString("hex")}`;
  await deps.storage.put({ key, bytes: input.bytes, contentType: sniffed });
  return deps.db.transaction(async (tx) => {
    const [row] = await tx.select().from(publicPassports).where(eq(publicPassports.id, passport.id)).for("update");
    // Live page: a new photo waits in the draft. Not live: saved straight away. The replaced object is purged.
    const { outcome } = await changeContent(tx, row!, (c) => ({
      ...c,
      photo: { key, mime: sniffed, provider: deps.storageKey, scan: "clean" },
    }));
    await recordAuditEvent(tx, {
      actorType: "user",
      actorId: input.userId,
      eventType: "public_passport.photo_uploaded",
      entityType: "public_passport",
      entityId: passport.id,
      metadata: { size_kb: Math.ceil(input.bytes.byteLength / 1024), outcome },
    });
    return outcome;
  });
}

/** Removing the photo shows less, so on a live page it applies at once (and in the draft). */
export async function removePassportPhoto(db: Database, userId: string) {
  const passport = await ensurePassport(db, userId);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(publicPassports).where(eq(publicPassports.id, passport.id)).for("update");
    const { outcome } = await changeContent(tx, row!, (c) => ({ ...c, photo: null }));
    await recordAuditEvent(tx, {
      actorType: "user",
      actorId: userId,
      eventType: "public_passport.photo_removed",
      entityType: "public_passport",
      entityId: passport.id,
      metadata: { outcome },
    });
    return outcome;
  });
}
