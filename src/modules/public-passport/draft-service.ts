import { eq } from "drizzle-orm";

import { publicPassportDrafts, publicPassports } from "@/db/schema";
import type { DbExecutor } from "@/db/types";
import { enqueueJob } from "@/modules/jobs";

import { normaliseFieldTiers } from "./domain";
import {
  applyReductions,
  draftDifferences,
  orphanedPhotoKeys,
  sameContent,
  saveOutcome,
  type PageContent,
  type PhotoRef,
  type SaveOutcome,
} from "./drafts";

/**
 * Sharing drafts — storage. The passport row always holds what the LIVE page
 * shows; `public_passport_drafts` holds at most one pending draft, and only
 * while the passport is published (see `drafts.ts` for the policy). Callers
 * pass a passport row they have already locked `FOR UPDATE`.
 */

type PassportRow = typeof publicPassports.$inferSelect;
export type DraftRow = typeof publicPassportDrafts.$inferSelect;

const photoOf = (key: string | null, mime: string | null, provider: string | null, scan: string | null) =>
  key && mime && provider && scan ? ({ key, mime, provider, scan } as PhotoRef) : null;

export function liveContent(row: PassportRow): PageContent {
  return {
    tiers: normaliseFieldTiers(row.fieldTiers),
    bio: row.bio,
    includePrivateInTotals: row.includePrivateInTotals,
    photo: photoOf(row.photoKey, row.photoMime, row.photoProvider, row.photoScan),
  };
}

function draftContent(d: DraftRow, live: PageContent): PageContent {
  return {
    tiers: normaliseFieldTiers(d.fieldTiers),
    bio: d.bio,
    includePrivateInTotals: d.includePrivateInTotals,
    photo: d.photoChanged ? photoOf(d.photoKey, d.photoMime, d.photoProvider, d.photoScan) : live.photo,
  };
}

async function readDraft(db: DbExecutor, passportId: string, lock: boolean): Promise<DraftRow | null> {
  const q = db.select().from(publicPassportDrafts).where(eq(publicPassportDrafts.passportId, passportId));
  const [row] = lock ? await q.for("update") : await q;
  return row ?? null;
}

export interface EditingState {
  live: PageContent;
  /** The pending draft, or null when the creator's choices match the live page. */
  draft: PageContent | null;
  /** What the creator is editing: the draft if there is one, otherwise the live content. */
  editing: PageContent;
  draftUpdatedAt: Date | null;
  differences: ReturnType<typeof draftDifferences> | null;
}

export async function editingState(db: DbExecutor, row: PassportRow): Promise<EditingState> {
  const live = liveContent(row);
  const d = await readDraft(db, row.id, false);
  const draft = d ? draftContent(d, live) : null;
  return {
    live,
    draft,
    editing: draft ?? live,
    draftUpdatedAt: d?.updatedAt ?? null,
    differences: draft ? draftDifferences(live, draft) : null,
  };
}

const contentColumns = (c: PageContent) => ({
  fieldTiers: c.tiers,
  bio: c.bio,
  includePrivateInTotals: c.includePrivateInTotals,
  photoKey: c.photo?.key ?? null,
  photoMime: c.photo?.mime ?? null,
  photoProvider: c.photo?.provider ?? null,
  photoScan: c.photo?.scan ?? null,
});

async function writeLive(tx: DbExecutor, row: PassportRow, c: PageContent) {
  await tx
    .update(publicPassports)
    .set({ ...contentColumns(c), cacheVersion: row.cacheVersion + 1 })
    .where(eq(publicPassports.id, row.id));
}

async function writeDraft(tx: DbExecutor, row: PassportRow, live: PageContent, c: PageContent) {
  const photoChanged = (c.photo?.key ?? null) !== (live.photo?.key ?? null);
  const values = {
    fieldTiers: c.tiers,
    bio: c.bio,
    includePrivateInTotals: c.includePrivateInTotals,
    photoChanged,
    photoKey: photoChanged ? (c.photo?.key ?? null) : null,
    photoMime: photoChanged ? (c.photo?.mime ?? null) : null,
    photoProvider: photoChanged ? (c.photo?.provider ?? null) : null,
    photoScan: photoChanged ? (c.photo?.scan ?? null) : null,
    updatedAt: new Date(),
  };
  await tx
    .insert(publicPassportDrafts)
    .values({ passportId: row.id, ...values })
    .onConflictDoUpdate({ target: publicPassportDrafts.passportId, set: values });
}

async function purge(tx: DbExecutor, photos: PhotoRef[]) {
  for (const p of photos)
    await enqueueJob(tx, { type: "public_passport_purge", payload: { key: p.key, provider: p.provider } });
}

/**
 * Applies a change to what the page shows. Not live: saved straight to the
 * passport. Live: the "shows less" parts go to the live page at once, and the
 * full choices are kept in the draft unless they now match the live page.
 * Photo objects no longer referenced by either are queued for deletion.
 */
export async function changeContent(
  tx: DbExecutor,
  row: PassportRow,
  change: (current: PageContent) => PageContent,
): Promise<{ outcome: SaveOutcome; liveChanged: boolean }> {
  const live = liveContent(row);
  const d = await readDraft(tx, row.id, true);
  const before = d ? draftContent(d, live) : live;
  const proposed = change(before);
  const isLive = row.status === "published";

  if (!isLive) {
    const changed = !sameContent(live, proposed);
    if (changed) await writeLive(tx, row, proposed);
    if (d) await tx.delete(publicPassportDrafts).where(eq(publicPassportDrafts.passportId, row.id));
    await purge(tx, orphanedPhotoKeys([live.photo, before.photo], [proposed.photo]));
    return { outcome: saveOutcome(changed, false, false), liveChanged: changed };
  }

  const nextLive = applyReductions(live, proposed);
  const liveChanged = !sameContent(live, nextLive);
  if (liveChanged) await writeLive(tx, row, nextLive);
  const pending = !sameContent(nextLive, proposed);
  if (pending) await writeDraft(tx, row, nextLive, proposed);
  else if (d) await tx.delete(publicPassportDrafts).where(eq(publicPassportDrafts.passportId, row.id));
  await purge(tx, orphanedPhotoKeys([live.photo, before.photo], [nextLive.photo, proposed.photo]));
  return { outcome: saveOutcome(liveChanged, pending, true), liveChanged };
}

/** Copies the pending draft onto the passport and deletes it. Returns false when there was no draft. */
export async function applyDraft(tx: DbExecutor, row: PassportRow): Promise<boolean> {
  const d = await readDraft(tx, row.id, true);
  if (!d) return false;
  const live = liveContent(row);
  const draft = draftContent(d, live);
  await writeLive(tx, row, draft);
  await tx.delete(publicPassportDrafts).where(eq(publicPassportDrafts.passportId, row.id));
  await purge(tx, orphanedPhotoKeys([live.photo], [draft.photo]));
  return true;
}

/** Throws the pending draft away (and its photo, if only the draft used it). Returns false when there was none. */
export async function deleteDraft(tx: DbExecutor, row: PassportRow): Promise<boolean> {
  const d = await readDraft(tx, row.id, true);
  if (!d) return false;
  const live = liveContent(row);
  await tx.delete(publicPassportDrafts).where(eq(publicPassportDrafts.passportId, row.id));
  await purge(tx, orphanedPhotoKeys([draftContent(d, live).photo], [live.photo]));
  return true;
}
