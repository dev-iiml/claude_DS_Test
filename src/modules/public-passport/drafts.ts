/**
 * Sharing drafts — pure policy (after Stage 19, decided with Aman, Dec 2026).
 *
 * While a passport is live, changes to what the page shows are kept in ONE
 * draft until the creator publishes them. CreatorCo keeps the live content and
 * at most one draft — no history of earlier versions.
 *
 * Exception: anything that shows LESS applies to the live page at once (hide or
 * lock a field, remove the bio or photo, stop counting private work). Only
 * changes that show more, or show something different, wait for "Publish
 * changes". The draft always holds the creator's full latest choices.
 *
 * What a draft covers: field tiers, bio, photo and "count private work in
 * totals". The link, who can unlock, codes, search-engine indexing and taking
 * the page offline are not drafted.
 */

import { PASSPORT_FIELDS, type FieldTier, type FieldTiers, type PassportField } from "./domain";

export interface PhotoRef {
  key: string;
  mime: string;
  provider: string;
  scan: "pending" | "clean" | "rejected";
}

/** What the page shows, as far as the creator's sharing choices go. */
export interface PageContent {
  tiers: FieldTiers;
  bio: string | null;
  includePrivateInTotals: boolean;
  photo: PhotoRef | null;
}

const EXPOSURE: Record<FieldTier, number> = { hidden: 0, unlocked: 1, public: 2 };

/** True when `next` shows a field to fewer people than `current`. */
export function showsLess(current: FieldTier, next: FieldTier): boolean {
  return EXPOSURE[next] < EXPOSURE[current];
}

/**
 * The live content with every "shows less" part of `proposed` applied — and
 * nothing else. Never adds exposure: each field ends at the lower of the two.
 */
export function applyReductions(live: PageContent, proposed: PageContent): PageContent {
  const tiers = { ...live.tiers };
  for (const f of PASSPORT_FIELDS) {
    if (showsLess(live.tiers[f], proposed.tiers[f])) tiers[f] = proposed.tiers[f];
  }
  return {
    tiers,
    bio: live.bio !== null && proposed.bio === null ? null : live.bio,
    includePrivateInTotals:
      live.includePrivateInTotals && !proposed.includePrivateInTotals ? false : live.includePrivateInTotals,
    photo: live.photo !== null && proposed.photo === null ? null : live.photo,
  };
}

export function samePhoto(a: PhotoRef | null, b: PhotoRef | null): boolean {
  return (a?.key ?? null) === (b?.key ?? null);
}

export function sameContent(a: PageContent, b: PageContent): boolean {
  return (
    PASSPORT_FIELDS.every((f) => a.tiers[f] === b.tiers[f]) &&
    a.bio === b.bio &&
    a.includePrivateInTotals === b.includePrivateInTotals &&
    samePhoto(a.photo, b.photo)
  );
}

/** Fields whose tier differs between two contents (for the "changes not live yet" summary). */
export function changedFields(live: PageContent, draft: PageContent): PassportField[] {
  return PASSPORT_FIELDS.filter((f) => live.tiers[f] !== draft.tiers[f]);
}

/** What changed between live and draft, as small booleans the UI and API can describe. */
export function draftDifferences(live: PageContent, draft: PageContent) {
  return {
    fields: changedFields(live, draft),
    bio: live.bio !== draft.bio,
    photo: !samePhoto(live.photo, draft.photo),
    includePrivateInTotals: live.includePrivateInTotals !== draft.includePrivateInTotals,
  };
}

/** Photo objects referenced before but not after — their storage objects must be deleted. */
export function orphanedPhotoKeys(
  before: readonly (PhotoRef | null | undefined)[],
  after: readonly (PhotoRef | null | undefined)[],
): PhotoRef[] {
  const kept = new Set(after.filter((p): p is PhotoRef => Boolean(p)).map((p) => p.key));
  const seen = new Set<string>();
  const out: PhotoRef[] = [];
  for (const p of before) {
    if (!p || kept.has(p.key) || seen.has(p.key)) continue;
    seen.add(p.key);
    out.push(p);
  }
  return out;
}

/** What a save did to the live page and the draft — drives the notice the creator sees. */
export type SaveOutcome =
  | "saved" // not live: saved straight to the page settings
  | "live" // live: everything applied at once (it only showed less)
  | "draft" // live: kept in the draft, live page unchanged
  | "live_and_draft" // live: the "shows less" parts applied at once, the rest kept in the draft
  | "unchanged"; // live: the choices already match the live page

export function saveOutcome(liveChanged: boolean, draftPending: boolean, isLive: boolean): SaveOutcome {
  if (!isLive) return "saved";
  if (liveChanged && draftPending) return "live_and_draft";
  if (liveChanged) return "live";
  return draftPending ? "draft" : "unchanged";
}
