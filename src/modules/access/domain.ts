/**
 * Access (Stage 14) vocabulary — brand opportunities a creator can request
 * with simulated Creator Points. Pure; shared by web, API and native apps.
 *
 * Phase 1 preview: opportunities are seeded or staff-created samples from
 * fictional brands. Nothing is sent to a brand and nothing is fulfilled.
 */
export const OPPORTUNITY_KINDS = ["pr_drop", "programme", "experience", "event"] as const;
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number];

/** draft: staff only · live: open to requests between opensAt and closesAt · closed: no new requests. */
export const OPPORTUNITY_STATUSES = ["draft", "live", "closed"] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

/**
 * requested → in_review (the desk started reviewing) ⇄ needs_info (the desk asked a question; the creator's reply puts
 * it back in review). Points stay held in all three. Any of them → approved (points spent) | declined | cancelled |
 * expired (points returned). The desk may also decide straight from `requested`.
 */
export const ACCESS_REQUEST_STATUSES = [
  "requested",
  "in_review",
  "needs_info",
  "approved",
  "declined",
  "cancelled",
  "expired",
] as const;
export type AccessRequestStatus = (typeof ACCESS_REQUEST_STATUSES)[number];
/** Still waiting on a decision: points held. */
export const PENDING_REQUEST_STATUSES = [
  "requested",
  "in_review",
  "needs_info",
] as const satisfies readonly AccessRequestStatus[];
export type PendingRequestStatus = (typeof PENDING_REQUEST_STATUSES)[number];
export const ACTIVE_REQUEST_STATUSES = [
  ...PENDING_REQUEST_STATUSES,
  "approved",
] as const satisfies readonly AccessRequestStatus[];
export const isPendingRequest = (status: AccessRequestStatus): status is PendingRequestStatus =>
  (PENDING_REQUEST_STATUSES as readonly string[]).includes(status);

/** Who wrote a message on a request: the partnerships desk asking, or the creator replying. */
export const REQUEST_MESSAGE_AUTHORS = ["desk", "creator"] as const;
export type RequestMessageAuthor = (typeof REQUEST_MESSAGE_AUTHORS)[number];
export const MIN_DESK_QUESTION = 10;
export const MAX_REQUEST_MESSAGE = 500;

/** The desk's optional "usually decided within N days" for an opportunity. Unset → nothing is shown. */
export const MAX_DECISION_DAYS = 60;

export const ACCESS_DECLINE_REASONS = ["no_seats", "not_a_fit", "profile_incomplete", "other"] as const;
export type AccessDeclineReason = (typeof ACCESS_DECLINE_REASONS)[number];

export const MAX_POINTS_COST = 1_00_000;
export const MAX_SEATS = 1_000;
export const MAX_REQUEST_NOTE = 280;
