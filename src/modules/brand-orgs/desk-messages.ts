/**
 * Messages the partnerships desk shows when a brand-organisation step can't be done. The desk's forms redirect, so
 * the page receives only a key (`?notice=error_<key>`) and looks the text up here — a URL can pick one of these
 * fixed sentences but never put its own words on the page. Pure data: no Node/DOM imports.
 */
export const DESK_MESSAGES = {
  not_awaiting_check: "This organisation isn't waiting for a first check.",
  lookup_first: "Run the company lookup first.",
  not_checked: "This organisation hasn't been checked yet.",
  reason_required: "Choose a reason.",
  quota_range: "Choose a number from 0 up to the /ops limit, or leave it empty to use the limit.",
  org_not_verified: "Verify the organisation first.",
  claim_not_checked: "Check the claim first.",
  brand_held: "Another organisation already holds this brand, so this claim can only be rejected.",
  no_logo: "No logo uploaded.",
  logo_not_scanned: "The logo hasn't passed scanning.",
  logo_not_checked: "Check the logo first.",
  claim_not_approved: "Approve the brand claim before its logo.",
} as const;

export type DeskMessageKey = keyof typeof DESK_MESSAGES;

/** The desk message for a key read from a URL, or undefined for anything that isn't one of ours. */
export function deskMessage(key: string | undefined): string | undefined {
  return key !== undefined && Object.hasOwn(DESK_MESSAGES, key) ? DESK_MESSAGES[key as DeskMessageKey] : undefined;
}
