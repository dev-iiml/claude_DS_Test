import { FIELD_RULES, PASSPORT_FIELDS, type FieldTiers, type PassportField } from "@/modules/public-passport/domain";
import type { EditingState } from "@/modules/public-passport/draft-service";

/** First-time sharing: Visibility → Preview → Publish. */
export const SHARING_STEPS = [
  { key: "visibility", label: "Visibility" },
  { key: "preview", label: "Preview" },
  { key: "publish", label: "Publish" },
] as const;

export const NOTICES: Record<string, string> = {
  published: "Your Passport is live. Share the link with anyone you like.",
  unpublished: "Your Passport is offline. The link now shows that the page is gone.",
  link: "Your link was changed. The old link forwards for 30 days.",
  indexing: "Saved. This applies to your live page straight away.",
  photo: "Your photo was uploaded.",
  photo_draft: "Your new photo is in your changes. Your live page keeps the old one until you publish.",
  photo_removed: "Your photo was removed.",
  photo_removed_live: "Your photo was removed from your live page.",
  audience: "Who can unlock was saved.",
  draft: "Saved to your changes. Your live page hasn't changed — publish when you're ready.",
  live: "Applied to your live page straight away, because it shows less.",
  live_and_draft:
    "What you hid or removed is already off your live page. Everything else waits in your changes until you publish.",
  unchanged: "Nothing to publish — your choices match your live page.",
  changes_published: "Your changes are live.",
  discarded: "Your changes were discarded. Your live page hasn't changed.",
};

export const ERRORS: Record<string, string> = {
  rate_limited: "You've uploaded several photos recently. Please try again later.",
  photo_too_large: "Photos can be up to 3 MB.",
  photo_missing: "Choose a photo to upload.",
  photo_paused: "Photo uploads are paused right now. Please try again later.",
  photo_file_rejected: "Upload a JPEG or PNG that passes our checks.",
  photo_not_eligible: "Complete your profile first.",
  photo_failed: "We couldn't upload that photo.",
  publish_changes: "We couldn't publish your changes. Please try again.",
};

export const one = (q: Record<string, string | string[] | undefined>, k: string) =>
  typeof q[k] === "string" ? (q[k] as string) : undefined;

/** Which parts each audience sees — the summary at the top of Visibility and on the live page. */
export function whoSeesWhat(tiers: FieldTiers) {
  const group = (pick: (f: PassportField) => boolean) => PASSPORT_FIELDS.filter(pick).map((f) => FIELD_RULES[f].label);
  return {
    everyone: group((f) => tiers[f] === "public"),
    unlockers: group((f) => tiers[f] === "unlocked"),
    hidden: group((f) => tiers[f] === "hidden"),
  };
}

export const countLabel = (n: number) => (n === 1 ? "1 part" : `${n} parts`);

/** What a pending draft changes, in words. */
export function draftSummary(d: NonNullable<EditingState["differences"]>): string[] {
  return [
    ...d.fields.map((f) => FIELD_RULES[f].label),
    ...(d.bio ? ["Bio"] : []),
    ...(d.photo ? ["Photo"] : []),
    ...(d.includePrivateInTotals ? ["Count private work in totals"] : []),
  ];
}
