import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";

import { and, count, desc, eq, gt, inArray, ne } from "drizzle-orm";

import type { Database } from "@/db/create-db";
import { brandClaimTransfers, brandEmailChallenges, brandOrgClaims, brandOrgReviews, brandOrgs } from "@/db/schema";
import type { DbExecutor } from "@/db/types";
import { callProvider, recordAuditEvent } from "@/modules/audit";
import { sha256Hex } from "@/modules/identity/auth/tokens";
import { enqueueJob } from "@/modules/jobs";
import { MOCK_OTP_CODE } from "@/providers/notification/mock-notification-provider";
import type { NotificationProvider } from "@/providers/notification/types";

import {
  EMAIL_OTP_MAX_ATTEMPTS,
  EMAIL_OTP_TTL_MINUTES,
  OPEN_TRANSFER_STATUSES,
  ORG_REASON_CODES,
  emailDomain,
  isFreeMailDomain,
  type ReviewAction,
} from "./domain";
import { DESK_MESSAGES, type DeskMessageKey } from "./desk-messages";
import { BrandOrgError, type BrandOrgErrorCode } from "./errors";
import { getMembership } from "./org-service";

/**
 * Moving a brand that another organisation holds (Aman, Dec 2026).
 *
 * 1. The claiming organisation's owner enters an email address at the brand's official domain and confirms it with a
 *    one-time code — proof that someone at the brand is involved.
 * 2. One partnerships admin proposes the move; a different admin approves it (four eyes, also a DB CHECK).
 * 3. On approval the holder's claim becomes `transferred` (its logo is removed and the object deleted by a job) and
 *    the claimant's claim is approved, with the proposer as checker and the approver as approver.
 *
 * The claimant never learns who holds the brand; the desk sees both organisations. Codes are hashed; the email is
 * kept with the request for the audit trail and shown to staff only.
 */

const MAX_SENDS_PER_HOUR = 5;
const codeHash = (challengeId: string, code: string) => sha256Hex(`brand-transfer:${challengeId}:${code}`);

function deskError(code: BrandOrgErrorCode, key: DeskMessageKey) {
  return new BrandOrgError(code, DESK_MESSAGES[key], key);
}

async function ownerOfVerifiedOrg(db: DbExecutor, userId: string) {
  const m = await getMembership(db, userId);
  if (!m) throw new BrandOrgError("forbidden");
  if (m.orgStatus !== "verified")
    throw new BrandOrgError("not_verified", "Your organisation needs to be verified first.");
  if (m.orgRole !== "owner") throw new BrandOrgError("forbidden", "Only an owner can ask for a brand to be moved.");
  return m;
}

/** The approved claim of ANOTHER organisation on this directory brand, if any. */
async function holderClaim(tx: DbExecutor, directoryId: string, claimantOrgId: string) {
  const [h] = await tx
    .select()
    .from(brandOrgClaims)
    .where(
      and(
        eq(brandOrgClaims.directoryId, directoryId),
        eq(brandOrgClaims.status, "approved"),
        ne(brandOrgClaims.orgId, claimantOrgId),
      ),
    );
  return h ?? null;
}

async function logReview(
  tx: DbExecutor,
  input: { orgId: string; targetId: string; action: ReviewAction; actorId: string; reason?: string | null },
) {
  await tx.insert(brandOrgReviews).values({
    orgId: input.orgId,
    target: "claim",
    targetId: input.targetId,
    action: input.action,
    reasonCode: input.reason ?? null,
    actorId: input.actorId,
  });
  await recordAuditEvent(tx, {
    actorType: "user",
    actorId: input.actorId,
    eventType: `brand_org.claim_${input.action}`,
    entityType: "brand_org",
    entityId: input.orgId,
    metadata: input.reason ? { reason: input.reason } : {},
  });
}

// ── Claimant ────────────────────────────────────────────────────────────────

/** Step 1: send a one-time code to an address at the brand's official domain. Replaces an unconfirmed earlier try. */
export async function startTransfer(
  deps: { db: Database; notifications: NotificationProvider; now?: Date },
  input: { userId: string; claimId: string; email: string },
): Promise<{ transferId: string; mockCode: string | null }> {
  const now = deps.now ?? new Date();
  const email = input.email.trim().toLowerCase();
  const domain = emailDomain(email);
  if (!domain || email.length > 254)
    throw new BrandOrgError("invalid", "Enter an email address at the brand's domain.");
  if (isFreeMailDomain(domain))
    throw new BrandOrgError("free_mail", "Use an address at the brand's own domain, not a personal email.");
  const m = await ownerOfVerifiedOrg(deps.db, input.userId);

  const [recent] = await deps.db
    .select({ n: count() })
    .from(brandEmailChallenges)
    .where(
      and(
        eq(brandEmailChallenges.email, email),
        gt(brandEmailChallenges.createdAt, new Date(now.getTime() - 3_600_000)),
      ),
    );
  if (Number(recent?.n ?? 0) >= MAX_SENDS_PER_HOUR)
    throw new BrandOrgError("invalid", "Too many codes sent. Try again in an hour.");

  const challengeId = randomUUID();
  const code =
    deps.notifications.descriptor.mode === "mock" ? MOCK_OTP_CODE : String(randomInt(0, 1_000_000)).padStart(6, "0");
  const transferId = await deps.db.transaction(async (tx) => {
    const [claim] = await tx
      .select()
      .from(brandOrgClaims)
      .where(and(eq(brandOrgClaims.id, input.claimId), eq(brandOrgClaims.orgId, m.orgId)))
      .for("update");
    if (!claim) throw new BrandOrgError("not_found");
    if (claim.status !== "pending" && claim.status !== "verified")
      throw new BrandOrgError("wrong_state", "This claim can't be moved.");
    if (!(await holderClaim(tx, claim.directoryId, m.orgId)))
      throw new BrandOrgError(
        "wrong_state",
        "No other organisation holds this brand — CreatorCo checks your claim as usual.",
      );
    const [open] = await tx
      .select()
      .from(brandClaimTransfers)
      .where(
        and(eq(brandClaimTransfers.claimId, claim.id), inArray(brandClaimTransfers.status, OPEN_TRANSFER_STATUSES)),
      );
    if (open && open.status !== "email_pending")
      throw new BrandOrgError("wrong_state", "Your request is already with CreatorCo.");
    await tx.insert(brandEmailChallenges).values({
      id: challengeId,
      email,
      codeHash: codeHash(challengeId, code),
      expiresAt: new Date(now.getTime() + EMAIL_OTP_TTL_MINUTES * 60_000),
      createdAt: now,
    });
    if (open) {
      await tx
        .update(brandClaimTransfers)
        .set({ email, challengeId, requestedBy: input.userId })
        .where(eq(brandClaimTransfers.id, open.id));
      return open.id;
    }
    const [row] = await tx
      .insert(brandClaimTransfers)
      .values({ claimId: claim.id, orgId: m.orgId, email, challengeId, requestedBy: input.userId })
      .returning({ id: brandClaimTransfers.id });
    await recordAuditEvent(tx, {
      actorType: "user",
      actorId: input.userId,
      eventType: "brand_org.transfer_requested",
      entityType: "brand_org",
      entityId: m.orgId,
      metadata: { claim: claim.id },
    });
    return row!.id;
  });
  await callProvider(
    deps.db,
    { userId: input.userId, provider: deps.notifications.descriptor, operation: "send_otp_email" },
    () => deps.notifications.sendOtpEmail({ to: email, code, purpose: "brand_claim_transfer" }),
    (r) => ({ outcome: "success", reference: r.reference }),
  );
  return { transferId, mockCode: deps.notifications.descriptor.mode === "mock" ? MOCK_OTP_CODE : null };
}

/** Step 1b: confirm the code. The request then waits for two admins. */
export async function confirmTransferEmail(
  db: Database,
  input: { userId: string; transferId: string; code: string; now?: Date },
) {
  const now = input.now ?? new Date();
  const m = await ownerOfVerifiedOrg(db, input.userId);
  const code = input.code.trim();
  if (!/^\d{6}$/.test(code)) throw new BrandOrgError("code_invalid", "Enter the 6-digit code.");
  // A wrong guess is recorded and the transaction still commits (the outcome is returned, not thrown).
  const result = await db.transaction(async (tx) => {
    const [t] = await tx
      .select()
      .from(brandClaimTransfers)
      .where(and(eq(brandClaimTransfers.id, input.transferId), eq(brandClaimTransfers.orgId, m.orgId)))
      .for("update");
    if (!t || t.status !== "email_pending" || !t.challengeId) throw new BrandOrgError("not_found");
    const [c] = await tx
      .select()
      .from(brandEmailChallenges)
      .where(eq(brandEmailChallenges.id, t.challengeId))
      .for("update");
    if (!c || c.usedAt || c.expiresAt <= now) return "expired" as const;
    if (c.attempts >= EMAIL_OTP_MAX_ATTEMPTS) return "locked" as const;
    const given = Buffer.from(codeHash(c.id, code));
    const expected = Buffer.from(c.codeHash);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      await tx
        .update(brandEmailChallenges)
        .set({ attempts: c.attempts + 1 })
        .where(eq(brandEmailChallenges.id, c.id));
      return "wrong" as const;
    }
    await tx
      .update(brandEmailChallenges)
      .set({ verifiedAt: now, usedAt: now })
      .where(eq(brandEmailChallenges.id, c.id));
    await tx
      .update(brandClaimTransfers)
      .set({ status: "email_verified", emailVerifiedAt: now })
      .where(eq(brandClaimTransfers.id, t.id));
    await recordAuditEvent(tx, {
      actorType: "user",
      actorId: input.userId,
      eventType: "brand_org.transfer_email_verified",
      entityType: "brand_org",
      entityId: m.orgId,
      metadata: { claim: t.claimId },
    });
    return "ok" as const;
  });
  if (result === "expired") throw new BrandOrgError("code_expired", "That code has expired. Send a new one.");
  if (result === "locked") throw new BrandOrgError("code_expired", "Too many wrong codes. Send a new one.");
  if (result === "wrong") throw new BrandOrgError("code_invalid", "That code isn't right.");
}

/** The claimant's view of its move requests — never the holder's name. */
export async function listTransfersForOrg(db: DbExecutor, orgId: string) {
  return db
    .select({
      id: brandClaimTransfers.id,
      claimId: brandClaimTransfers.claimId,
      email: brandClaimTransfers.email,
      status: brandClaimTransfers.status,
      createdAt: brandClaimTransfers.createdAt,
    })
    .from(brandClaimTransfers)
    .where(eq(brandClaimTransfers.orgId, orgId))
    .orderBy(desc(brandClaimTransfers.createdAt));
}

// ── Desk (four eyes) ────────────────────────────────────────────────────────

/** Move requests for these claims, with the holder's name, for the desk. */
export async function transfersForDesk(db: DbExecutor, claimIds: string[]) {
  if (!claimIds.length) return [];
  return db
    .select({
      id: brandClaimTransfers.id,
      claimId: brandClaimTransfers.claimId,
      email: brandClaimTransfers.email,
      status: brandClaimTransfers.status,
      emailVerifiedAt: brandClaimTransfers.emailVerifiedAt,
      proposedBy: brandClaimTransfers.proposedBy,
      decidedBy: brandClaimTransfers.decidedBy,
      reasonCode: brandClaimTransfers.reasonCode,
      createdAt: brandClaimTransfers.createdAt,
    })
    .from(brandClaimTransfers)
    .where(inArray(brandClaimTransfers.claimId, claimIds))
    .orderBy(desc(brandClaimTransfers.createdAt));
}

async function lockTransfer(tx: DbExecutor, transferId: string) {
  const [t] = await tx.select().from(brandClaimTransfers).where(eq(brandClaimTransfers.id, transferId)).for("update");
  if (!t) throw new BrandOrgError("not_found");
  return t;
}

export async function proposeTransfer(db: Database, input: { staffId: string; transferId: string; now?: Date }) {
  const now = input.now ?? new Date();
  await db.transaction(async (tx) => {
    const t = await lockTransfer(tx, input.transferId);
    if (t.status !== "email_verified") throw deskError("wrong_state", "transfer_email_first");
    const [claim] = await tx.select().from(brandOrgClaims).where(eq(brandOrgClaims.id, t.claimId));
    const [org] = await tx.select({ status: brandOrgs.status }).from(brandOrgs).where(eq(brandOrgs.id, t.orgId));
    if (!claim || (claim.status !== "pending" && claim.status !== "verified") || org?.status !== "verified")
      throw new BrandOrgError("wrong_state");
    await tx
      .update(brandClaimTransfers)
      .set({ status: "proposed", proposedBy: input.staffId, proposedAt: now })
      .where(eq(brandClaimTransfers.id, t.id));
    await logReview(tx, { orgId: t.orgId, targetId: t.claimId, action: "propose_transfer", actorId: input.staffId });
  });
}

export async function decideTransfer(
  db: Database,
  input: { staffId: string; transferId: string; approve: boolean; reason?: string | null; now?: Date },
) {
  const now = input.now ?? new Date();
  await db.transaction(async (tx) => {
    const t = await lockTransfer(tx, input.transferId);
    if (!input.approve) {
      if (!(OPEN_TRANSFER_STATUSES as readonly string[]).includes(t.status)) throw new BrandOrgError("wrong_state");
      if (!input.reason || !(ORG_REASON_CODES as readonly string[]).includes(input.reason))
        throw deskError("invalid", "reason_required");
      await tx
        .update(brandClaimTransfers)
        .set({
          status: "declined",
          emailVerifiedAt: t.emailVerifiedAt ?? now,
          decidedBy: input.staffId,
          decidedAt: now,
          reasonCode: input.reason,
        })
        .where(eq(brandClaimTransfers.id, t.id));
      await logReview(tx, {
        orgId: t.orgId,
        targetId: t.claimId,
        action: "decline_transfer",
        actorId: input.staffId,
        reason: input.reason,
      });
      return;
    }
    if (t.status !== "proposed") throw deskError("wrong_state", "transfer_not_proposed");
    if (t.proposedBy === input.staffId)
      throw new BrandOrgError("four_eyes", "A different admin has to approve the move you proposed.");
    const [claim] = await tx.select().from(brandOrgClaims).where(eq(brandOrgClaims.id, t.claimId)).for("update");
    if (!claim || (claim.status !== "pending" && claim.status !== "verified")) throw new BrandOrgError("wrong_state");
    const holder = await holderClaim(tx, claim.directoryId, t.orgId);
    if (holder) {
      // Lock it, then hand over: the old holder's claim and logo end here.
      await tx
        .select({ id: brandOrgClaims.id })
        .from(brandOrgClaims)
        .where(eq(brandOrgClaims.id, holder.id))
        .for("update");
      await tx
        .update(brandOrgClaims)
        .set({
          status: "transferred",
          logoKey: null,
          logoMime: null,
          logoProvider: null,
          logoScan: null,
          logoStatus: null,
          logoVerifiedBy: null,
          logoApprovedBy: null,
        })
        .where(eq(brandOrgClaims.id, holder.id));
      if (holder.logoKey)
        await enqueueJob(tx, {
          type: "public_passport_purge",
          payload: { key: holder.logoKey, provider: holder.logoProvider ?? "mock" },
        });
      await logReview(tx, {
        orgId: holder.orgId,
        targetId: holder.id,
        action: "transferred_away",
        actorId: input.staffId,
      });
    }
    await tx
      .update(brandOrgClaims)
      .set({ status: "approved", verifiedBy: t.proposedBy, approvedBy: input.staffId })
      .where(eq(brandOrgClaims.id, claim.id));
    await tx
      .update(brandClaimTransfers)
      .set({ status: "approved", decidedBy: input.staffId, decidedAt: now })
      .where(eq(brandClaimTransfers.id, t.id));
    await logReview(tx, { orgId: t.orgId, targetId: t.claimId, action: "approve_transfer", actorId: input.staffId });
  });
}
