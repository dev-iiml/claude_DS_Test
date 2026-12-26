import { and, eq, inArray } from "drizzle-orm";

import type { Database } from "@/db/create-db";
import { accessOpportunities, accessSavedOpportunities, creatorProfiles } from "@/db/schema";

import { AccessError } from "./errors";

/**
 * Saved opportunities (D3, Dec 2026): a creator's private bookmark list. Saving needs no consent and shares nothing —
 * the list is never shown to the partnerships desk or a brand, and nothing about it is audited or measured. Only live or
 * closed opportunities can be saved (drafts are invisible to creators). Both calls are idempotent.
 */

async function creatorFor(db: Database, userId: string) {
  const [row] = await db
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.userId, userId));
  if (!row) throw new AccessError("profile_inactive");
  return row.id;
}

export async function saveOpportunity(db: Database, input: { userId: string; opportunityId: string; now?: Date }) {
  const creatorId = await creatorFor(db, input.userId);
  const [o] = await db
    .select({ id: accessOpportunities.id })
    .from(accessOpportunities)
    .where(
      and(eq(accessOpportunities.id, input.opportunityId), inArray(accessOpportunities.status, ["live", "closed"])),
    );
  if (!o) throw new AccessError("not_found");
  await db
    .insert(accessSavedOpportunities)
    .values({ userId: input.userId, creatorId, opportunityId: o.id, savedAt: input.now ?? new Date() })
    .onConflictDoNothing({ target: [accessSavedOpportunities.creatorId, accessSavedOpportunities.opportunityId] });
}

export async function unsaveOpportunity(db: Database, input: { userId: string; opportunityId: string }) {
  await db
    .delete(accessSavedOpportunities)
    .where(
      and(
        eq(accessSavedOpportunities.userId, input.userId),
        eq(accessSavedOpportunities.opportunityId, input.opportunityId),
      ),
    );
}
