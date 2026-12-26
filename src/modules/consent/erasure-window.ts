import { and, eq, inArray, max } from "drizzle-orm";

import { creatorProfiles, dataErasureRequests } from "@/db/schema";
import type { DbExecutor } from "@/db/types";

import type { WINDOWED_ERASURE_SCOPES } from "./domain";

/**
 * "Stop all use at once" for data waiting to be deleted (Dec 2026, Aman). When a withdrawal leaves data in place —
 * the erasure window (`scheduled`) or a retention hold (`deferred`) — everything stored up to the request is out of use.
 * Readers of Professional Graph runs, Creator Status and social metrics call this and ignore rows stored at or before
 * the returned time. Data collected after a fresh consent (later rows) is unaffected.
 */
export async function outOfUseBefore(
  db: DbExecutor,
  input: { creatorId: string; scope: (typeof WINDOWED_ERASURE_SCOPES)[number] },
): Promise<Date | null> {
  const [row] = await db
    .select({ at: max(dataErasureRequests.requestedAt) })
    .from(dataErasureRequests)
    .innerJoin(creatorProfiles, eq(creatorProfiles.userId, dataErasureRequests.userId))
    .where(
      and(
        eq(creatorProfiles.id, input.creatorId),
        eq(dataErasureRequests.scope, input.scope),
        inArray(dataErasureRequests.status, ["scheduled", "deferred"]),
      ),
    );
  return row?.at ?? null;
}
