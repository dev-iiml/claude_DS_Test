import { describe, expect, it } from "vitest";

import { researchBand, researchPeriod } from "@/modules/professional-graph/research-bands";

describe("research bands (anonymised statistics)", () => {
  it("keeps only a coarse 1-2-5 band, never the value", () => {
    expect([0, 0.0005, 0.025, 0.8, 1, 4.9, 5, 19, 40_000, 3_00_000, 1_20_00_000].map(researchBand)).toEqual([
      "0",
      "<0.001",
      "0.02–0.05",
      "0.5–1",
      "1–2",
      "2–5",
      "5–10",
      "10–20",
      "20K–50K",
      "2L–5L",
      "1Cr–2Cr",
    ]);
    expect([true, false, null, -3].map(researchBand)).toEqual(["yes", "no", "missing", "negative"]);
  });

  it("keeps only the India-time quarter", () => {
    expect(researchPeriod(new Date("2026-12-31T20:00:00Z"))).toBe("2027-Q1");
    expect(researchPeriod(new Date("2026-06-30T12:00:00Z"))).toBe("2026-Q2");
  });
});
