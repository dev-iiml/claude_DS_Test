import { describe, expect, it } from "vitest";

import { isActiveRequest, requestBadge } from "@/app/access/_lib/present";

describe("creator request labels", () => {
  it("use existing states only — a pending request is “Decision pending”, never “In review”", () => {
    expect(requestBadge({ status: "requested", completedAt: null })).toEqual({
      label: "Decision pending",
      tone: "info",
    });
    expect(requestBadge({ status: "approved", completedAt: null }).label).toBe("Approved");
    expect(requestBadge({ status: "approved", completedAt: new Date() }).label).toBe("Completed");
    expect(requestBadge({ status: "declined", completedAt: null }).label).toBe("Not selected");
  });
  it("split active requests from history", () => {
    expect(isActiveRequest({ status: "requested", completedAt: null })).toBe(true);
    expect(isActiveRequest({ status: "approved", completedAt: null })).toBe(true);
    expect(isActiveRequest({ status: "approved", completedAt: new Date() })).toBe(false);
    expect(isActiveRequest({ status: "expired", completedAt: null })).toBe(false);
  });
});
