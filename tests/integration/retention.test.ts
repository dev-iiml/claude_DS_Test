import { count, eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  creatorProfiles,
  creatorSocialSnapshots,
  dataErasureRequests,
  graphResearchStats,
  platformLimits,
  users,
} from "@/db/schema";
import { approveChange, proposeChange, type ChangeInput } from "@/modules/integrations";
import { listRetentionSettings, retentionDays } from "@/modules/integrations/change-service";
import { RETENTION_SETTING_KEYS } from "@/modules/integrations/domain";
import { CONSENT_KEYS } from "@/modules/consent";
import { currentDefinitionSeed } from "@/modules/consent/definitions";
import {
  completeOnboarding,
  saveAboutStep,
  saveBusinessStep,
  saveInterestsStep,
  saveProfileStep,
} from "@/modules/creator-profile/onboarding-service";
import { aboutStepSchema, businessStepSchema, profileStepSchema } from "@/modules/creator-profile/schemas";
import { getCreatorStatus } from "@/modules/creator-status/status-service";
import { signUpCreator } from "@/modules/identity/auth/auth-service";
import { purgePartnerEvents, purgeWebhookDeliveries } from "@/modules/partners/retention";
import { noRetentionHolds, processDeferredErasures, withdrawPurpose } from "@/modules/privacy";
import { applyRetention } from "@/modules/privacy/retention-purge";
import { getLatestProfessionalGraph } from "@/modules/professional-graph/graph-service";
import { researchBand, researchPeriod } from "@/modules/professional-graph/research-bands";
import { completeConnection, disconnectAccount, startConnection } from "@/modules/social-data/connection-service";
import { MockSocialDataProvider, encodeMockCode } from "@/providers/social/mock-social-data-provider";

import { authDepsFor, connectTestDb, testEmail } from "../support/db";

const { db } = connectTestDb();
const auth = authDepsFor(db);
const DAY = 86_400_000;
const def = (key: string) => currentDefinitionSeed(key)!.id;
const social = () => ({ db, social: new MockSocialDataProvider() });

async function staff(role: "ops_admin" | "super_admin", label: string) {
  const r = await signUpCreator(auth, { email: testEmail(label), password: "a long enough passphrase" });
  if (!r.ok) throw new Error("signup failed");
  await db.update(users).set({ role }).where(eq(users.id, r.user.userId));
  return r.user.userId;
}

const propose = (actorId: string, change: ChangeInput) =>
  proposeChange({ db, production: false }, { actorId, change, reason: "retention test" });

async function setRetention(setting: string, days: number) {
  const maker = await staff("super_admin", "retention.maker");
  const checker = await staff("ops_admin", "retention.checker");
  const p = await propose(maker, { action: "set_retention", setting, days });
  await approveChange({ db, production: false }, { actorId: checker, requestId: p.id });
}

/** An onboarded member with signals on and one connected Instagram account (12 monthly snapshots). */
async function connectedMember(handle: string) {
  const r = await signUpCreator(auth, { email: testEmail("retention"), password: "a long enough passphrase" });
  if (!r.ok) throw new Error("signup failed");
  const userId = r.user.userId;
  await saveAboutStep(
    db,
    userId,
    aboutStepSchema.parse({
      legalName: "Tara Rao",
      displayName: "Tara",
      city: "Pune",
      state: "Maharashtra",
      languages: ["en"],
    }),
  );
  await saveProfileStep(
    db,
    userId,
    profileStepSchema.parse({
      primaryCreatorHandle: handle,
      categories: ["beauty"],
      primaryCategory: "beauty",
      creatorSince: "2019-01",
      platforms: ["instagram"],
    }),
  );
  await saveBusinessStep(
    db,
    userId,
    businessStepSchema.parse({ legalForm: "individual", gstStatus: "not_registered" }),
  );
  await saveInterestsStep(db, userId, {
    prInterest: false,
    preferredCategories: [],
    brandInterests: [],
    travelInterest: false,
  });
  await completeOnboarding(db, userId, { consentDefinitionId: def(CONSENT_KEYS.creatorProfile) });
  const [p] = await db
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.userId, userId));
  const deps = social();
  const { authorizationUrl } = await startConnection(deps, {
    userId,
    platform: "instagram",
    redirectUri: "http://localhost/cb",
    connectionConsentId: def(CONSENT_KEYS.socialAccountConnection),
    analyticsConsentId: def(CONSENT_KEYS.professionalAnalytics),
  });
  const state = new URL(authorizationUrl, "http://x").searchParams.get("state")!;
  const r2 = await completeConnection(deps, {
    userId,
    state,
    code: encodeMockCode({ platform: "instagram", handle, nonce: "n" }),
  });
  const account = { id: r2.accountId };
  return { userId, creatorId: p!.id, accountId: account!.id, deps };
}

const snapshots = async (accountId: string) =>
  Number(
    (
      await db
        .select({ n: count() })
        .from(creatorSocialSnapshots)
        .where(eq(creatorSocialSnapshots.socialAccountId, accountId))
    )[0]!.n,
  );

afterAll(async () => {
  // Back to the defaults for any later test file.
  await db.delete(platformLimits).where(inArray(platformLimits.key, RETENTION_SETTING_KEYS));
});

describe("retention settings (super admin proposes, a second admin approves)", () => {
  it("has Aman's defaults and needs four eyes in both directions", async () => {
    const settings = await listRetentionSettings(db);
    expect(Object.fromEntries(settings.map((s) => [s.key, s.days]))).toEqual({
      retention_erasure_window_days: 30,
      retention_disconnected_snapshot_days: 0,
      retention_partner_event_days: 0,
      retention_webhook_delivery_days: 0,
    });

    const ops = await staff("ops_admin", "retention.ops");
    const sa = await staff("super_admin", "retention.sa");
    await expect(
      propose(ops, { action: "set_retention", setting: "retention_erasure_window_days", days: 7 }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      propose(sa, { action: "set_retention", setting: "retention_erasure_window_days", days: 91 }),
    ).rejects.toMatchObject({ code: "invalid" });

    // Shortening deletes sooner — still reviewed.
    const shorter = await propose(sa, { action: "set_retention", setting: "retention_erasure_window_days", days: 7 });
    expect(shorter.status).toBe("pending");
    expect(await retentionDays(db, "retention_erasure_window_days")).toBe(30);
    await expect(
      approveChange({ db, production: false }, { actorId: sa, requestId: shorter.id }),
    ).rejects.toMatchObject({ code: "self_approval" });
    await approveChange({ db, production: false }, { actorId: ops, requestId: shorter.id });
    expect(await retentionDays(db, "retention_erasure_window_days")).toBe(7);

    const longer = await propose(sa, { action: "set_retention", setting: "retention_partner_event_days", days: 400 });
    expect(longer.status).toBe("pending");
    await db.delete(platformLimits).where(inArray(platformLimits.key, RETENTION_SETTING_KEYS));
  });
});

describe("erasure window", () => {
  it("a window of 0 deletes at once; anonymised statistics carry no identifiers", async () => {
    await setRetention("retention_erasure_window_days", 0);
    const m = await connectedMember("tara.window0.test");
    const graph = await getLatestProfessionalGraph(db, m.creatorId);
    const before = await db.select().from(graphResearchStats);
    const result = await withdrawPurpose(
      { db },
      { userId: m.userId, key: CONSENT_KEYS.professionalAnalytics, source: "settings" },
    );
    expect(result.erasures).toEqual([{ scope: "professional_graph", status: "completed", holdReasons: [] }]);
    const after = await db.select().from(graphResearchStats);
    const period = researchPeriod(new Date());
    const audience = graph!.features.find((f) => f.key === "total_audience")!;
    const row = after.find(
      (r) => r.period === period && r.featureKey === "total_audience" && r.band === researchBand(audience.value),
    );
    const prior = before.find((r) => r.period === period && r.featureKey === "total_audience" && r.band === row?.band);
    expect(row!.n).toBe((prior?.n ?? 0) + 1);
    expect(Object.keys(row!).sort()).toEqual(["band", "engineVersion", "featureKey", "n", "period", "updatedAt"]);
    await db.delete(platformLimits).where(eq(platformLimits.key, "retention_erasure_window_days"));
  });

  it("Creator Status goes back to Member while signals wait for deletion; a hold met when the window ends defers it", async () => {
    const m = await connectedMember("tara.statushold.test");
    await withdrawPurpose({ db }, { userId: m.userId, key: CONSENT_KEYS.professionalAnalytics, source: "settings" });
    expect((await getCreatorStatus(db, m.creatorId)).basis).toBe("no_signals");

    const hold = { holdsFor: async () => ["credit_facility_active" as const] };
    await processDeferredErasures({ db, holds: hold, now: new Date(Date.now() + 31 * DAY) });
    const [req] = await db.select().from(dataErasureRequests).where(eq(dataErasureRequests.userId, m.userId));
    expect(req).toMatchObject({
      scope: "professional_graph",
      status: "deferred",
      holdReasons: ["credit_facility_active"],
    });
    expect(await getLatestProfessionalGraph(db, m.creatorId)).toBeNull(); // still out of use
    await processDeferredErasures({ db, holds: noRetentionHolds });
    const [done] = await db.select().from(dataErasureRequests).where(eq(dataErasureRequests.id, req!.id));
    expect(done!.status).toBe("completed");
  });
});

describe("retention purge job", () => {
  it("keeps everything with the defaults; deletes a disconnected account's metrics after the set days", async () => {
    const m = await connectedMember("tara.disconnect.test");
    await disconnectAccount(m.deps, { userId: m.userId, accountId: m.accountId });
    expect(await snapshots(m.accountId)).toBe(12);

    expect(await applyRetention({ db, now: new Date(Date.now() + 400 * DAY) })).toEqual({
      disconnected_snapshots: 0,
      webhook_deliveries: 0,
      partner_events: 0,
    });
    expect(await snapshots(m.accountId)).toBe(12);

    await setRetention("retention_disconnected_snapshot_days", 90);
    await applyRetention({ db, now: new Date(Date.now() + 30 * DAY) });
    expect(await snapshots(m.accountId)).toBe(12); // last sync is newer than 90 days
    const result = await applyRetention({ db, now: new Date(Date.now() + 91 * DAY) });
    expect(result.disconnected_snapshots).toBeGreaterThanOrEqual(12);
    expect(await snapshots(m.accountId)).toBe(0);

    // The partner-feed purges run (nothing that old here).
    await db.transaction(async (tx) => {
      expect(await purgeWebhookDeliveries(tx, { before: new Date("2000-01-01") })).toBe(0);
      expect(await purgePartnerEvents(tx, { before: new Date("2000-01-01") })).toBe(0);
    });
  });
});
