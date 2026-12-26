/**
 * Home's queue: what needs the creator, what is moving, and one setup suggestion — built from records the creator
 * already has (brand work, Access requests, eligibility checks). Pure: no data access, so it is unit-tested and reusable
 * by a native app. Nothing here invents a deadline or a status: dates and labels come from the records themselves.
 */

export type QueueTone = "neutral" | "info" | "warning" | "success" | "brand";

/**
 * The first goal a new member picks at the end of sign-up. It only shapes Home's next step on that first visit
 * (it travels in the link); nothing is stored.
 */
export const HOME_GOALS = [
  {
    key: "work",
    choice: "Show my work",
    choiceDetail: "Verify your creator activity and add brand collaborations to your Passport.",
  },
  { key: "access", choice: "Find opportunities", choiceDetail: "Brand programmes, PR and experiences in Access." },
  {
    key: "finance",
    choice: "Check financial eligibility",
    choiceDetail: "Optional, with its own consent. Any eligibility is subject to partner-lender approval.",
  },
] as const;
export type HomeGoal = (typeof HOME_GOALS)[number]["key"];
export const isHomeGoal = (v: unknown): v is HomeGoal => HOME_GOALS.some((g) => g.key === v);

export interface QueueItem {
  /** `<entity>:<id>` — one row per record, however many signals point at it. */
  key: string;
  href: string;
  label: string;
  detail: string;
  badge: { label: string; tone: QueueTone };
  /** Ordering: a real deadline first (soonest), then the most recent update. */
  dueAt: Date | null;
  updatedAt: Date;
}

export interface QueueInput {
  work: {
    id: string;
    title: string;
    status: "draft" | "submitted" | "in_review" | "needs_info" | "verified" | "rejected";
    /** The reviewer's (or scanner's) neutral message for needs_info. */
    message: string | null;
    updatedAt: Date;
  }[];
  requests: {
    id: string;
    opportunityId: string;
    title: string;
    brandName: string;
    status: "requested" | "in_review" | "needs_info" | "approved" | "declined" | "cancelled" | "expired";
    pointsHeld: number;
    completedAt: Date | null;
    requestedAt: Date;
  }[];
  /** The open (not yet shared) eligibility check, if any. */
  openCheck: { id: string; status: "draft" | "inputs_ready"; updatedAt: Date } | null;
  /** The latest check shared with a partner lender, with its lender badge (see eligibility/_lib/lender-badge). */
  sharedCheck: {
    id: string;
    badge: { label: string; tone: QueueTone; actionable: boolean };
    offerExpiresAt: Date | null;
    updatedAt: Date;
  } | null;
  setup: {
    connected: boolean;
    /** A declared platform that can be connected (named in the suggestion). */
    declared: { code: string; label: string } | null;
    signalsOn: boolean;
    missingDetails: string[];
    /** Optional professional interests not given yet (asked in Access; suggested last). */
    interestsMissing?: boolean;
  };
  /** The goal picked at the end of sign-up, on the first visit only. */
  goal?: HomeGoal | null;
  /** Consents whose text changed since the creator agreed (status `needs_review` in the consent centre). */
  consentsToReview?: { key: string; label: string; core: boolean }[];
}

export interface HomeQueue {
  attention: QueueItem[];
  inProgress: QueueItem[];
  nextStep: { href: string; label: string; detail: string } | null;
}

const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function order(items: QueueItem[]): QueueItem[] {
  const seen = new Set<string>();
  return items
    .filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)))
    .sort((a, b) => {
      if (a.dueAt && b.dueAt) return a.dueAt.getTime() - b.dueAt.getTime();
      if (a.dueAt) return -1;
      if (b.dueAt) return 1;
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });
}

export function buildHomeQueue(input: QueueInput): HomeQueue {
  const attention: QueueItem[] = [];
  const inProgress: QueueItem[] = [];

  for (const w of input.work) {
    const base = {
      key: `work:${w.id}`,
      href: `/passport/brand-work/${w.id}`,
      label: w.title,
      dueAt: null,
      updatedAt: w.updatedAt,
    };
    if (w.status === "needs_info")
      attention.push({
        ...base,
        detail: w.message ?? "A reviewer asked for a change to this record.",
        badge: { label: "Needs a change", tone: "warning" },
      });
    else if (w.status === "submitted")
      inProgress.push({
        ...base,
        detail: "Brand work · checking your documents",
        badge: { label: "Checking documents", tone: "info" },
      });
    else if (w.status === "in_review")
      inProgress.push({ ...base, detail: "Brand work · with a reviewer", badge: { label: "In review", tone: "info" } });
    else if (w.status === "draft")
      inProgress.push({
        ...base,
        detail: "Brand work · add documents and send it",
        badge: { label: "Draft", tone: "neutral" },
      });
  }

  for (const r of input.requests) {
    const base = {
      key: `request:${r.id}`,
      href: `/access/${r.opportunityId}`,
      label: r.title,
      dueAt: null,
      updatedAt: r.requestedAt,
    };
    const held = `${r.pointsHeld > 0 ? `${r.pointsHeld} points held` : "no points held"}`;
    if (r.status === "needs_info")
      attention.push({
        ...base,
        detail: `${r.brandName} · the partnerships team asked a question`,
        badge: { label: "Needs your reply", tone: "warning" },
      });
    else if (r.status === "requested")
      inProgress.push({
        ...base,
        detail: `${r.brandName} · ${held}`,
        badge: { label: "Decision pending", tone: "info" },
      });
    else if (r.status === "in_review")
      inProgress.push({ ...base, detail: `${r.brandName} · ${held}`, badge: { label: "In review", tone: "info" } });
    else if (r.status === "approved" && !r.completedAt)
      inProgress.push({ ...base, detail: `${r.brandName} · approved`, badge: { label: "Approved", tone: "success" } });
  }

  for (const c of input.consentsToReview ?? [])
    attention.push({
      key: `consent:${c.key}`,
      href: `/account/consents/${c.key}`,
      label: `Review the updated ${c.label} consent`,
      detail: c.core
        ? "The wording changed since you agreed. Your membership continues while you review it."
        : "The wording changed since you agreed. CreatorCo pauses this use until you review it.",
      badge: { label: "Needs review", tone: "warning" },
      dueAt: null,
      updatedAt: new Date(8.64e15), // no date of its own: sort ahead of record updates
    });

  const shared = input.sharedCheck;
  if (shared) {
    const base = { key: `check:${shared.id}`, href: `/eligibility/${shared.id}`, updatedAt: shared.updatedAt };
    if (shared.badge.actionable) {
      const offer = shared.badge.label === "Offer ready";
      attention.push({
        ...base,
        label: offer ? "Your offer is ready" : "A partner-lender decision is ready",
        detail:
          offer && shared.offerExpiresAt
            ? `Financial eligibility · open until ${dayMonth.format(shared.offerExpiresAt)}`
            : "Financial eligibility · reviewed by CreatorCo",
        badge: { label: shared.badge.label, tone: shared.badge.tone },
        dueAt: offer ? shared.offerExpiresAt : null,
      });
    } else if (shared.badge.label !== "Closed")
      inProgress.push({
        ...base,
        label: "Your shared check",
        detail: "Financial eligibility · the partner lender decides under its own policy",
        badge: { label: shared.badge.label, tone: shared.badge.tone },
        dueAt: null,
      });
  }

  const open = input.openCheck;
  if (open)
    inProgress.push({
      key: `check:${open.id}`,
      href: open.status === "inputs_ready" ? `/eligibility/${open.id}` : "/eligibility",
      label:
        open.status === "inputs_ready"
          ? "Review and share your check"
          : shared
            ? "Continue your new check"
            : "Continue your check",
      detail: "Financial eligibility · nothing is sent until you choose",
      badge:
        open.status === "inputs_ready"
          ? { label: "Ready to share", tone: "brand" }
          : { label: "In progress", tone: "info" },
      dueAt: null,
      updatedAt: open.updatedAt,
    });

  const s = input.setup;
  const connectStep = {
    href: s.declared ? `/passport/connect?platform=${s.declared.code}` : "/passport/connect",
    label: s.declared ? `Connect ${s.declared.label} to verify your creator activity` : "Connect a creator account",
    detail: "Until then, your activity shows as self-declared.",
  };
  const goalStep =
    input.goal === "work"
      ? s.connected
        ? {
            href: "/passport/brand-work/new",
            label: "Add your first brand work",
            detail: "Verified collaborations strengthen your Passport. Drafts stay private.",
          }
        : connectStep
      : input.goal === "access"
        ? {
            href: "/access",
            label: "Browse Access",
            detail: "Brand programmes, PR and experiences. Tell us what interests you the first time.",
          }
        : input.goal === "finance" && !input.openCheck && !input.sharedCheck
          ? {
              href: "/eligibility",
              label: "Check financial eligibility",
              detail: "Optional, with its own consent. Nothing is shared until you choose.",
            }
          : null;
  const nextStep = goalStep
    ? goalStep
    : !s.connected
      ? connectStep
      : !s.signalsOn
        ? {
            href: "/passport/signals",
            label: "Turn on professional signals",
            detail: "Optional. See how your creator business is trending.",
          }
        : s.missingDetails.length
          ? { href: "/passport", label: "Add missing profile details", detail: s.missingDetails.join(", ") }
          : s.interestsMissing
            ? {
                href: "/passport/edit/interests",
                label: "Tell us what interests you",
                detail: "Optional. Shapes the programmes and experiences we show you in Access.",
              }
            : null;

  return { attention: order(attention), inProgress: order(inProgress), nextStep };
}
