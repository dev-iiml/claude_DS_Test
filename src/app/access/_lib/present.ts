import type { CreatorAvailability, CreatorOpportunityView, CreatorRequestView } from "@/modules/access";
import { tierLockLabel } from "@/modules/access/presentation";
import { formatPoints } from "@/modules/rewards/rules";

/** Display helpers for the creator's Access pages. */

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

export const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export const fullDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function costLabel(points: number): string {
  return points === 0 ? "No points needed" : formatPoints(points);
}

export function availabilityBadge(o: CreatorOpportunityView): { label: string; tone: Tone } {
  const labels: Record<CreatorAvailability, { label: string; tone: Tone }> = {
    open: { label: "Open", tone: "success" },
    requested: { label: "Decision pending", tone: "info" },
    approved: { label: "Approved", tone: "success" },
    tier_locked: { label: tierLockLabel(o.minTier), tone: "neutral" },
    insufficient_points: { label: `Needs ${formatPoints(o.pointsCost)}`, tone: "neutral" },
    full: { label: "Full", tone: "neutral" },
    not_open_yet: { label: `Opens ${dayMonth.format(o.opensAt)}`, tone: "neutral" },
    closed: { label: "Closed", tone: "neutral" },
  };
  return labels[o.availability];
}

/**
 * A request's state for the creator, from existing domain values only: a pending request is "Decision pending" (no
 * invented "In review"), and completion comes from the partnerships desk's completion mark.
 */
export function requestBadge(r: Pick<CreatorRequestView, "status" | "completedAt">): { label: string; tone: Tone } {
  switch (r.status) {
    case "requested":
      return { label: "Decision pending", tone: "info" };
    case "approved":
      return r.completedAt ? { label: "Completed", tone: "success" } : { label: "Approved", tone: "success" };
    case "declined":
      return { label: "Not selected", tone: "neutral" };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "expired":
      return { label: "Expired", tone: "neutral" };
  }
}

/** Active requests (still moving) vs history (finished either way). */
export const isActiveRequest = (r: Pick<CreatorRequestView, "status" | "completedAt">) =>
  r.status === "requested" || (r.status === "approved" && !r.completedAt);

export const OPPORTUNITY_SECTIONS = (pending: number) => [
  { href: "/access", label: "Browse" },
  { href: "/access/requests", label: "My requests", count: pending || undefined },
];
