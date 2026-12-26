/**
 * "Get started with Passport" (Dec 2026): one next step from the creator's real state — never a completion score.
 * Pure, so it is unit-tested and reusable by a native app. Optional extras (brand work, insights, Discover) explain
 * their own value on their own screens; a reviewer's request is shown separately, not as a setup step.
 */

export type DiscoverState = "off_for_everyone" | "listed" | "not_listed";

export type GuideStep =
  | { kind: "connect" }
  | { kind: "preview" }
  | { kind: "add_work" }
  | { kind: "live"; slug: string; discover: DiscoverState };

export interface GuideInput {
  connectedAccounts: number;
  /** The public Passport feature is on (`/ops`). */
  sharingAvailable: boolean;
  published: boolean;
  slug: string | null;
  /** The `brand_discovery` switch is on (`/ops`) — off for everyone by default. */
  discoveryOn: boolean;
  discoverable: boolean;
}

export function passportGuideStep(input: GuideInput): GuideStep {
  if (input.published && input.slug) {
    const discover: DiscoverState = !input.discoveryOn
      ? "off_for_everyone"
      : input.discoverable
        ? "listed"
        : "not_listed";
    return { kind: "live", slug: input.slug, discover };
  }
  if (input.connectedAccounts === 0) return { kind: "connect" };
  return input.sharingAvailable ? { kind: "preview" } : { kind: "add_work" };
}

export interface GuideCopy {
  title: string;
  body: string;
  action: { label: string; href: string } | null;
}

/** What the card says for each step. `live` adds the link, Copy and Manage controls in the page. */
export function guideCopy(step: GuideStep): GuideCopy {
  switch (step.kind) {
    case "connect":
      return {
        title: "Start by connecting an account",
        body: "Connecting Instagram or YouTube verifies your creator activity. You confirm on the platform, and CreatorCo never posts for you.",
        action: { label: "Connect an account", href: "/passport/connect" },
      };
    case "preview":
      return {
        title: "See your Passport as brands would",
        body: "Preview the page with the recommended settings. Nothing is published until you choose to, and you can change who sees each part first.",
        action: { label: "Preview your Passport", href: "/passport/sharing/preview" },
      };
    case "add_work":
      return {
        title: "Add a collaboration you've done",
        body: "Verified brand work shows the work behind your numbers. You add the details and a document; a CreatorCo reviewer checks it.",
        action: { label: "Add brand work", href: "/passport/brand-work/new" },
      };
    case "live":
      return {
        title: "Your Passport is live",
        body: DISCOVER_COPY[step.discover],
        action: null,
      };
  }
}

export const DISCOVER_COPY: Record<DiscoverState, string> = {
  off_for_everyone:
    "Share your link with brands you're talking to. Brand Discover is off during the pilot, so brands can't search for you.",
  listed: "Share your link with brands you're talking to. Verified brands can also find you in Brand Discover.",
  not_listed: "Share your link with brands you're talking to. You're not listed in Brand Discover.",
};

/** The one-line promise at the top of Overview: what Passport gives a creator, without promising deals. */
export const PASSPORT_PROMISE =
  "Build a creator profile you can share with brands. Show your connected accounts and verified collaborations, and choose what people can see.";
