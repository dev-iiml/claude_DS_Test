import { describe, expect, it } from "vitest";

import { DEFAULT_FIELD_TIERS, FIELD_TIERS, PASSPORT_FIELDS } from "@/modules/public-passport/domain";
import {
  applyReductions,
  draftDifferences,
  orphanedPhotoKeys,
  sameContent,
  saveOutcome,
  showsLess,
  type PageContent,
  type PhotoRef,
} from "@/modules/public-passport/drafts";

const photo = (n: number): PhotoRef => ({
  key: `pp/${String(n).padStart(32, "0")}`,
  mime: "image/png",
  provider: "mock",
  scan: "clean",
});

const live: PageContent = {
  tiers: { ...DEFAULT_FIELD_TIERS },
  bio: "On the road since 2019.",
  includePrivateInTotals: true,
  photo: photo(1),
};

describe("sharing drafts: what applies to a live page at once", () => {
  it("hiding or locking a field applies at once; showing more does not", () => {
    const proposed = { ...live, tiers: { ...live.tiers, handles: "unlocked" as const, city: "public" as const } };
    const next = applyReductions(live, proposed);
    expect(next.tiers.handles).toBe("unlocked"); // public → unlocked: shows less
    expect(next.tiers.city).toBe("hidden"); // hidden → public: waits for Publish
  });

  it("never adds exposure, for every pair of tiers", () => {
    for (const from of FIELD_TIERS)
      for (const to of FIELD_TIERS) {
        const next = applyReductions(
          { ...live, tiers: { ...live.tiers, follower_bands: from } },
          { ...live, tiers: { ...live.tiers, follower_bands: to } },
        );
        expect(next.tiers.follower_bands).toBe(showsLess(from, to) ? to : from);
        expect(["hidden", "unlocked", "public"].indexOf(next.tiers.follower_bands)).toBeLessThanOrEqual(
          ["hidden", "unlocked", "public"].indexOf(from),
        );
      }
  });

  it("removing the bio or photo applies at once; a new bio or photo waits", () => {
    expect(applyReductions(live, { ...live, bio: null }).bio).toBeNull();
    expect(applyReductions(live, { ...live, bio: "Something new" }).bio).toBe(live.bio);
    expect(applyReductions(live, { ...live, photo: null }).photo).toBeNull();
    expect(applyReductions(live, { ...live, photo: photo(2) }).photo).toEqual(live.photo);
  });

  it("turning off “count private work” applies at once; turning it on waits", () => {
    expect(applyReductions(live, { ...live, includePrivateInTotals: false }).includePrivateInTotals).toBe(false);
    const off = { ...live, includePrivateInTotals: false };
    expect(applyReductions(off, { ...off, includePrivateInTotals: true }).includePrivateInTotals).toBe(false);
  });

  it("a mixed change splits: the reduction is live, the draft keeps every choice", () => {
    const proposed: PageContent = {
      ...live,
      bio: "New bio",
      tiers: { ...live.tiers, handles: "unlocked", creator_status: "public" },
    };
    const next = applyReductions(live, proposed);
    expect(sameContent(next, live)).toBe(false);
    expect(sameContent(next, proposed)).toBe(false);
    expect(draftDifferences(next, proposed)).toEqual({
      fields: ["creator_status"],
      bio: true,
      photo: false,
      includePrivateInTotals: false,
    });
  });
});

describe("sharing drafts: bookkeeping", () => {
  it("queues only photos nobody references any more, once each", () => {
    expect(orphanedPhotoKeys([photo(1), photo(2), photo(2)], [photo(2)]).map((p) => p.key)).toEqual([photo(1).key]);
    expect(orphanedPhotoKeys([null, undefined], [photo(1)])).toEqual([]);
  });

  it("names the outcome the creator sees", () => {
    expect(saveOutcome(true, false, false)).toBe("saved");
    expect(saveOutcome(false, false, false)).toBe("saved");
    expect(saveOutcome(true, false, true)).toBe("live");
    expect(saveOutcome(false, true, true)).toBe("draft");
    expect(saveOutcome(true, true, true)).toBe("live_and_draft");
    expect(saveOutcome(false, false, true)).toBe("unchanged");
  });

  it("compares every field", () => {
    for (const f of PASSPORT_FIELDS) {
      const other = { ...live, tiers: { ...live.tiers, [f]: live.tiers[f] === "hidden" ? "unlocked" : "hidden" } };
      expect(sameContent(live, other)).toBe(false);
    }
    expect(sameContent(live, { ...live, tiers: { ...live.tiers } })).toBe(true);
  });
});
