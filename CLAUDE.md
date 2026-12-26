# CreatorCo — repository notes for Claude

The authoritative product, architecture and regulatory context is the **CreatorCo Project Knowledge File**. It is kept
in the claude.ai Project "DS_Test" as `CLAUDE.md`. Place a copy at `docs/PROJECT_KNOWLEDGE.md` so the import below
loads it. Read it before any product, architecture, data, underwriting, regulatory or UX decision.

@docs/PROJECT_KNOWLEDGE.md
@AGENTS.md

## Build status

Stages 00–19 are complete: foundations, design system (mobile-first, iOS/macOS patterns, dark default), core schema,
self-managed auth and roles, Cohort A0 onboarding, Creator Passport, social connection (mock provider), the
Professional Graph feature engine, the consent centre (receipts, withdrawal, hold-aware erasure, paused membership),
financial eligibility (separate `fin` schema, Financial Capacity features), Underwriting Engine v0 (Traditional vs
Creator-Enhanced, reproducible runs), the integration control plane (`/ops`: config-driven provider routing,
circuit breaker/failover, kill switch, maker-checker approvals, Postgres job queue), the fraud/authenticity layer
(`fraud-0.1.0`, explicit flags, high → refer), several accounts per platform (11b), multi-account / multi-number
Account Aggregator sharing with an explicit Review → confirm step and bank-verified-income-only underwriting (09b:
`fin-0.2.0`, `uw-0.3.0`, `cfa-0.1.0`), credit proposals to a simulated partner lender with staff confirm/override,
a "Share with a partner lender" consent, the Models & rules page and a maker-checker simulated lender policy (12),
the partner API with hashed maker-checker API keys, thin HMAC-signed webhooks, a vendor-neutral `partner_api` lender
adapter and confirm-or-query review of partner decisions (12b), the creator's offer screen with partner-provided terms
and KFS, accept/decline with a purpose-specific handoff consent and per-check retention holds (13), Creator Status
(`cs-0.1.0`), the Access preview with sample brands, Creator Points and the `/partnerships` desk (14), first-party
pseudonymous analytics with the §26 funnel, an optional Product analytics consent, 24-month retention and the
`/insights` dashboards for risk admins and a read-only `analyst` role (15), the QA/security pass — route-guard
inventory, Postgres rate limits, strict nonce CSP, log redaction, a least-privilege `creatorco_app` DB role, security
record purges, the data inventory and first-party sign-up attribution (16), deployment to Google Cloud Run + Supabase
in Mumbai with staging and production, CI/CD and infra scripts (17), the QA follow-ups (points `pts-0.2.0`: profile,
anniversary, Access participation and four-eyes staff tasks; Access browse/filter; activity page), Verified brand work —
records + documents, scanning, the `/brand-work` reviewer desk, brand directory, optional payment confirmation and
brand portfolio features `pg-0.3.0` (18), the Verified Creator Passport — a public `/p/<slug>` page with per-field
public / unlocked / hidden tiers, access codes, verified brand organisations (`brand_member` role, `/brands`, four-eyes
desk), passport bands `ppb-0.1.0` (19), plus API v1 for future native apps.

iPhone-first, step 1 (after Stage 19): four tabs — Home, Passport, Access, Account (Aman kept "Access"; the visible
rename to Opportunities was reverted). Home is an action queue (`dashboard/_lib/queue.ts`: needs your attention → in
progress → next step). Passport and Access use route section links (`_components/section-nav.tsx`), My requests is its
own list (`/access/requests`), and brand work is details → evidence → review and send
(`/passport/brand-work/[id]/review`).

Passport sharing drafts (Dec 2026, `public-passport/drafts.ts` + `draft-service.ts`): first time Visibility → Preview →
Publish; once live, changes to what the page shows wait in ONE draft (`public_passport_drafts`) for "Publish changes",
except anything that shows less, which applies at once. Live + one draft, no history (Aman).

Aman's decisions of 27 Dec 2026: Next.js 16.5.3 (security release); Creator Profile consent **v2** (lists sign-up
details and professional interests; existing members see "Review the updated … consent" on Home); a staff note is
required to check a brand organisation whose register name differs; a wrongly held brand moves only after the claimant
confirms an email at the brand's domain by code and two admins agree (`brand-orgs/transfer-service.ts`); Access **D3** —
private Saved list, request states `in_review` / `needs_info` (desk question, creator reply; points stay held) and an
optional desk-set "Usually decided within N days" (`access/review-service.ts`, `saved-service.ts`); **retention
settings** in `/ops` (super admin proposes, second admin approves) with a 30-day **erasure window**: withdrawn social
metrics and Professional Graph signals are out of use at once (`consent/erasure-window.ts`), folded into anonymised
`graph_research_stats`, and deleted when the window ends (docs/RETENTION.md). Platform terms research:
`claude/social-data-vendors-and-platform-terms.md` in the Project — Meta's Platform Terms bar using Platform Data for
credit eligibility; open with counsel before any live social adapter feeds underwriting.

Passport guide (Dec 2026, Aman + Codex review): Overview leads with what Passport gives a creator and a dismissible
"Get started with Passport" card with ONE next step from real state (`modules/passport/guide.ts`: connect → preview →
live link with the honest Brand Discover state; never a completion score; hiding is a device cookie). "See an example"
opens a clearly fictional Passport (`public-passport/example.ts`, rendered through `view.ts`). Profile, business and
interests sit under "Your details"; Insights leads with four highlights (the rest on demand, with source and
confidence); Creator Status shows the next step and folds the other tier's criteria; Sharing explains link vs unlock vs
Discover; brand work folds optional fields ("More details") and explains who sees uploaded files. Field labels stay
aligned with the published consent wording ("bands", "unlocked", "access code").

Shorter sign-up (Dec 2026, Aman): You and your work → Business and consent (Cohort A0 check before membership; the
Creator Profile consent completes it) → Choose a goal (shapes Home's next step on that visit; nothing stored).
Professional interests are no longer a sign-up step (`ONBOARDING_STEPS` = about, profile, business, consent); Access
asks for them the first time.

## Implementation conventions (established in Stages 00–04)

- Domain logic lives in `src/modules/<domain>`. Routes in `src/app` are thin: authorise (`requireCreator` /
  `requireAdmin`), validate (Zod schema from the module), call the module service, then redirect.
- Services take a `db`/`tx` argument (`DbExecutor`), so tests can run them against a real database.
- Never trust a role from the client. Read it from `users.role` via `modules/identity/dal.ts`.
- Schema changes go in `src/db/schema/*` → `npm run db:generate` → review the SQL.
  - Triggers, grants and reference data go in a `drizzle-kit generate --custom` migration.
  - Never edit an applied migration.
- Evolving vocabularies use reference tables. Stable state sets use `text` + `CHECK`.
- Consent text changes mean a **new version** in `src/modules/consent/definitions.ts`. Published versions are immutable
  in the DB.
- Audit events go through `recordAuditEvent`. Metadata holds small scalars only, and sensitive keys are rejected.
- GSTIN is a restricted field (it embeds PAN). Never log it, audit it, echo it in form state or show it in admin views.
- Providers: depend on interfaces in `src/providers/*/types.ts` and obtain instances with `await getProviders()` from
  `@/modules/integrations/registry` (or `resolveProvider(deps, kind)` when you hold a `db`). Do not use vendor names
  in DB columns. A vendor adapter is added to `src/providers/catalog.ts` with its secret names and a **strict**
  settings schema; adapters throw `ProviderError("rejected" | "unavailable" | "timeout")` so the circuit breaker can
  tell a refused request from an outage. Which adapter serves traffic is configuration in `/ops`, never code.
- The `ops` schema holds control-plane config, runtime state, approvals and jobs — no creator or financial data and
  no secrets (env var names only, `INTEGRATION_*`). Config changes go through `proposeChange` (maker-checker).
- Background work is a job type in `modules/jobs` (idempotent handler returning counts; payloads hold ids only).
- The app is **pinned to design-system release v2.0.0** (`design-system.lock.json`, docs/DESIGN_SYSTEM.md). Files the
  release owns (`src/design`, `src/components/ui`, `src/components/creatorco`, `globals.css`, `tokens.css`, …) are not
  edited directly and no files are added there; `npm run ds:check` (pre-dev, pre-build, `npm run check`) enforces it.
  Never import from `design-system/`. Upgrades/rollbacks happen only when Aman authorizes them: review the release,
  `ds.mjs adopt|rollback`, `npm run ds:pin`, full checks incl. the dark/light × mobile/desktop screen spec. Never
  adopt "latest", candidates, drafts or experiments; selected modules go through a compatible release first.
- Pure modules (engine, presentation, rules, schemas, tokens) must not import Node/DOM/Next APIs, so native apps can
  reuse them. Hashing etc. lives in separate files.
- Every new user-facing capability gets a JSON route under `src/app/api/v1` (bearer sessions only) alongside the web UI.
- Choice controls stretch the native input over the row; in E2E use role-based `check()`, not text clicks.
- Withdrawal effects live in `modules/privacy/purposes.ts`; domain modules own their own erasure functions. New data
  tied to a consent purpose must be added to that purpose's erasure scope.
- Credit-related retention is expressed as a `RetentionHoldChecker`: holds defer erasure only; processing
  always stops at once.
- Erasure window (Dec 2026): `WINDOWED_ERASURE_SCOPES` (social metrics, Professional Graph) wait
  `retention_erasure_window_days` as a `scheduled` erasure. Anything that reads graph runs, Creator Status or social
  snapshots must ignore rows stored at or before `outOfUseBefore(…)` (it covers held data too). Retention values are
  `/ops` settings (`set_retention`, super admin + second admin), read with `retentionDays`; never hard-code one.
- The `fin` schema is the regulated financial domain: only `modules/financial-eligibility`, `modules/underwriting`
  and `modules/lending` read or write it (partner API routes reach it only through `modules/lending`). It holds
  derived summaries, a keyed PAN fingerprint, and — user decision, Stage 09b — AA line items and vendor analytics
  **inside guardrails** (`fi_*` tables: sealed with `fi-data-protection.ts`, bound to the AA data-life, erased with
  the check; live data only when `FI_LIVE_LINE_ITEM_RETENTION=true`). Never a full PAN, full mobile number or bureau
  report. Never join it into professional tables.
- Eligibility computes nothing until the creator confirms on Review; any change afterwards calls
  `reopenIfConfirmed`. Income for affordability is bank-verified creator income only (never declared income), and
  "no accounts found" is never treated as zero income.
- Underwriting weights/policy live in `modules/underwriting/model.ts`; any change bumps `UNDERWRITING_MODEL_VERSION`.
  Creators never see recommendation figures before a partner-lender review.
- Fraud rules live in `modules/fraud/rules.ts` (pure, numbers/booleans in, flags out); any change bumps
  `FRAUD_RULES_VERSION`. Fraud is never a weighted score; it only routes to `refer`. Fraud results and the keyed PAN
  fingerprint are stored by `modules/underwriting` / `modules/financial-eligibility` in `fin` and are never shown to
  creators.
- Lender proposals (`modules/lending`): frozen payloads built from the lender config's `proposalProfile`, never
  beyond `LENDER_SHARING_SCOPES` for the creator's consent version (a broader profile needs a new consent version).
  Sending locks the check; fraud-review cases are held for staff release; creators see a decision only after a
  staff review, and an override is never more favourable than the lender's decision. The simulated lender policy
  changes only through `proposePolicy`/`decidePolicy` (four eyes) and is sent only to mock lenders.
- Partner access (`modules/partners`, `ops` schema, ids only): a partner is bound to one `partner_api` lender config
  in its own environment (checked at creation and on every call). API keys are SHA-256 hashed, shown once, issued
  by one ops admin and approved by another; webhook URLs need a second ops admin; signing secrets are derived from
  `PARTNER_WEBHOOK_ROOT_KEY`, never stored. Webhooks carry identifiers only — partners fetch through
  `/api/partner/v1` (docs/PARTNER_API.md). Record events with `recordPartnerEvent(tx, …)` inside the transaction
  that makes the change (it locks the partner row so the feed is commit-ordered). Partner reads/writes never touch
  simulated-lender proposals. Staff confirm or query a partner's decision (never change it); reviews name the
  revision they act on.
- Offers (Stage 13): terms and KFS are the lender's (`offerTermsSchema`, validated to add up); the simulated lender's
  are illustrative (policy pricing). Creators accept the exact terms shown (`termsHash`); the `lender_handoff`
  consent is granted inside `acceptOffer`. Retention holds are per check (`heldLenderCheckIds`); declined/expired
  offers are kept until withdrawal and then erased via the hold checker's `releasedApplications`.
- Creator Status / Access / points (Stage 14): Status rules live in `modules/creator-status/rules.ts` (pure); any
  change bumps `STATUS_RULES_VERSION`. Status is evaluated after each graph run and erased with it, and is never imported
  by credit modules (a unit test enforces this). Points rules live in `modules/rewards/rules.ts` (`POINTS_RULES_VERSION`):
  milestones, tiers, Access participation, verified brand-work counts and four-eyes staff tasks — never credit
  actions, consents (giving, renewing or keeping one), data sharing or amounts; never shown as money. Points are taken
  back only by an approved reversal (`reverse` entries, holds cancelled first, floor at zero). Balance changes
  take `lockPointsAccount` (`FOR NO KEY UPDATE`). Access requests need `brand_opportunities`, granted inside
  `requestAccess`; consent withdrawal locks receipts before effects. Partnerships staff see creator-professional data
  only (`requirePartnershipsAdmin`).
- Analytics (Stage 15, `modules/analytics`, schema `analytics`): record events only with `recordEvent(tx, …)` inside
  the transaction that makes the change (page views: `recordAfterResponse` in `src/app/_lib/analytics.ts`). Every
  event is declared in `events.ts` with a strict props schema — small enums/booleans only, never personal data,
  amounts, terms, scores, grades or reasons; changing props bumps the event `version`. `essential` = pseudonymous
  service measurement; `optional` = needs `product_analytics`. Events keep the India-time day only (no timestamp) and a
  keyed pseudonym (`analyticsSubject`). Eligibility/offer steps are in `FINANCIAL_FUNNEL_EVENTS` and are erased with
  the financial-eligibility consent. Analytics never imports or reads `fin`; risk/model aggregates are computed by the
  owning module (`underwriting/model-analytics.ts`, `lending/decision-analytics.ts`) with small-cell suppression
  (`MIN_CELL` = 5). Dashboards live under `/insights` (`requireInsightsViewer`).
- Security (Stage 16): every page, route handler and server action calls a guard (`require*`, or a guarded helper) —
  the route-guard test fails otherwise; a genuinely public entry point is added to its `PUBLIC` list with a reason.
  Abuse-prone actions take `rateLimit(bucket, subject)` (`src/app/_lib/rate-limit.ts`; rules in
  `modules/rate-limit/rules.ts`, counted after validation, IP buckets via `clientIp()`). No inline scripts or
  third-party origins (strict nonce CSP in `src/proxy.ts`/`src/lib/csp.ts`). Use `describeError` for logged errors.
  New tables need an entry in `modules/privacy/data-inventory.ts` (then `npx tsx scripts/render-data-inventory.ts`);
  `db:migrate` grants the `creatorco_app` role automatically. Dev-only conveniences check `isDevOrTest()`
  (`lib/app-env.ts`), which fails closed when APP_ENV is unset in a production build.
- Deployment (Stage 17, docs/DEPLOYMENT.md): the app must keep building as a standalone container with no env files
  (`next build` with nothing set) — read configuration from the environment only. New secrets go into the
  environment's `creatorco-<env>-app-env` (via `getServerEnv`, required outside dev/test), never into the image,
  GitHub or the DB. New scheduled work is a job type (the 5-minute tick runs it), not a new scheduler. Staging may hold
  fictional demo data only; production never.
- Verified brand work (Stage 18, `modules/brand-work`, README there): invoices may hold PAN/GSTIN/bank details — never
  extract them into columns, logs, audit metadata, analytics or form state; the document bytes are the only place they
  exist, under an opaque `bw/<hex>` key via `DocumentStorageProvider` (scanned by `FileScanProvider` before review).
  Creator free text and staff notes pass `restrictedTextKinds`. Brand features are professional evidence only: credit
  modules and Creator Status never import `brand-work`, and `PROFESSIONAL_INPUTS` has no brand keys (unit-tested).
  brand-work reaches `fin` only through `financial-eligibility/brand-payment-match.ts`, which returns an enum and a
  month; it is gated by the `brand_payment_match` consent and the `/ops` feature switch (off by default; turning on is
  maker-checker; needs FIU/partner confirmation first). Reviewer rules (own records, four eyes on flags, reversals and
  merges, audited signed URLs) are enforced in the service and by DB CHECKs.
- Verified Creator Passport (Stage 19, `modules/public-passport` + `modules/brand-orgs`, READMEs there): `view.ts` is
  the redaction boundary — locked values, brand names, logo ids and amounts never reach HTML, JSON, RSC, OG images or
  alt/aria; locked sections are fixed-size placeholders. Amounts only as bands (`bands.ts`, any change bumps
  `PASSPORT_BANDS_VERSION`), only unlocked, only with the creator's deal-bands field on. **Brand members see
  creator-chosen bands only — never an exact amount.** Private brand work never appears by name. These modules never
  import `financial-eligibility`, `underwriting`, `lending`, `offers` or `rewards` (unit-tested); no points or perks
  for publishing or unlocking. Logos only from a verified organisation's approved claim. `public_passport` withdrawal
  → 410 at once; `passport_unlock` withdrawal → codes revoked, access log kept. Brand GSTIN: keyed fingerprint + state
  code only. Brand-org verification, claims, logos, suspension/reinstatement and permanent takedowns are four eyes.
  Unknown and offline `/p` links answer the same 410 (proxy gate). New anonymous server-recorded analytics events set
  `serverOnly: true` so clients can't send them.
- Creator screens are iPhone-first (320 px up; desktop adapts the same flow): one primary action per screen in
  `FormFooter`; every tap target ≥ 44 px (`min-h-touch`/`h-touch`; inline links inside sentences excepted); no
  hover-only actions; collapse filters/advanced settings, never eligibility, costs, privacy consequences or errors.
  Section links are routes (`aria-current="page"`), not tabs. Status labels name real states only — a pending access
  request is "Decision pending" until the desk starts reviewing ("In review", or "Needs your reply" when the desk asked a
  question), a brand-work record still being scanned is "Checking documents". A turnaround is shown only when the desk
  set `decision_days`. Home queue items come
  from existing data; never invent a deadline.
- Sharing drafts: the `public_passports` row is always the LIVE page. Content edits go through `changeContent` (never
  update tiers/bio/photo/private-totals directly): not live → saved; live → reductions applied at once, the rest kept
  in the draft. A draft row exists only while the page is live; offline folds it in; `public_passport_content`
  erasure deletes it. Owner previews of a draft go through `previewFor`/`ownerPreviewMaterial` with the draft content.
- Forms that use `useActionState` with controlled choices remount the `<form>` per result (`key`) — React resets a
  form after its action, which would otherwise leave controlled radios/chips looking unchecked.
- Before handing off, run `npm run check`, then `npm run build && npm run test:e2e`.
