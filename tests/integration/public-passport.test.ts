import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import {
  analyticsEvents,
  auditEvents,
  brandClaimTransfers,
  brandDirectory,
  brandOrgClaims,
  brandOrgs,
  creatorSocialAccounts,
  featureSwitches,
  passportAccessCodes,
  jobs,
  passportAccessLog,
  publicPassportDrafts,
  publicPassports,
  users,
} from "@/db/schema";
import {
  brandReadiness,
  brandUnlock,
  discoverCreators,
  orgQuotaUsed,
  orgUnlocksToday,
} from "@/modules/brand-orgs/access-service";
import { listOrgClaims, requestClaim } from "@/modules/brand-orgs/claims-service";
import {
  confirmTransferEmail,
  decideTransfer,
  proposeTransfer,
  startTransfer,
} from "@/modules/brand-orgs/transfer-service";
import { deskMessage } from "@/modules/brand-orgs/desk-messages";
import { BrandOrgError } from "@/modules/brand-orgs/errors";
import { completeBrandSignup, requestBrandEmailCode } from "@/modules/brand-orgs/signup-service";
import {
  approveOrg,
  decideClaim,
  decideLogo,
  decideOrgAction,
  getOrgForReview,
  proposeOrgAction,
  runCompanyLookup,
  setOrgQuota,
  verifyOrg,
} from "@/modules/brand-orgs/review-service";
import { CONSENT_KEYS, hasValidConsent } from "@/modules/consent";
import { withdrawPurpose } from "@/modules/privacy";
import { CODE_FAILURE_LIMIT, normaliseFieldTiers } from "@/modules/public-passport/domain";
import {
  codeUnlockValid,
  createAccessCode,
  listAccessLog,
  redeemAccessCode,
  revokeAccessCode,
} from "@/modules/public-passport/codes-service";
import { PassportError } from "@/modules/public-passport/errors";
import { decideTakedown, reportPassport, takePassportOffline } from "@/modules/public-passport/moderation-service";
import { clearLockedCache, passportViewFor, resolvePassportSlug } from "@/modules/public-passport/page-service";
import { uploadPassportPhoto, removePassportPhoto } from "@/modules/public-passport/photo-service";
import {
  discardDraft,
  ensurePassport,
  getSharingState,
  publishDraft,
  publishPassport,
  setSlug,
  setUnlockAudience,
  unpublishOwnPassport,
  updateBio,
  updateFieldTiers,
  updatePageContent,
  updateToggles,
} from "@/modules/public-passport/settings-service";
import { MockDocumentStorageProvider } from "@/providers/document-storage/mock-document-storage-provider";
import { MockFileScanProvider } from "@/providers/file-scan/mock-file-scan-provider";
import { MockNotificationProvider } from "@/providers/notification/mock-notification-provider";
import { MOCK_OTP_CODE } from "@/providers/notification/mock-notification-provider";

import { authDepsFor, connectTestDb } from "../support/db";
import { completedMember, consentDef, staffUser } from "../support/members";

const { db } = connectTestDb();
const PUBLIC = consentDef(CONSENT_KEYS.publicPassport);
const UNLOCK = consentDef(CONSENT_KEYS.passportUnlock);
const notifications = new MockNotificationProvider();
let seq = 0;

/** A completed member whose declared Instagram account is connected (verified). */
async function verifiedMember() {
  const m = await completedMember(db);
  await db
    .update(creatorSocialAccounts)
    .set({ connectionStatus: "connected", connectedAt: new Date() })
    .where(eq(creatorSocialAccounts.creatorId, m.creatorId));
  return m;
}

async function published(opts: { unlock?: "code_holders_only" | "code_holders_and_verified_brands" } = {}) {
  const m = await verifiedMember();
  const slug = `pp-${Date.now().toString(36)}-${++seq}`;
  await publishPassport(db, { userId: m.userId, slug, consentDefinitionId: PUBLIC, source: "settings" });
  if (opts.unlock)
    await setUnlockAudience(db, {
      userId: m.userId,
      audience: opts.unlock,
      discoverable: false,
      consentDefinitionId: UNLOCK,
      source: "settings",
    });
  const passport = await ensurePassport(db, m.userId);
  return { ...m, slug, passport };
}

async function verifiedOrg(opts: { domain?: string } = {}) {
  const domain = opts.domain ?? `org${Date.now().toString(36)}${++seq}.example`;
  const { challengeId } = await requestBrandEmailCode({ db, notifications }, { email: `owner@${domain}` });
  const cin = `U74999ZZ2020PTC${String(100000 + Math.floor(Math.random() * 899999))}`;
  const r = await completeBrandSignup(
    { auth: authDepsFor(db) },
    {
      challengeId,
      code: MOCK_OTP_CODE,
      password: "Str0ng!passphrase",
      legalName: `Lumen Test ${seq} Private Limited`,
      orgType: "brand",
      website: `https://${domain}`,
      identifierType: "cin",
      identifierValue: cin,
      gstin: undefined,
      acceptTerms: true,
    },
  );
  const a = await staffUser(db, "partnerships_admin");
  const b = await staffUser(db, "partnerships_admin");
  await runCompanyLookup(db, { staffId: a, orgId: r.orgId, production: false });
  // The mock register returns a different name, so the check needs a note.
  await verifyOrg(db, {
    staffId: a,
    orgId: r.orgId,
    note: "Trading name differs from the registered name; website and email domain match.",
  });
  await approveOrg(db, { staffId: b, orgId: r.orgId });
  return { ...r, staffA: a, staffB: b };
}

describe("publishing (Stage 19)", () => {
  it("needs a connected account and its own consent, then serves the page", async () => {
    const m = await completedMember(db);
    await expect(
      publishPassport(db, { userId: m.userId, slug: `pp-x${++seq}`, consentDefinitionId: PUBLIC, source: "settings" }),
    ).rejects.toMatchObject({ code: "not_eligible" });
    await db
      .update(creatorSocialAccounts)
      .set({ connectionStatus: "connected", connectedAt: new Date() })
      .where(eq(creatorSocialAccounts.creatorId, m.creatorId));
    await expect(
      publishPassport(db, { userId: m.userId, slug: `pp-y${++seq}`, source: "settings" }),
    ).rejects.toMatchObject({ code: "consent_required" });
    expect(await hasValidConsent(db, m.userId, CONSENT_KEYS.publicPassport)).toBe(false);

    const slug = `pp-z${++seq}`;
    await publishPassport(db, { userId: m.userId, slug, consentDefinitionId: PUBLIC, source: "settings" });
    const r = await resolvePassportSlug(db, slug);
    expect(r.kind).toBe("live");
    // Unlocking is a separate consent, not granted by publishing.
    expect(await hasValidConsent(db, m.userId, CONSENT_KEYS.passportUnlock)).toBe(false);
  });

  it("refuses reserved and taken links; a changed link forwards for 30 days", async () => {
    const a = await published();
    const b = await verifiedMember();
    await expect(setSlug(db, { userId: b.userId, slug: "admin" })).rejects.toBeInstanceOf(PassportError);
    await expect(setSlug(db, { userId: b.userId, slug: a.slug })).rejects.toMatchObject({ code: "slug_taken" });
    const next = `${a.slug}-new`;
    await setSlug(db, { userId: a.userId, slug: next });
    expect(await resolvePassportSlug(db, a.slug)).toEqual({ kind: "redirect", slug: next });
    expect((await resolvePassportSlug(db, a.slug, new Date(Date.now() + 31 * 86_400_000))).kind).toBe("gone");
    // The old link stays reserved for its owner while it forwards.
    await expect(setSlug(db, { userId: b.userId, slug: a.slug })).rejects.toMatchObject({ code: "slug_taken" });
  });

  it("unknown and offline links answer the same way", async () => {
    expect((await resolvePassportSlug(db, "no-such-passport-anywhere")).kind).toBe("gone");
    const p = await published();
    const staff = await staffUser(db, "partnerships_admin");
    await takePassportOffline(db, { staffId: staff, passportId: p.passport.id, reason: "impersonation" });
    expect((await resolvePassportSlug(db, p.slug)).kind).toBe("gone");
  });

  it("locked views never carry locked values; changes bump the cache version", async () => {
    const p = await published();
    await updateFieldTiers(db, { userId: p.userId, tiers: { handles: "unlocked" } });
    const fresh = await ensurePassport(db, p.userId);
    expect(fresh.cacheVersion).toBeGreaterThan(p.passport.cacheVersion);
    clearLockedCache();
    const locked = await passportViewFor(db, fresh, "locked");
    expect(JSON.stringify(locked)).not.toContain(p.handle);
    const unlocked = await passportViewFor(db, fresh, "unlocked");
    expect(JSON.stringify(unlocked)).toContain(p.handle);
  });
});

describe("sharing drafts (live page + one draft, no history)", () => {
  const draftOf = async (passportId: string) =>
    (await db.select().from(publicPassportDrafts).where(eq(publicPassportDrafts.passportId, passportId)))[0] ?? null;
  const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ++seq % 250, 1, 2, 3]);
  const photoDeps = {
    db,
    storage: new MockDocumentStorageProvider(),
    scanner: new MockFileScanProvider(),
    storageKey: "mock",
  };
  const purgesFor = async (key: string) =>
    (await db.select().from(jobs).where(eq(jobs.type, "public_passport_purge"))).filter((j) => j.payload.key === key)
      .length;

  it("showing more waits for Publish changes; hiding applies to the live page at once", async () => {
    const p = await published();
    const outcome = await updatePageContent(db, {
      userId: p.userId,
      tiers: { city: "public", handles: "unlocked" },
    });
    expect(outcome).toBe("live_and_draft");
    const row = await ensurePassport(db, p.userId);
    expect(row.fieldTiers).toMatchObject({ handles: "unlocked", city: "hidden" });
    expect(row.cacheVersion).toBeGreaterThan(p.passport.cacheVersion);
    expect((await draftOf(row.id))?.fieldTiers).toMatchObject({ handles: "unlocked", city: "public" });
    clearLockedCache();
    expect(JSON.stringify(await passportViewFor(db, row, "locked"))).not.toContain(p.handle);

    const state = await getSharingState(db, p.userId);
    expect(state.tiers.city).toBe("public"); // the editor shows the draft
    expect(state.content.differences?.fields).toEqual(["city"]);

    await publishDraft(db, { userId: p.userId });
    const after = await ensurePassport(db, p.userId);
    expect(after.fieldTiers).toMatchObject({ city: "public", handles: "unlocked" });
    expect(after.cacheVersion).toBeGreaterThan(row.cacheVersion);
    expect(await draftOf(row.id)).toBeNull();
    await expect(publishDraft(db, { userId: p.userId })).rejects.toMatchObject({ code: "wrong_state" });
  });

  it("a draft that ends up matching the live page disappears; drafting alone never touches the cache", async () => {
    const p = await published();
    expect(await updateBio(db, { userId: p.userId, bio: "Travel stories from small towns." })).toBe("draft");
    const row = await ensurePassport(db, p.userId);
    expect(row.bio).toBeNull();
    expect(row.cacheVersion).toBe(p.passport.cacheVersion);
    expect(await updateBio(db, { userId: p.userId, bio: null })).toBe("unchanged");
    expect(await draftOf(row.id)).toBeNull();

    await updateBio(db, { userId: p.userId, bio: "Hello" });
    await publishDraft(db, { userId: p.userId });
    expect(await updateBio(db, { userId: p.userId, bio: null })).toBe("live");
    expect((await ensurePassport(db, p.userId)).bio).toBeNull();
    // Turning private totals ON waits; search indexing is not drafted.
    expect(await updateToggles(db, { userId: p.userId, includePrivateInTotals: true, indexable: true })).toBe("draft");
    const toggled = await ensurePassport(db, p.userId);
    expect(toggled.includePrivateInTotals).toBe(false);
    expect(toggled.indexable).toBe(true);
  });

  it("discard throws the draft away; going offline folds it in; offline edits save straight away", async () => {
    const p = await published();
    await updatePageContent(db, { userId: p.userId, tiers: { city: "public" } });
    expect(await discardDraft(db, { userId: p.userId })).toBe(true);
    expect(normaliseFieldTiers((await ensurePassport(db, p.userId)).fieldTiers).city).toBe("hidden");
    expect(await discardDraft(db, { userId: p.userId })).toBe(false);

    await updatePageContent(db, { userId: p.userId, tiers: { city: "public" } });
    await unpublishOwnPassport(db, p.userId);
    const offline = await ensurePassport(db, p.userId);
    expect(offline.status).toBe("unpublished");
    expect(offline.fieldTiers).toMatchObject({ city: "public" });
    expect(await draftOf(offline.id)).toBeNull();

    expect(await updatePageContent(db, { userId: p.userId, tiers: { city: "unlocked" } })).toBe("saved");
    expect((await ensurePassport(db, p.userId)).fieldTiers).toMatchObject({ city: "unlocked" });
    expect(await draftOf(offline.id)).toBeNull();
    await expect(publishDraft(db, { userId: p.userId })).rejects.toMatchObject({ code: "wrong_state" });
  });

  it("a new photo waits in the draft; replaced and discarded photos are purged", async () => {
    const p = await published();
    expect(await uploadPassportPhoto(photoDeps, { userId: p.userId, bytes: png(), declaredType: "image/png" })).toBe(
      "draft",
    );
    expect((await ensurePassport(db, p.userId)).photoKey).toBeNull();
    await publishDraft(db, { userId: p.userId });
    const first = (await ensurePassport(db, p.userId)).photoKey!;
    expect(first).toMatch(/^pp\//);

    expect(await uploadPassportPhoto(photoDeps, { userId: p.userId, bytes: png(), declaredType: "image/png" })).toBe(
      "draft",
    );
    const draft = await draftOf(p.passport.id);
    expect(draft?.photoChanged).toBe(true);
    expect((await ensurePassport(db, p.userId)).photoKey).toBe(first);
    await discardDraft(db, { userId: p.userId });
    expect(await purgesFor(draft!.photoKey!)).toBe(1);
    expect(await purgesFor(first)).toBe(0);

    expect(await removePassportPhoto(db, p.userId)).toBe("live");
    expect((await ensurePassport(db, p.userId)).photoKey).toBeNull();
    expect(await purgesFor(first)).toBe(1);
  });

  it("withdrawing public_passport erases a pending draft with the rest of the page content", async () => {
    const p = await published();
    await uploadPassportPhoto(photoDeps, { userId: p.userId, bytes: png(), declaredType: "image/png" });
    await publishDraft(db, { userId: p.userId });
    await updatePageContent(db, { userId: p.userId, bio: "Not live yet", tiers: { city: "public" } });
    await uploadPassportPhoto(photoDeps, { userId: p.userId, bytes: png(), declaredType: "image/png" });
    const draft = await draftOf(p.passport.id);
    expect(draft?.bio).toBe("Not live yet");
    await withdrawPurpose({ db }, { userId: p.userId, key: CONSENT_KEYS.publicPassport, source: "settings" });
    const row = await ensurePassport(db, p.userId);
    expect(await draftOf(row.id)).toBeNull();
    expect(row.bio).toBeNull();
    expect(row.photoKey).toBeNull();
    expect(await purgesFor(draft!.photoKey!)).toBe(1);
  });
});

describe("access codes", () => {
  it("need the unlock consent; redeem once, log a pseudonymous entry, then revoke", async () => {
    const p = await published();
    await expect(createAccessCode(db, { userId: p.userId, label: "Agency", expiresInDays: 30 })).rejects.toMatchObject({
      code: "consent_required",
    });
    await setUnlockAudience(db, {
      userId: p.userId,
      audience: "code_holders_only",
      discoverable: false,
      consentDefinitionId: UNLOCK,
      source: "settings",
    });
    const c = await createAccessCode(db, { userId: p.userId, label: "Agency pitch", expiresInDays: 30, maxUses: 2 });
    const [stored] = await db.select().from(passportAccessCodes).where(eq(passportAccessCodes.id, c.id));
    expect(JSON.stringify(stored)).not.toContain(c.code);

    const r = await redeemAccessCode(db, {
      passportId: p.passport.id,
      code: c.display.toLowerCase(),
      viewerName: "Asha",
      viewerCompany: "Lumen",
      ipPseudonym: "ip1:" + "a".repeat(32),
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(
      await codeUnlockValid(db, { passportId: p.passport.id, userId: p.userId, codeId: r.codeId, now: new Date() }),
    ).toBe(true);
    const log = await listAccessLog(db, p.userId);
    expect(log[0]).toMatchObject({
      kind: "code",
      codeLabel: "Agency pitch",
      viewerName: "Asha",
      viewerCompany: "Lumen",
    });
    expect(log[0]!.hour).toBeGreaterThanOrEqual(0);

    // Max uses.
    expect((await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, ipPseudonym: null })).ok).toBe(true);
    expect(await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, ipPseudonym: null })).toEqual({
      ok: false,
      reason: "expired",
    });

    const c2 = await createAccessCode(db, { userId: p.userId, label: "Second", expiresInDays: 7 });
    const r2 = await redeemAccessCode(db, { passportId: p.passport.id, code: c2.code, ipPseudonym: null });
    await revokeAccessCode(db, { userId: p.userId, codeId: c2.id });
    if (r2.ok)
      expect(
        await codeUnlockValid(db, { passportId: p.passport.id, userId: p.userId, codeId: r2.codeId, now: new Date() }),
      ).toBe(false);
  });

  it("expires codes, and a code from another passport does nothing", async () => {
    const p = await published({ unlock: "code_holders_only" });
    const q = await published({ unlock: "code_holders_only" });
    const c = await createAccessCode(db, { userId: p.userId, label: "Week", expiresInDays: 7 });
    expect((await redeemAccessCode(db, { passportId: q.passport.id, code: c.code, ipPseudonym: null })).ok).toBe(false);
    expect(
      await redeemAccessCode(db, {
        passportId: p.passport.id,
        code: c.code,
        ipPseudonym: null,
        now: new Date(Date.now() + 8 * 86_400_000),
      }),
    ).toEqual({ ok: false, reason: "expired" });
  });

  it("tells the creator about a burst of wrong codes, without blocking real code holders", async () => {
    const p = await published({ unlock: "code_holders_only" });
    const c = await createAccessCode(db, { userId: p.userId, label: "Real", expiresInDays: 7 });
    for (let i = 0; i < CODE_FAILURE_LIMIT; i++)
      expect(
        await redeemAccessCode(db, { passportId: p.passport.id, code: "AAAA-BBBB-CCCC-DDDD", ipPseudonym: null }),
      ).toEqual({ ok: false, reason: "wrong" });
    const log = await listAccessLog(db, p.userId);
    expect(log.filter((l) => l.kind === "lockout")).toHaveLength(1);
    // More wrong codes in the same window don't notify again; a real code still works.
    await redeemAccessCode(db, { passportId: p.passport.id, code: "AAAA-BBBB-CCCC-DDDE", ipPseudonym: null });
    expect((await listAccessLog(db, p.userId)).filter((l) => l.kind === "lockout")).toHaveLength(1);
    expect((await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, ipPseudonym: null })).ok).toBe(true);
  });

  it("an organisation-scoped code works only for that organisation", async () => {
    const p = await published({ unlock: "code_holders_only" });
    const org = await verifiedOrg();
    const c = await createAccessCode(db, { userId: p.userId, label: "For Lumen", expiresInDays: 7, orgId: org.orgId });
    expect((await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, ipPseudonym: null })).ok).toBe(false);
    const r = await redeemAccessCode(db, {
      passportId: p.passport.id,
      code: c.code,
      viewerOrgId: org.orgId,
      ipPseudonym: null,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const check = (viewerOrgId: string | null) =>
      codeUnlockValid(db, {
        passportId: p.passport.id,
        userId: p.userId,
        codeId: r.codeId,
        now: new Date(),
        viewerOrgId,
      });
    expect(await check(org.orgId)).toBe(true);
    expect(await check(null)).toBe(false);
    // Holding a scoped code isn't a brand unlock: the creator's audience is still code holders only.
    await expect(
      brandUnlock(db, { userId: org.userId, passportId: p.passport.id, ipPseudonym: null }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    // Suspending the organisation ends access through the code too.
    await proposeOrgAction(db, { staffId: org.staffA, orgId: org.orgId, action: "suspend", reason: "terms_breach" });
    await decideOrgAction(db, { staffId: org.staffB, orgId: org.orgId, approve: true });
    expect(await check(org.orgId)).toBe(false);
  });
});

describe("withdrawals", () => {
  it("public_passport → gone at once, indexing off, codes revoked (re-publishing doesn't bring them back)", async () => {
    const p = await published({ unlock: "code_holders_only" });
    const c = await createAccessCode(db, { userId: p.userId, label: "Any", expiresInDays: 7 });
    await withdrawPurpose({ db }, { userId: p.userId, key: CONSENT_KEYS.publicPassport, source: "settings" });
    expect((await resolvePassportSlug(db, p.slug)).kind).toBe("gone");
    const row = await ensurePassport(db, p.userId);
    expect(row.status).toBe("unpublished");
    expect(row.indexable).toBe(false);
    expect((await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, ipPseudonym: null })).ok).toBe(false);
    const [code] = await db.select().from(passportAccessCodes).where(eq(passportAccessCodes.id, c.id));
    expect(code!.revokedAt).not.toBeNull();
  });

  it("passport_unlock → codes revoked, brands lose access, the access log is kept", async () => {
    const p = await published({ unlock: "code_holders_and_verified_brands" });
    const c = await createAccessCode(db, { userId: p.userId, label: "Keep log", expiresInDays: 7 });
    expect((await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, ipPseudonym: null })).ok).toBe(true);
    await withdrawPurpose({ db }, { userId: p.userId, key: CONSENT_KEYS.passportUnlock, source: "settings" });
    const [code] = await db.select().from(passportAccessCodes).where(eq(passportAccessCodes.id, c.id));
    expect(code!.revokedAt).not.toBeNull();
    const row = await ensurePassport(db, p.userId);
    expect(row.audience).toBe("code_holders_only");
    expect((await listAccessLog(db, p.userId)).length).toBeGreaterThan(0);
    // The public page itself stays up.
    expect((await resolvePassportSlug(db, p.slug)).kind).toBe("live");
  });
});

describe("brand organisations", () => {
  it("refuses free-mail sign-ups and never stores, logs or audits a GSTIN", async () => {
    await expect(requestBrandEmailCode({ db, notifications }, { email: "someone@gmail.com" })).rejects.toMatchObject({
      code: "free_mail",
    });
    const domain = `gst${Date.now().toString(36)}.example`;
    const { challengeId } = await requestBrandEmailCode({ db, notifications }, { email: `owner@${domain}` });
    const gstin = "08AAPCA1234B1Z9";
    const r = await completeBrandSignup(
      { auth: authDepsFor(db) },
      {
        challengeId,
        code: MOCK_OTP_CODE,
        password: "Str0ng!passphrase",
        legalName: "Gst Test Private Limited",
        orgType: "agency",
        website: `https://${domain}`,
        identifierType: "llpin",
        identifierValue: `AA${String.fromCharCode(65 + (seq % 26))}-${String(1000 + (++seq % 8999))}`,
        gstin,
        acceptTerms: true,
      },
    );
    const [org] = await db.select().from(brandOrgs).where(eq(brandOrgs.id, r.orgId));
    expect(JSON.stringify(org)).not.toContain(gstin);
    expect(org!.gstinFingerprint).toMatch(/^g1:/);
    expect(org!.gstinStateCode).toBe("08");
    const audits = await db
      .select({ m: auditEvents.metadata })
      .from(auditEvents)
      .where(eq(auditEvents.entityId, r.orgId));
    expect(JSON.stringify(audits)).not.toContain(gstin);
    const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, r.userId));
    expect(u!.role).toBe("brand_member");
  });

  it("four eyes: the checker can't approve, and a lookup comes first", async () => {
    const domain = `four${Date.now().toString(36)}.example`;
    const { challengeId } = await requestBrandEmailCode({ db, notifications }, { email: `owner@${domain}` });
    const r = await completeBrandSignup(
      { auth: authDepsFor(db) },
      {
        challengeId,
        code: MOCK_OTP_CODE,
        password: "Str0ng!passphrase",
        legalName: "Four Eyes Private Limited",
        orgType: "brand",
        website: `https://${domain}`,
        identifierType: "cin",
        identifierValue: `U74999ZZ2021PTC${String(100000 + ++seq)}`,
        gstin: undefined,
        acceptTerms: true,
      },
    );
    const a = await staffUser(db, "partnerships_admin");
    await expect(verifyOrg(db, { staffId: a, orgId: r.orgId })).rejects.toBeInstanceOf(BrandOrgError);
    await runCompanyLookup(db, { staffId: a, orgId: r.orgId, production: false });
    // A register name that doesn't match needs a note — and the note can't carry identifiers.
    await expect(verifyOrg(db, { staffId: a, orgId: r.orgId })).rejects.toMatchObject({
      detail: "mismatch_note_required",
    });
    await expect(
      verifyOrg(db, { staffId: a, orgId: r.orgId, note: "Call the founder on 9876543210 to confirm." }),
    ).rejects.toMatchObject({ detail: "note_restricted" });
    await verifyOrg(db, {
      staffId: a,
      orgId: r.orgId,
      note: "Trading name differs from the registered name; website and email domain match.",
    });
    const review = await getOrgForReview(db, r.orgId);
    expect(review!.reviews.find((v) => v.action === "verify")?.note).toContain("Trading name");
    await expect(approveOrg(db, { staffId: a, orgId: r.orgId })).rejects.toMatchObject({ code: "four_eyes" });
    await expect(
      db.update(brandOrgs).set({ status: "verified", approvedBy: a }).where(eq(brandOrgs.id, r.orgId)),
    ).rejects.toThrow();
  });

  it("unlocks only where the creator allowed verified brands, within the daily quota, logged with the org", async () => {
    const org = await verifiedOrg();
    const closed = await published({ unlock: "code_holders_only" });
    await expect(
      brandUnlock(db, { userId: org.userId, passportId: closed.passport.id, ipPseudonym: null }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const open = await published({ unlock: "code_holders_and_verified_brands" });
    expect(await brandUnlock(db, { userId: org.userId, passportId: open.passport.id, ipPseudonym: null })).toEqual({
      alreadyUnlocked: false,
    });
    expect(await brandUnlock(db, { userId: org.userId, passportId: open.passport.id, ipPseudonym: null })).toEqual({
      alreadyUnlocked: true,
    });
    expect(await orgUnlocksToday(db, org.orgId, new Date())).toBe(1);
    const log = await listAccessLog(db, open.userId);
    expect(log[0]).toMatchObject({ kind: "brand", orgVerified: true });
    expect(log[0]!.orgName).toContain("Lumen Test");

    expect(await orgQuotaUsed(db, org.orgId, new Date())).toBe(false);
    await setOrgQuota(db, { staffId: org.staffA, orgId: org.orgId, quota: 1 });
    expect(await orgQuotaUsed(db, org.orgId, new Date())).toBe(true);
    await expect(setOrgQuota(db, { staffId: org.staffA, orgId: org.orgId, quota: 10_000 })).rejects.toMatchObject({
      code: "invalid",
      detail: "quota_range",
    });
    const another = await published({ unlock: "code_holders_and_verified_brands" });
    await expect(
      brandUnlock(db, { userId: org.userId, passportId: another.passport.id, ipPseudonym: null }),
    ).rejects.toMatchObject({ code: "quota_exceeded" });
  });

  it("a suspended organisation can't unlock (suspension is four eyes)", async () => {
    const org = await verifiedOrg();
    const p = await published({ unlock: "code_holders_and_verified_brands" });
    await proposeOrgAction(db, { staffId: org.staffA, orgId: org.orgId, action: "suspend", reason: "terms_breach" });
    await expect(decideOrgAction(db, { staffId: org.staffA, orgId: org.orgId, approve: true })).rejects.toMatchObject({
      code: "four_eyes",
    });
    await decideOrgAction(db, { staffId: org.staffB, orgId: org.orgId, approve: true });
    expect(await brandReadiness(db, org.userId)).toEqual({ ok: false, reason: "suspended" });
    await expect(
      brandUnlock(db, { userId: org.userId, passportId: p.passport.id, ipPseudonym: null }),
    ).rejects.toMatchObject({ code: "not_verified", message: expect.stringContaining("suspended") });
  });

  it("discovery is off by default and, when on, returns the public tier of discoverable passports only", async () => {
    const org = await verifiedOrg();
    await expect(discoverCreators(db, { userId: org.userId, filters: {} })).rejects.toMatchObject({
      code: "feature_off",
    });
    const p = await published({ unlock: "code_holders_and_verified_brands" });
    await setUnlockAudience(db, {
      userId: p.userId,
      audience: "code_holders_and_verified_brands",
      discoverable: true,
      source: "settings",
    });
    await db
      .insert(featureSwitches)
      .values({ key: "brand_discovery", enabled: true })
      .onConflictDoUpdate({ target: featureSwitches.key, set: { enabled: true } });
    try {
      const results = await discoverCreators(db, { userId: org.userId, filters: {} });
      const mine = results.find((r) => r.slug === p.slug);
      expect(mine).toBeDefined();
      expect(mine!.view.access).toBe("locked");
    } finally {
      await db.update(featureSwitches).set({ enabled: false }).where(eq(featureSwitches.key, "brand_discovery"));
    }
  });
});

describe("brand claims and logos", () => {
  async function directoryBrand() {
    const [d] = await db
      .insert(brandDirectory)
      .values({ canonicalName: `Claimable ${Date.now().toString(36)} ${++seq}`, industryCode: "beauty_personal_care" })
      .returning({ id: brandDirectory.id });
    return d!.id;
  }
  async function claimOf(orgId: string) {
    const [c] = await db.select().from(brandOrgClaims).where(eq(brandOrgClaims.orgId, orgId));
    return c!;
  }

  it("a brand another organisation holds can't be checked or approved, and the desk sees who holds it", async () => {
    const directoryId = await directoryBrand();
    const holder = await verifiedOrg();
    await requestClaim(db, { userId: holder.userId, directoryId });
    const held = await claimOf(holder.orgId);
    await decideClaim(db, { staffId: holder.staffA, claimId: held.id, step: "verify" });
    await decideClaim(db, { staffId: holder.staffB, claimId: held.id, step: "approve" });

    const second = await verifiedOrg();
    await requestClaim(db, { userId: second.userId, directoryId });
    const c = await claimOf(second.orgId);
    const review = await getOrgForReview(db, second.orgId);
    expect(review!.claims[0]!.heldBy).toContain("Lumen Test");
    await expect(decideClaim(db, { staffId: second.staffA, claimId: c.id, step: "verify" })).rejects.toMatchObject({
      code: "wrong_state",
      detail: "brand_held",
    });
    // A claim checked before the brand was taken still can't be approved.
    await db
      .update(brandOrgClaims)
      .set({ status: "verified", verifiedBy: second.staffA })
      .where(eq(brandOrgClaims.id, c.id));
    await expect(decideClaim(db, { staffId: second.staffB, claimId: c.id, step: "approve" })).rejects.toMatchObject({
      detail: "brand_held",
    });
    // Rejecting stays possible, and then nothing is shown as held.
    await decideClaim(db, { staffId: second.staffB, claimId: c.id, step: "reject", reason: "other" });
    expect((await getOrgForReview(db, second.orgId))!.claims[0]!.heldBy).toBeNull();
  });

  it("moves a held brand only after an email at the brand's domain is confirmed and two admins agree", async () => {
    const directoryId = await directoryBrand();
    const holder = await verifiedOrg();
    await requestClaim(db, { userId: holder.userId, directoryId });
    const held = await claimOf(holder.orgId);
    await decideClaim(db, { staffId: holder.staffA, claimId: held.id, step: "verify" });
    await decideClaim(db, { staffId: holder.staffB, claimId: held.id, step: "approve" });
    const logoKey = `lg/${"b".repeat(32)}`;
    await db
      .update(brandOrgClaims)
      .set({
        logoKey,
        logoMime: "image/png",
        logoProvider: "mock",
        logoScan: "clean",
        logoStatus: "pending",
        logoLicenceAcceptedBy: holder.userId,
        logoLicenceAcceptedAt: new Date(),
      })
      .where(eq(brandOrgClaims.id, held.id));

    const claimant = await verifiedOrg();
    await requestClaim(db, { userId: claimant.userId, directoryId });
    const c = await claimOf(claimant.orgId);
    const mine = await listOrgClaims(db, claimant.orgId);
    expect(mine[0]).toMatchObject({ heldElsewhere: true });
    expect(JSON.stringify(mine)).not.toContain("Lumen Test"); // never names the holder

    await expect(
      startTransfer({ db, notifications }, { userId: claimant.userId, claimId: c.id, email: "someone@gmail.com" }),
    ).rejects.toMatchObject({ code: "free_mail" });
    const { transferId, mockCode } = await startTransfer(
      { db, notifications },
      { userId: claimant.userId, claimId: c.id, email: "Brand.Lead@Claimable.example" },
    );
    expect(mockCode).toBe(MOCK_OTP_CODE);
    await expect(
      confirmTransferEmail(db, { userId: claimant.userId, transferId, code: "000000" }),
    ).rejects.toMatchObject({ code: "code_invalid" });
    // Not proposable before the email is confirmed.
    await expect(proposeTransfer(db, { staffId: claimant.staffA, transferId })).rejects.toMatchObject({
      detail: "transfer_email_first",
    });
    await confirmTransferEmail(db, { userId: claimant.userId, transferId, code: MOCK_OTP_CODE });

    await proposeTransfer(db, { staffId: claimant.staffA, transferId });
    await expect(decideTransfer(db, { staffId: claimant.staffA, transferId, approve: true })).rejects.toMatchObject({
      code: "four_eyes",
    });
    await decideTransfer(db, { staffId: claimant.staffB, transferId, approve: true });

    const [oldClaim] = await db.select().from(brandOrgClaims).where(eq(brandOrgClaims.id, held.id));
    expect(oldClaim).toMatchObject({ status: "transferred", logoKey: null, logoStatus: null });
    const [newClaim] = await db.select().from(brandOrgClaims).where(eq(brandOrgClaims.id, c.id));
    expect(newClaim).toMatchObject({ status: "approved", verifiedBy: claimant.staffA, approvedBy: claimant.staffB });
    const purges = (await db.select().from(jobs).where(eq(jobs.type, "public_passport_purge"))).filter(
      (j) => j.payload.key === logoKey,
    );
    expect(purges).toHaveLength(1);
    const [t] = await db.select().from(brandClaimTransfers).where(eq(brandClaimTransfers.id, transferId));
    expect(t).toMatchObject({ status: "approved", email: "brand.lead@claimable.example" });
    expect((await getOrgForReview(db, holder.orgId))!.reviews.map((r) => r.action)).toContain("transferred_away");
  });

  it("a logo is approved only after its claim, with a message the desk can name", async () => {
    const directoryId = await directoryBrand();
    const org = await verifiedOrg();
    await requestClaim(db, { userId: org.userId, directoryId });
    const c = await claimOf(org.orgId);
    await db
      .update(brandOrgClaims)
      .set({
        logoKey: `lg/${"a".repeat(32)}`,
        logoMime: "image/png",
        logoProvider: "mock",
        logoScan: "clean",
        logoStatus: "verified",
        logoVerifiedBy: org.staffA,
        logoLicenceAcceptedBy: org.userId,
        logoLicenceAcceptedAt: new Date(),
      })
      .where(eq(brandOrgClaims.id, c.id));
    const refusal = decideLogo(db, { staffId: org.staffB, claimId: c.id, step: "approve" });
    await expect(refusal).rejects.toMatchObject({ code: "wrong_state", detail: "claim_not_approved" });
    expect(deskMessage("claim_not_approved")).toMatch(/claim before its logo/);
  });

  it("the desk only shows its own fixed messages for a key in the URL", () => {
    expect(deskMessage("brand_held")).toMatch(/already holds this brand/);
    expect(deskMessage("constructor")).toBeUndefined();
    expect(deskMessage("<script>")).toBeUndefined();
    expect(deskMessage(undefined)).toBeUndefined();
  });
});

describe("moderation", () => {
  it("reports carry ids only; making a takedown permanent needs a second admin", async () => {
    const p = await published();
    await reportPassport(db, { passportId: p.passport.id, reason: "impersonation" });
    const a = await staffUser(db, "partnerships_admin");
    const b = await staffUser(db, "partnerships_admin");
    await takePassportOffline(db, { staffId: a, passportId: p.passport.id, reason: "impersonation" });
    const [t] = await db.execute<{ id: string }>(
      sql`select id from passport_takedowns where passport_id = ${p.passport.id}`,
    );
    await decideTakedown(db, { staffId: a, takedownId: t!.id, step: "propose_permanent" });
    await expect(
      decideTakedown(db, { staffId: a, takedownId: t!.id, step: "approve_permanent" }),
    ).rejects.toMatchObject({ code: "four_eyes" });
    await decideTakedown(db, { staffId: b, takedownId: t!.id, step: "approve_permanent" });
    expect((await resolvePassportSlug(db, p.slug)).kind).toBe("gone");
  });
});

describe("analytics", () => {
  it("records publish and unlock events without personal data", async () => {
    const p = await published({ unlock: "code_holders_only" });
    const c = await createAccessCode(db, { userId: p.userId, label: "Events", expiresInDays: 7 });
    await redeemAccessCode(db, { passportId: p.passport.id, code: c.code, viewerName: "Asha Rao", ipPseudonym: null });
    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(sql`${analyticsEvents.event} like 'passport_%'`);
    const events = new Set(rows.map((r) => r.event));
    for (const e of ["passport_published", "passport_code_created", "passport_unlock_attempted"])
      expect(events).toContain(e);
    expect(JSON.stringify(rows)).not.toContain("Asha");
    expect(JSON.stringify(rows)).not.toContain(p.slug);
  });
});

// Keep the brand-unlock log table referenced so a rename shows up here.
void passportAccessLog;
void publicPassports;
