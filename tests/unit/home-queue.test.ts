import { describe, expect, it } from "vitest";

import { buildHomeQueue, type QueueInput } from "@/app/dashboard/_lib/queue";

const t = (d: string) => new Date(`2026-12-${d}T10:00:00+05:30`);
const empty: QueueInput = {
  work: [],
  requests: [],
  openCheck: null,
  sharedCheck: null,
  setup: { connected: true, declared: null, signalsOn: true, missingDetails: [] },
};

describe("Home queue", () => {
  it("puts records that need the creator first, and things waiting on others under In progress", () => {
    const q = buildHomeQueue({
      ...empty,
      work: [
        { id: "w1", title: "Lumen Skin Lab", status: "needs_info", message: "Add the invoice.", updatedAt: t("20") },
        { id: "w2", title: "Chai Theory", status: "in_review", message: null, updatedAt: t("21") },
        { id: "w3", title: "Peakline", status: "submitted", message: null, updatedAt: t("22") },
        { id: "w4", title: "Wanderlane", status: "verified", message: null, updatedAt: t("19") },
      ],
      requests: [
        {
          id: "r1",
          opportunityId: "o1",
          title: "Luxury Beauty Drop",
          brandName: "Aurel Beauty",
          status: "requested",
          pointsHeld: 300,
          completedAt: null,
          requestedAt: t("23"),
        },
        {
          id: "r2",
          opportunityId: "o2",
          title: "Old",
          brandName: "X",
          status: "declined",
          pointsHeld: 0,
          completedAt: null,
          requestedAt: t("10"),
        },
      ],
    });
    expect(q.attention.map((i) => i.key)).toEqual(["work:w1"]);
    expect(q.attention[0]!.detail).toBe("Add the invoice.");
    // Awaiting review is not an urgent task; newest first; verified and declined don't appear.
    expect(q.inProgress.map((i) => [i.key, i.badge.label])).toEqual([
      ["request:r1", "Decision pending"],
      ["work:w3", "Checking documents"],
      ["work:w2", "In review"],
    ]);
  });

  it("shows an offer and a newer open check together, the offer first by its real expiry", () => {
    const q = buildHomeQueue({
      ...empty,
      openCheck: { id: "c2", status: "draft", updatedAt: t("24") },
      sharedCheck: {
        id: "c1",
        badge: { label: "Offer ready", tone: "brand", actionable: true },
        offerExpiresAt: new Date("2027-01-02T00:00:00Z"),
        updatedAt: t("20"),
      },
    });
    expect(q.attention.map((i) => [i.key, i.label])).toEqual([["check:c1", "Your offer is ready"]]);
    expect(q.attention[0]!.dueAt).toEqual(new Date("2027-01-02T00:00:00Z"));
    expect(q.attention[0]!.detail).toContain("open until");
    expect(q.inProgress.map((i) => [i.key, i.label])).toEqual([["check:c2", "Continue your new check"]]);
  });

  it("never invents a deadline", () => {
    const q = buildHomeQueue({
      ...empty,
      sharedCheck: {
        id: "c1",
        badge: { label: "Decision ready", tone: "success", actionable: true },
        offerExpiresAt: null,
        updatedAt: t("20"),
      },
      work: [{ id: "w1", title: "A", status: "needs_info", message: null, updatedAt: t("22") }],
    });
    expect(q.attention.every((i) => i.dueAt === null)).toBe(true);
    expect(q.attention.map((i) => i.key)).toEqual(["work:w1", "check:c1"]);
  });

  it("keeps one row per record", () => {
    const w = { id: "w1", title: "A", status: "needs_info" as const, message: null, updatedAt: t("22") };
    const q = buildHomeQueue({ ...empty, work: [w, w] });
    expect(q.attention).toHaveLength(1);
  });

  it("suggests one setup step, connecting first and naming the declared platform", () => {
    const base = {
      ...empty.setup,
      connected: false,
      declared: { code: "youtube", label: "YouTube" },
      signalsOn: false,
    };
    expect(buildHomeQueue({ ...empty, setup: base }).nextStep).toMatchObject({
      label: "Connect YouTube to verify your creator activity",
      href: "/passport/connect?platform=youtube",
    });
    expect(buildHomeQueue({ ...empty, setup: { ...base, connected: true } }).nextStep?.href).toBe("/passport/signals");
    expect(
      buildHomeQueue({
        ...empty,
        setup: { ...base, connected: true, signalsOn: true, missingDetails: ["City and state"] },
      }).nextStep?.detail,
    ).toBe("City and state");
    expect(buildHomeQueue(empty).nextStep).toBeNull();
  });

  it("a shared check that's still with the lender is in progress; a closed one isn't shown", () => {
    const withLender = buildHomeQueue({
      ...empty,
      sharedCheck: {
        id: "c1",
        badge: { label: "With a partner lender", tone: "brand", actionable: false },
        offerExpiresAt: null,
        updatedAt: t("20"),
      },
    });
    expect(withLender.inProgress.map((i) => i.key)).toEqual(["check:c1"]);
    const closed = buildHomeQueue({
      ...empty,
      sharedCheck: {
        id: "c1",
        badge: { label: "Closed", tone: "neutral", actionable: false },
        offerExpiresAt: null,
        updatedAt: t("20"),
      },
    });
    expect(closed.inProgress).toHaveLength(0);
  });

  it("the first goal picked at sign-up shapes the next step on that visit only", () => {
    const notConnected = { ...empty.setup, connected: false, declared: { code: "instagram", label: "Instagram" } };
    expect(buildHomeQueue({ ...empty, goal: "access" }).nextStep?.href).toBe("/access");
    expect(buildHomeQueue({ ...empty, goal: "work" }).nextStep?.href).toBe("/passport/brand-work/new");
    expect(buildHomeQueue({ ...empty, setup: notConnected, goal: "work" }).nextStep?.label).toBe(
      "Connect Instagram to verify your creator activity",
    );
    expect(buildHomeQueue({ ...empty, goal: "finance" }).nextStep?.href).toBe("/eligibility");
    // A check already exists: no nudge to start another.
    const open = { id: "c2", status: "draft" as const, updatedAt: t("21") };
    expect(buildHomeQueue({ ...empty, openCheck: open, goal: "finance" }).nextStep).toBeNull();
    expect(buildHomeQueue({ ...empty, goal: null }).nextStep).toBeNull();
  });

  it("optional interests are suggested last, never as missing details", () => {
    const q = buildHomeQueue({ ...empty, setup: { ...empty.setup, interestsMissing: true } });
    expect(q.nextStep).toMatchObject({ href: "/passport/edit/interests", label: "Tell us what interests you" });
    const withDetails = buildHomeQueue({
      ...empty,
      setup: { ...empty.setup, missingDetails: ["City and state"], interestsMissing: true },
    });
    expect(withDetails.nextStep?.label).toBe("Add missing profile details");
  });

  it("asks the creator to review a consent whose wording changed, first among attention items", () => {
    const q = buildHomeQueue({
      ...empty,
      consentsToReview: [{ key: "creator_profile", label: "Creator Professional Profile", core: true }],
    });
    expect(q.attention[0]).toMatchObject({
      key: "consent:creator_profile",
      href: "/account/consents/creator_profile",
      label: "Review the updated Creator Professional Profile consent",
      badge: { label: "Needs review" },
    });
    expect(q.attention[0]!.detail).toContain("membership continues");
  });

  it("a request the desk asked about needs the creator's reply; one in review is in progress", () => {
    const req = (id: string, status: "needs_info" | "in_review") => ({
      id,
      opportunityId: `o-${id}`,
      title: `Opportunity ${id}`,
      brandName: "Aurel Beauty",
      status,
      pointsHeld: 300,
      completedAt: null,
      requestedAt: t("20"),
    });
    const q = buildHomeQueue({ ...empty, requests: [req("a", "needs_info"), req("b", "in_review")] });
    expect(q.attention.map((i) => [i.key, i.badge.label])).toEqual([["request:a", "Needs your reply"]]);
    expect(q.inProgress.map((i) => [i.key, i.badge.label])).toEqual([["request:b", "In review"]]);
    expect(q.attention[0]!.dueAt).toBeNull();
  });
});
