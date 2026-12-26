import { describe, expect, it } from "vitest";

import { DISCOVER_COPY, guideCopy, passportGuideStep, type GuideInput } from "@/modules/passport/guide";

const base: GuideInput = {
  connectedAccounts: 0,
  sharingAvailable: true,
  published: false,
  slug: null,
  discoveryOn: false,
  discoverable: false,
};

describe("Passport guide (one next step from real state)", () => {
  it("connect → preview → live, and add brand work when sharing is paused", () => {
    expect(passportGuideStep(base)).toEqual({ kind: "connect" });
    expect(passportGuideStep({ ...base, connectedAccounts: 1 })).toEqual({ kind: "preview" });
    expect(passportGuideStep({ ...base, connectedAccounts: 1, sharingAvailable: false })).toEqual({ kind: "add_work" });
    expect(passportGuideStep({ ...base, connectedAccounts: 2, published: true, slug: "meher" })).toEqual({
      kind: "live",
      slug: "meher",
      discover: "off_for_everyone",
    });
  });

  it("never claims a Discover listing unless the switch is on and the creator opted in", () => {
    const live = { ...base, connectedAccounts: 1, published: true, slug: "meher" };
    expect(passportGuideStep({ ...live, discoverable: true })).toMatchObject({ discover: "off_for_everyone" });
    expect(passportGuideStep({ ...live, discoveryOn: true })).toMatchObject({ discover: "not_listed" });
    expect(passportGuideStep({ ...live, discoveryOn: true, discoverable: true })).toMatchObject({ discover: "listed" });
    expect(DISCOVER_COPY.off_for_everyone).toMatch(/can't search/);
  });

  it("each step has one action to a real route, and never promises deals or enquiries", () => {
    const steps = [{ kind: "connect" }, { kind: "preview" }, { kind: "add_work" }] as const;
    expect(steps.map((s) => guideCopy(s).action?.href)).toEqual([
      "/passport/connect",
      "/passport/sharing/preview",
      "/passport/brand-work/new",
    ]);
    const all = [...steps.map((s) => guideCopy(s)), guideCopy({ kind: "live", slug: "x", discover: "listed" })];
    for (const c of all) expect(`${c.title} ${c.body}`).not.toMatch(/guarantee|deal|enquir|%|complete/i);
  });
});
