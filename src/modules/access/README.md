# access (Stage 14)

Access preview: sample opportunities from fictional brands, requests that hold Creator Points, the partnerships-desk
review, expiry, and erasure on withdrawal of the `brand_opportunities` consent. Creator-professional domain only.

**Review states (D3, Dec 2026, Aman — `review-service.ts`).** `requested` → `in_review` (desk "Start review") ⇄
`needs_info` (desk asks a question; the creator's reply puts it back in review). Points stay held in all three
(`PENDING_REQUEST_STATUSES`); any of them → approved / declined / cancelled / expired. The DB guard
(`0049_access_review_guards`) allows only these forward moves and never changes what was requested. Questions and
replies live in `access_request_messages` (append-only, ≤ 500 chars, `restrictedTextKinds`, never in audit metadata) and
are erased with the request. Staff can't review their own request.

**Turnaround.** `access_opportunities.decision_days` is optional and set by the desk; creators see "Usually decided
within N days" only when it's set — never an invented deadline.

**Saved (`saved-service.ts`, `access_saved_opportunities`).** A private bookmark list: no consent, never shown to staff
or brands, not audited or measured; removed by un-saving or with the account.
