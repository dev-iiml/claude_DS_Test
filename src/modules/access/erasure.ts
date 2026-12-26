import { and, eq, inArray, lte, sql } from "drizzle-orm";

import { accessRequestMessages, accessRequests } from "@/db/schema";
import type { DbExecutor } from "@/db/types";
import { releasePoints } from "@/modules/rewards/ledger-service";

import { PENDING_REQUEST_STATUSES } from "./domain";

/**
 * Withdrawal of the `brand_opportunities` consent (Stage 14).
 *
 * Effect (processing stops): pending requests are cancelled and their points
 * returned. Erasure (scope `access_requests`): every request row, notes and
 * the desk's questions / the creator's replies included. The points ledger keeps its entries (approved holds stay spent);
 * they reference the erased request only by id. Must run inside a transaction.
 */
export async function cancelPendingAccessRequests(tx: DbExecutor, input: { userId: string; now: Date }) {
  const pending = await tx
    .select({ id: accessRequests.id, creatorId: accessRequests.creatorId })
    .from(accessRequests)
    .where(and(eq(accessRequests.userId, input.userId), inArray(accessRequests.status, PENDING_REQUEST_STATUSES)))
    .for("update");
  for (const r of pending) {
    await tx
      .update(accessRequests)
      .set({ status: "cancelled", closedAt: input.now })
      .where(and(eq(accessRequests.id, r.id), inArray(accessRequests.status, PENDING_REQUEST_STATUSES)));
    await releasePoints(tx, { creatorId: r.creatorId, requestId: r.id, now: input.now });
  }
  return pending.length;
}

export async function eraseAccessRequests(
  tx: DbExecutor,
  input: { userId: string; before?: Date },
): Promise<Record<string, number>> {
  // Belt and braces: never erase a pending request with its points still held.
  await cancelPendingAccessRequests(tx, { userId: input.userId, now: new Date() });
  await tx.execute(sql`set local creatorco.erasure = 'on'`);
  const scope = and(
    eq(accessRequests.userId, input.userId),
    input.before ? lte(accessRequests.createdAt, input.before) : undefined,
  );
  const messages = await tx
    .delete(accessRequestMessages)
    .where(
      inArray(accessRequestMessages.requestId, tx.select({ id: accessRequests.id }).from(accessRequests).where(scope)),
    )
    .returning({ id: accessRequestMessages.id });
  const rows = await tx.delete(accessRequests).where(scope).returning({ id: accessRequests.id });
  await tx.execute(sql`set local creatorco.erasure = 'off'`);
  return { access_requests: rows.length, access_request_messages: messages.length };
}
