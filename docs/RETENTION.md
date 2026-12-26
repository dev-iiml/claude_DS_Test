# Retention settings (Dec 2026)

Aman's decisions (27 Dec 2026). **Counsel to confirm every value below before production** — these are product
decisions, not legal advice.

Configured in **Integrations → Retention** (`/ops#retention`). A super admin proposes a change; a second admin approves
it (either direction: keeping longer widens what is held, shortening deletes for good). Stored in `ops.platform_limits`
(`set_retention` change requests, audited). Applied by the daily `retention_purge` job, and the erasure window at
withdrawal.

| Setting                                | Default | 0 means                                                            | What it controls                                                                                                                           |
| -------------------------------------- | ------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `retention_erasure_window_days`        | 30      | deleted at once                                                    | After a withdrawal of Social account connection or Professional analytics, metrics and signals are out of use at once, deleted after this. |
| `retention_disconnected_snapshot_days` | 0       | kept until Social account connection is withdrawn / account closed | Metrics of an account that is no longer connected, counted from its last sync. Never read while disconnected.                              |
| `retention_partner_event_days`         | 0       | kept indefinitely                                                  | Partner event feed (identifiers only); an event goes only once none of its webhook deliveries is pending.                                  |
| `retention_webhook_delivery_days`      | 0       | kept indefinitely                                                  | Finished webhook delivery records (status and attempts, never bodies).                                                                     |

## Erasure window ("stop all use at once")

- Withdrawal applies its effects immediately (accounts disconnected, signals stop being computed). The affected
  scopes (`social_account_data`, `professional_graph`) get a `scheduled` `data_erasure_requests` row with `erase_after`.
- From that moment everything stored up to the request is **out of use**: `outOfUseBefore`
  (`modules/consent/erasure-window.ts`) is applied by the Professional Graph (runs and snapshot input), Creator Status
  (back to Member) and the public Passport. The same applies to data a retention hold defers.
- Unsent CreatorCo recommendations that embed the signals are erased at withdrawal, never held back.
- `process_deferred_erasures` deletes the data when the window ends (only what was stored before the request; data
  collected after a fresh consent stays). If a retention hold applies at that point, the request becomes `deferred`.
- The creator sees "Waiting to be deleted — on <date>" on the consent page and the window length before withdrawing.

## Anonymised research statistics

When Professional analytics (or Social account connection) is withdrawn, the latest signals are folded into
`public.graph_research_stats` before they go out of use: counts by quarter (India time), engine + band version, signal
and a coarse 1-2-5 band (`research-bands.ts`, `rb-0.1.0`). No creator, user or run id, no exact value, no finer date.
Readers must apply small-cell suppression (`MIN_CELL` = 5).

## Counsel items

1. The 30-day erasure window, and whether anonymising at withdrawal is a compatible purpose (DPDP s.8(7); GDPR
   Art. 17 / Recital 26).
2. Keeping disconnected-account metrics until withdrawal ("as long as we can").
3. Keeping the partner event feed and webhook log indefinitely ("always").
4. Whether the band scheme is coarse enough to count as anonymised.
