import { and, eq, inArray, lte, notExists, sql } from "drizzle-orm";

import { partnerEvents, partnerWebhookDeliveries } from "@/db/schema";
import type { DbExecutor } from "@/db/types";

/**
 * Retention for the partner feed (Dec 2026, `retention_partner_event_days` / `retention_webhook_delivery_days`, both
 * "kept indefinitely" by default — Aman). Finished deliveries go first; an event goes only once none of its
 * deliveries is still pending. Identifiers only either way. Must run inside a transaction.
 */
export async function purgeWebhookDeliveries(tx: DbExecutor, input: { before: Date }): Promise<number> {
  const rows = await tx
    .delete(partnerWebhookDeliveries)
    .where(
      and(
        inArray(partnerWebhookDeliveries.status, ["delivered", "dead"]),
        lte(partnerWebhookDeliveries.createdAt, input.before),
      ),
    )
    .returning({ id: partnerWebhookDeliveries.id });
  return rows.length;
}

export async function purgePartnerEvents(tx: DbExecutor, input: { before: Date }): Promise<number> {
  await tx.execute(sql`set local creatorco.erasure = 'on'`);
  const rows = await tx
    .delete(partnerEvents)
    .where(
      and(
        lte(partnerEvents.createdAt, input.before),
        notExists(
          tx
            .select({ id: partnerWebhookDeliveries.id })
            .from(partnerWebhookDeliveries)
            .where(
              and(
                eq(partnerWebhookDeliveries.eventId, partnerEvents.id),
                eq(partnerWebhookDeliveries.status, "pending"),
              ),
            ),
        ),
      ),
    )
    .returning({ id: partnerEvents.id });
  await tx.execute(sql`set local creatorco.erasure = 'off'`);
  return rows.length;
}
