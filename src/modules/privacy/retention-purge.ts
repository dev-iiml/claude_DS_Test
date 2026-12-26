import type { Database } from "@/db/create-db";
import { recordAuditEvent } from "@/modules/audit";
import { retentionDays } from "@/modules/integrations/change-service";
import { purgePartnerEvents, purgeWebhookDeliveries } from "@/modules/partners/retention";
import { purgeDisconnectedSnapshots } from "@/modules/social-data/erasure";

const DAY = 86_400_000;

/**
 * Daily job `retention_purge` (Dec 2026): applies the `/ops` retention settings. A setting of 0 keeps the records
 * (its `zeroMeans`), so with the defaults this job deletes nothing. Counts only in the audit row. Idempotent.
 */
export async function applyRetention(deps: { db: Database; now?: Date }): Promise<Record<string, number>> {
  const now = deps.now ?? new Date();
  const [snapshotDays, eventDays, deliveryDays] = await Promise.all([
    retentionDays(deps.db, "retention_disconnected_snapshot_days"),
    retentionDays(deps.db, "retention_partner_event_days"),
    retentionDays(deps.db, "retention_webhook_delivery_days"),
  ]);
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  const counts = await deps.db.transaction(async (tx) => {
    const result = {
      disconnected_snapshots:
        snapshotDays > 0 ? await purgeDisconnectedSnapshots(tx, { syncedBefore: ago(snapshotDays) }) : 0,
      webhook_deliveries: deliveryDays > 0 ? await purgeWebhookDeliveries(tx, { before: ago(deliveryDays) }) : 0,
      partner_events: eventDays > 0 ? await purgePartnerEvents(tx, { before: ago(eventDays) }) : 0,
    };
    if (Object.values(result).some((n) => n > 0)) {
      await recordAuditEvent(tx, {
        actorType: "system",
        eventType: "privacy.retention_applied",
        entityType: "retention",
        entityId: null,
        metadata: result,
      });
    }
    return result;
  });
  return counts;
}
