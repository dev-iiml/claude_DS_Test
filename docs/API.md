# CreatorCo API v1

JSON API for future iOS and Android apps (and partner tooling). It exposes the same domain services as the web app;
routes are thin (authenticate → validate with the module's Zod schema → call the module service).

## Conventions

- Base path: `/api/v1`. Request bodies are `application/json` (max 16 KB).
- **Authentication: bearer tokens only.** `Authorization: Bearer <token>`. Cookies are ignored, so there is no CSRF
  surface. Tokens come from sign-up/sign-in with `client` = `ios` | `android` | `api`.
- Session channels are separated: a browser (`web`) session works only as a cookie; a native/API session works only
  as a bearer token.
- Success returns the resource (no wrapper). Errors return `{ "error": { "code", "message", "fields"? } }`.
- Every response is `Cache-Control: no-store`. Request/response bodies are never logged.

| Status | Meaning                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------- |
| 401    | `unauthenticated` — missing/expired/revoked token                                                                 |
| 403    | `forbidden` (wrong role) · `inactive`                                                                             |
| 409    | state conflict: `step_locked`, `profile_incomplete`, `membership_paused`, `consent_outdated`, `provider_changed`… |
| 415    | body is not JSON                                                                                                  |
| 422    | `validation_failed` (with `fields`) or a domain rule                                                              |
| 413    | `payload_too_large` — body over 16 KB (refused before it is read)                                                 |
| 429    | `locked` — too many sign-in attempts for this account · `rate_limited` — too many requests (see `Retry-After`)    |
| 503    | `service_unavailable` — a provider capability is paused (kill switch) or has no healthy route; retry later        |

`provider_changed` means ops switched the provider while a social or Account Aggregator flow was in progress: start
that flow again. Staff consoles (`/admin`, `/ops`) have no API; the only non-v1 route is the scheduler tick
`GET /api/internal/cron/tick` (`Authorization: Bearer $CRON_SECRET`, disabled when unset), which returns job counts.

Rate limits (Stage 16, `modules/rate-limit/rules.ts`): sign-up 30/hour and sign-in 60/10 min per network; eligibility
start 10/day, Access requests 20/day and `POST /events` 300/hour per account. A `429 rate_limited` carries
`Retry-After` (seconds).

`POST /auth/sign-up` accepts optional `attribution: { utm_source?, utm_medium?, utm_campaign? }` from the app's install
or deep link. Values are reduced to an allow-list (unknown → `other`; campaigns must be registered).

## Endpoints

| Method & path                                           | Purpose                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                           | Liveness + DB reachability                                                                                                                                                                                                                                                                                                                     |
| `POST /auth/sign-up`                                    | `{ email, password, confirmPassword, client }` → `201 { token, expiresAt, user }`                                                                                                                                                                                                                                                              |
| `POST /auth/sign-in`                                    | `{ email, password, client }` → `{ token, expiresAt, user }`                                                                                                                                                                                                                                                                                   |
| `POST /auth/sign-out`                                   | Revokes the current token → `204`                                                                                                                                                                                                                                                                                                              |
| `GET /me`                                               | `{ user, onboarding: { status, nextStep } }` — `nextStep` is `about`, `profile`, `business` or `consent`                                                                                                                                                                                                                                       |
| `PUT /onboarding/{about\|profile\|business\|interests}` | Saves a section → `204`. Draft profiles follow step order (`about` → `profile` → `business`, then `POST /onboarding/complete`); `interests` is optional and not a sign-up step — it can be saved at any time once the profile exists. Completed profiles edit the Passport                                                                     |
| `POST /onboarding/complete`                             | `{ consentDefinitionId, agree: true }` → `204`                                                                                                                                                                                                                                                                                                 |
| `GET /consents/{key}`                                   | Current versioned text for a purpose + whether the user holds it                                                                                                                                                                                                                                                                               |
| `GET /passport`                                         | Creator Passport read model (no GSTIN/PAN/full mobile; no credit figures)                                                                                                                                                                                                                                                                      |
| `GET /passport/activity?kind=&sort=&page=`              | The creator's own activity, 25 per page. `kind`: profile, identity, consent, accounts, signals; `sort`: newest (default) or oldest. Returns `{ items, page, hasMore }`                                                                                                                                                                         |
| `GET /passport/guide`                                   | The "Get started with Passport" guide: `{ promise, step, copy, link, exampleAvailable }`. `step.kind`: `connect` · `preview` · `add_work` (sharing paused) · `live` (with `slug` and `discover`: `off_for_everyone` · `listed` · `not_listed`). One next step, never a completion score; hiding the card is a device preference the app keeps. |
| `GET /passport/example`                                 | A clearly fictional example Passport: `{ example: true, public, unlocked }` view models, rendered with the default visibility.                                                                                                                                                                                                                 |
| `POST /social/connections`                              | `{ platform, connectionConsentId, analyticsConsentId?, additional? }` → `201 { authorizationUrl }`. `additional: true` adds another account on a platform that already has a connected one (max 3; `422 account_limit`)                                                                                                                        |
| `POST /social/connections/complete`                     | `{ state, code }` from the provider redirect → `201 { accountId, platform, handle, snapshotsStored, graphComputed }`                                                                                                                                                                                                                           |
| `DELETE /social/accounts/{id}`                          | Disconnect → `204`                                                                                                                                                                                                                                                                                                                             |
| `POST /social/accounts/{id}/primary`                    | Make a connected account the primary one on its platform → `204`                                                                                                                                                                                                                                                                               |
| `POST /social/refresh`                                  | Re-fetch connected accounts, recompute signals                                                                                                                                                                                                                                                                                                 |
| `GET /professional-graph`                               | `{ enabled, graph }` — signals only while the analytics consent is on                                                                                                                                                                                                                                                                          |
| `POST /professional-graph`                              | `{ consentDefinitionId }` → turn signals on (separate consent)                                                                                                                                                                                                                                                                                 |
| `DELETE /professional-graph`                            | Turn signals off (withdraws the consent) → `204`                                                                                                                                                                                                                                                                                               |

### Financial eligibility

| Method & path                         | Purpose                                                                                                                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /eligibility`                    | `{ open, past }`                                                                                                                                                                               |
| `POST /eligibility`                   | `{ consentDefinitionId, agree: true }` → `201` the check (idempotent while one is open)                                                                                                        |
| `GET /eligibility/{id}`               | `{ application, financialCapacity, recommendation: { prepared } }` — never recommendation figures                                                                                              |
| `PUT /eligibility/{id}/details`       | `{ purposes: [..≤3], purposeNote?, requestedAmount, declaredMonthlyIncome, declaredMonthlyEmi, incomeSources }` (`purposeNote` required with `"other"`, ≤140 chars). Reopens a confirmed check |
| `POST /eligibility/{id}/credit-check` | `{ pan, confirm: true }` — PAN used once, never returned                                                                                                                                       |
| `GET /eligibility/{id}/bank`          | Numbers searched (last four digits, opaque `key`), accounts + status, coverage, `attemptsLeft`, `maxNumbers`, aggregator `capabilities`, `mode`                                                |
| `POST /eligibility/{id}/bank`         | `{ mobile }` (10-digit Indian; the AA verifies it by OTP) or `{ retrySessionId }` → `201 { redirectUrl, sessionId }`. `409 number_limit` / `duplicate_number`                                  |
| `POST /eligibility/bank/complete`     | `{ params }` — the AA redirect's query parameters, passed through to the adapter                                                                                                               |
| `PUT /eligibility/{id}/bank/coverage` | `{ allShared: true }` or `{ allShared: false, missingReason: other_number_unavailable \| bank_not_on_aa \| chose_not_to_share }`                                                               |
| `POST /eligibility/{id}/bank/skip`    | Continue without bank data (not allowed once data has arrived)                                                                                                                                 |
| `POST /eligibility/{id}/confirm`      | Review → confirm: computes Financial Capacity, prepares the recommendation. `409` until every step is settled                                                                                  |
| `DELETE /eligibility/{id}`            | Discard the check; its inputs are erased → `204`                                                                                                                                               |

`GET /eligibility/{id}` → `lender` takes one of these shapes:

- `{ stage: "not_shared" | "preparing" | "with_lender" | "closed" }`. `closed` means the lender records of a sent
  check were erased after its lender relationship ended.
- `{ stage: "decided", outcome: approved|modified|declined, amount, tenorMonths, simulated, adjusted, decidedAt, offer }`.
  A decision appears only after a CreatorCo reviewer has confirmed or adjusted it.

`offer` (Stage 13) is `null` for a decline. Otherwise it is
`{ state: open|accepted|declined|expired, terms, expiresAt, termsHash, respondedAt, declineReason }`. `terms` holds
the lender's offer and Key Fact Statement fields, illustrative for the simulated lender.

| Method & path                          | Purpose                                                                                                                                                                                                                                         |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /eligibility/{id}/offer/accept`  | `{ termsHash, kfsAcknowledged: true, consentDefinitionId, agree: true }`, using the active `lender_handoff` definition. The consent is given in the same step as the acceptance. Returns the `lender` view. `409 conflict` if the terms changed |
| `POST /eligibility/{id}/offer/decline` | `{ reason?: no_longer_needed \| terms \| other_lender \| other }` → the `lender` view                                                                                                                                                           |

`steps.bank` is `not_started` · `pending` · `completed` · `declined` · `unavailable` (sharing tried, no data — never
"no income") · `skipped`; `bankCoverage` is `none` · `partial` · `complete`. With the mock AA, tests complete a journey
with `params: { reference, status: "approved", accounts: "<last4>-<n>,…" }` (see `e2e/api.spec.ts`).

### Creator Status, Access and Creator Points (Stage 14)

All need an active membership (`409 membership_paused` / `profile_incomplete` otherwise). Access is a **preview**:
brands are fictional samples and nothing is sent to them. Points are simulated membership points, never money.

| Endpoint                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /status`                                          | `{ tier: member\|onyx\|icon, rulesVersion, computedAt, basis: signals\|no_signals, criteria: [{ tier, key, state: met\|not_met\|missing, threshold, value }] }`. Membership standing only — never a credit input.                                                                                                                                                                                                                           |
| `GET /access?q=&kind=&category=&show=&sort=&page=`     | `{ preview, points: { balance, onHold }, opportunities, page, pages, total, categories, requests }` — 24 per page. `show`: all · available · mine · locked; `sort`: recommended (default) · closing · points_low · points_high · newest. Each opportunity has `availability`: `open` · `requested` · `approved` · `tier_locked` · `insufficient_points` · `full` · `not_open_yet` · `closed`, and the creator's latest `request`.           |
| `GET /access/{id}`                                     | `{ preview, opportunity, messages, consentRequired }` (drafts are 404). `opportunity` has `decisionDays` (the desk's "usually decided within N days", or `null` — show nothing), `saved`, and `request.status`: `requested` · `in_review` · `needs_info` · `approved` · `declined` · `cancelled` · `expired`. `messages`: the partnerships team's questions and the creator's replies on the latest request (`author`: `desk` · `creator`). |
| `POST /access/{id}/request`                            | `{ note?, consentDefinitionId?, agree? }`. If `brand_opportunities` isn't given yet, send its active definition id with `agree: true`; it's granted with the request or not at all. Holds the points. `403 tier_required`, `409 insufficient_points` · `full` · `closed` · `wrong_state` · `consent_required`.                                                                                                                              |
| `POST /access/requests/{id}/cancel`                    | Cancels a pending request (requested, in review or needs information); points returned → `{ cancelled, points }`.                                                                                                                                                                                                                                                                                                                           |
| `POST /access/requests/{id}/reply`                     | `{ reply }` (1–500 chars) — answers the partnerships team's question on a request that `needs_info`; it goes back to `in_review`, points stay held → `{ status, messages }`. No IDs, contact details or account numbers (`422 invalid`); `409 wrong_state` when no question is waiting.                                                                                                                                                     |
| `GET /access/saved`                                    | `{ preview, opportunities }` — the creator's private saved list (live or closed), soonest closing first.                                                                                                                                                                                                                                                                                                                                    |
| `PUT /access/{id}/saved` · `DELETE /access/{id}/saved` | Save / remove from Saved (idempotent) → `{ saved }`. Drafts are 404. Never shown to staff or brands.                                                                                                                                                                                                                                                                                                                                        |
| `GET /points`                                          | `{ balance, onHold, history: [{ type: earned\|held\|spent\|returned\|reversed, amount, label, occurredAt }], rulesVersion, earnGuide, tasks, terms }`.                                                                                                                                                                                                                                                                                      |

### Verified brand work (Stage 18)

The creator's own brand-collaboration records, checked by a CreatorCo reviewer against documents. Records are
creator-professional evidence: they never feed credit decisions or Creator Status. Messages are neutral; reason codes
and reviewer notes are never returned.

| Endpoint                                | Notes                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /brand-work`                       | `{ records, portfolio }` — own records (with documents' kind, scan status and size only) and the non-private brand portfolio (no amounts).                                                                                                                                                                                                                                    |
| `POST /brand-work`                      | Record fields (`endBrandName`, `billedPartyType`, `billedPartyName?`, `industryCode?`, `platforms`, `deliverables`, `visibility`, `description`, `deliverablesSummary?`, `workDate`, `invoiceDate?`, `invoiceAmountRupees?`) plus `consentDefinitionId` + `agree: true` if `brand_work_records` isn't given yet. Free text must not contain tax IDs, bank or contact details. |
| `GET · PATCH · DELETE /brand-work/{id}` | Read; edit (draft or needs a change); delete (drafts only).                                                                                                                                                                                                                                                                                                                   |
| `POST /brand-work/{id}/documents`       | `multipart/form-data`: `kind` (invoice · purchase_order · agreement · remittance_advice), `file` (PDF/JPEG/PNG, ≤ 10 MB, magic bytes checked). Up to 5 per record. The filename is never stored. Scanned before review.                                                                                                                                                       |
| `POST /brand-work/{id}/submit`          | Sends for verification. Waits in `submitted` until every document scans clean, then `in_review`.                                                                                                                                                                                                                                                                              |
| `GET /brand-work/{id}/confirmation`     | `{ methods }` — `agency_confirmation`, `remittance_advice`, and `aa_match` only while the `/ops` switch is on. All earn the same points.                                                                                                                                                                                                                                      |
| `POST /brand-work/{id}/confirmation`    | `{ method, consentDefinitionId?, agree? }`. `aa_match` needs the optional `brand_payment_match` consent and returns `match: seen\|not_seen\|unknown` (only "seen" and a month are kept). `409 feature_off`; rate limited.                                                                                                                                                     |

### Public Passport sharing (Stage 19)

The creator's public Passport (`/p/{slug}`) settings. Publishing needs the `public_passport` consent and unlocking
(codes, verified brands, discoverability) needs `passport_unlock` — send the active definition id with `agree: true`
the first time. Views are the same redacted view model the web page renders: locked sections carry a title and a fixed
number of placeholders only; amounts appear only as bands (`bandsVersion`).

| Endpoint                                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /passport/sharing`                   | Settings: `published`, `slug`, `url`, what the creator is editing (`bio`, `hasPhoto`, `fields` — field, label, allowed tiers, tier — and `includePrivateInTotals`), `changesPending`, `pendingChanges` (`fields`, `bio`, `photo`, `includePrivateInTotals`) and `live` (the same content as the public page shows now), `indexable`, `audience`, `discoverable`, `canPublish`, `consents`.                                                                                                                                                                |
| `PATCH /passport/sharing`                 | Any of `publish` (true/false), `slug`, `bio`, `fields` (`{ field: "public" \| "unlocked" \| "hidden" }`), `indexable`, `includePrivateInTotals`, `audience`, `discoverable`, `publicPassportConsent`, `passportUnlockConsent` (`{ consentDefinitionId, agree: true }`). Returns the settings plus `saved`: `saved` (not live), `live` (only showed less: applied at once), `draft` (kept for publishing), `live_and_draft`, `unchanged`, or `null`. On a live page, changes that show more wait in one draft; hiding, locking and removing apply at once. |
| `POST /passport/sharing/draft/publish`    | "Publish changes": the pending draft becomes what the live page shows. `409 wrong_state` when the page isn't live or nothing is pending.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `DELETE /passport/sharing/draft`          | Discard the pending draft → `{ discarded }`. The live page is unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /passport/sharing/preview?as=locked` | The creator's own page as a stranger (`locked`) or an unlocker (`unlocked`) sees it. `version=draft` (default) shows what the creator is editing; `version=live` the live page.                                                                                                                                                                                                                                                                                                                                                                           |
| `GET /passport/sharing/codes`             | Codes with status, uses, last used, expiry and a 4-character hint — never the code.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /passport/sharing/codes`            | `{ label, expiresInDays: 7 \| 30 \| 90, maxUses? }` → `{ id, code, expiresAt }`. The code is returned **once**. Rate limited.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `DELETE /passport/sharing/codes/{id}`     | Revoke (anyone using it is locked out at once).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `GET /passport/sharing/access-log`        | Unlocks: kind (`code` · `brand` · `lockout`), code label, India day + hour, typed (unverified) name/company, or the verified organisation's name.                                                                                                                                                                                                                                                                                                                                                                                                         |

### Brand organisations (Stage 19)

For `brand_member` accounts (sign-up is web-only: work-email code and organisation details). Unlocks need a verified
organisation and accepted brand terms; brand members only ever see bands the creator chose to share.

| Endpoint              | Notes                                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /brand/status`   | Organisation name, type, status and role; `termsAccepted`; today's unlocks and the daily quota; whether discovery is on.                                                           |
| `POST /brand/unlock`  | `{ slug }` → `{ alreadyUnlocked, view }` (the unlocked view model). Counts once per passport per India day against the quota; the creator sees it in their access log.             |
| `GET /brand/discover` | Only while the `/ops` discovery switch is on. Optional `category`, `platform`, `followerBand`, `industry`, `city` — matched against public values only. Returns public-tier views. |

### Analytics (Stage 15)

| Endpoint                            | Notes                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /events`                      | A native app's screen view: `{ event: "offer_viewed" \| "access_opportunity_viewed", props }` (`{ simulated: boolean }` / `{ kind }`). Recorded only with the `product_analytics` consent → `202 { recorded }`. Other events and extra properties → `422`.                   |
| `GET /consents`                     | Now also returns `serviceMeasurement`: the disclosure for essential, pseudonymous service measurement.                                                                                                                                                                       |
| `DELETE /consents/{key}` (erasures) | Since Dec 2026 each erasure is `completed`, `deferred` (a retention hold) or `scheduled` with `eraseAfter` (social metrics and Professional Graph signals: out of use at once, deleted when the erasure window ends). `GET /consents` lists `scheduledErasures` per purpose. |

Funnel events are otherwise recorded on the server; apps don't send them.

## Partner API

Partner lenders use a separate API, `/api/partner/v1`, with API keys only (no sessions or cookies). The endpoints,
webhooks, signatures and sandbox are described in [PARTNER_API.md](./PARTNER_API.md). Creator bearer tokens are never
accepted there, and partner keys are never accepted here.

Section bodies use the same shapes as the module schemas in `src/modules/creator-profile/schemas.ts`, e.g.
`PUT /onboarding/about` → `{ legalName, displayName, state, city, cityOther?, languages: ["en"], languagesOther? }` and
`PUT /onboarding/profile` → `{ primaryCreatorHandle, categories, primaryCategory, creatorSince: "YYYY-MM", platforms:
["instagram"], platformHandles: { "instagram": "handle" } }`.

Mobile OTP, identity prefill and GST lookup endpoints are not exposed yet (they remain web server actions).

## Social connection from a native app

1. `GET /consents/social_account_connection` (and `professional_analytics` if offering signals) and show the text.
2. `POST /social/connections` → open `authorizationUrl` in `ASWebAuthenticationSession` / Custom Tabs.
3. The provider redirects to the registered callback with `state` and `code`; call
   `POST /social/connections/complete`.

With the **mock** provider, the authorisation screen (`/connect/mock`) needs a browser session, so tests build the
code directly: `base64url(JSON.stringify({ platform, handle, nonce }))` (see `e2e/api.spec.ts`). The redirect URI is
fixed to `${APP_URL}/passport/connect/callback` until native universal links are registered.
