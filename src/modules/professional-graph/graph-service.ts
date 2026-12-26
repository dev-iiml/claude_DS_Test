import { and, asc, desc, eq, gt, inArray, isNotNull, lte, ne } from "drizzle-orm";

import type { Database } from "@/db/create-db";
import {
  brandWorkRecords,
  creatorProfessionalFeatures,
  creatorProfiles,
  creatorSocialAccounts,
  creatorSocialSnapshots,
  professionalGraphRuns,
} from "@/db/schema";
import type { DbExecutor } from "@/db/types";
import { describeError, logger } from "@/lib/logger";
import { recordAuditEvent } from "@/modules/audit";
import { CONSENT_KEYS, hasValidConsent } from "@/modules/consent";
import { outOfUseBefore } from "@/modules/consent/erasure-window";
import { refreshCreatorStatus } from "@/modules/creator-status/status-service";

import type { GraphRunTrigger } from "./domain";
import {
  ENGINE_VERSION,
  computeFeatures,
  type BrandWorkInput,
  type EngineInput,
  type FeatureKey,
  type FeatureResult,
} from "./engine";
import { hashInputs } from "./inputs-hash";

/** Builds the engine input from stored data. Snapshots ≤ asOf only, so reruns are reproducible. */
export async function loadEngineInput(db: DbExecutor, creatorId: string, asOf: string): Promise<EngineInput> {
  const [profile] = await db
    .select({ creatorSince: creatorProfiles.creatorSince })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.id, creatorId))
    .limit(1);

  const rows = await db
    .select()
    .from(creatorSocialAccounts)
    .where(
      and(eq(creatorSocialAccounts.creatorId, creatorId), ne(creatorSocialAccounts.connectionStatus, "disconnected")),
    );
  const declaredPlatforms = [...new Set(rows.filter((r) => r.declaredHandle !== null).map((r) => r.platform))];
  const connected = rows.filter((r) => r.connectionStatus === "connected");

  // Metrics waiting to be deleted after a withdrawal are out of use (erasure window / retention hold).
  const socialCutoff = connected.length ? await outOfUseBefore(db, { creatorId, scope: "social_account_data" }) : null;
  const snaps = connected.length
    ? await db
        .select()
        .from(creatorSocialSnapshots)
        .where(
          and(
            inArray(
              creatorSocialSnapshots.socialAccountId,
              connected.map((c) => c.id),
            ),
            socialCutoff ? gt(creatorSocialSnapshots.createdAt, socialCutoff) : undefined,
          ),
        )
        .orderBy(asc(creatorSocialSnapshots.capturedAt))
    : [];

  const asOfEnd = `${asOf}T23:59:59.999Z`;
  const brandWork = await loadVerifiedBrandWork(db, creatorId, asOf);
  return {
    asOf: `${asOf}T00:00:00.000Z`,
    creatorSince: profile?.creatorSince ?? null,
    declaredPlatforms,
    accounts: connected.map((a) => ({
      platform: a.platform,
      handle: a.handle,
      declaredHandle: a.declaredHandle,
      accountCreatedAt: a.accountCreatedAt?.toISOString() ?? null,
      snapshots: snaps
        .filter((s) => s.socialAccountId === a.id && s.capturedAt.toISOString() <= asOfEnd)
        .map((s) => ({
          capturedAt: s.capturedAt.toISOString(),
          audience: s.followers ?? s.subscribers ?? null,
          engagementRate: s.engagementRate === null ? null : Number(s.engagementRate),
          postsCount: s.postsCount,
        })),
    })),
    brandWork,
  };
}

/**
 * VERIFIED brand-work records with a resolved brand, worked on by `asOf`
 * (Stage 18). Drafts, rejected and reversed records never count. Ids, codes,
 * months and amounts only — never names.
 */
export async function loadVerifiedBrandWork(
  db: DbExecutor,
  creatorId: string,
  asOf: string,
): Promise<BrandWorkInput[]> {
  const rows = await db
    .select({
      id: brandWorkRecords.id,
      brandId: brandWorkRecords.brandDirectoryId,
      industry: brandWorkRecords.industryCode,
      billedPartyType: brandWorkRecords.billedPartyType,
      deliverables: brandWorkRecords.deliverables,
      workDate: brandWorkRecords.workDate,
      amount: brandWorkRecords.invoiceAmountPaise,
      paymentStatus: brandWorkRecords.paymentStatus,
      confirmedMonth: brandWorkRecords.paymentConfirmedMonth,
    })
    .from(brandWorkRecords)
    .where(
      and(
        eq(brandWorkRecords.creatorId, creatorId),
        eq(brandWorkRecords.verificationStatus, "verified"),
        isNotNull(brandWorkRecords.brandDirectoryId),
        lte(brandWorkRecords.workDate, asOf),
      ),
    )
    .orderBy(asc(brandWorkRecords.workDate), asc(brandWorkRecords.id));
  return rows.map((r) => ({
    id: r.id,
    brandId: r.brandId!,
    industry: r.industry ?? "other",
    billedPartyType: r.billedPartyType,
    deliverables: [...r.deliverables].sort(),
    workMonth: r.workDate.slice(0, 7),
    amountPaise: r.amount,
    paymentConfirmed: r.paymentStatus === "confirmed",
    confirmationMonth: r.confirmedMonth ? r.confirmedMonth.slice(0, 7) : null,
  }));
}

export type GraphRunResult =
  | { ok: true; runId: string; reused: boolean; features: FeatureResult[] }
  | { ok: false; reason: "consent_required" | "profile_missing" | "profile_inactive" };

/**
 * Computes and stores the Professional Graph for a creator. Requires the
 * separate `professional_analytics` consent. Identical inputs reuse the
 * existing run (same id), which makes every stored run reproducible.
 */
export async function runProfessionalGraph(
  db: Database,
  input: { userId: string; creatorId: string; trigger: GraphRunTrigger; now?: Date },
): Promise<GraphRunResult> {
  const now = input.now ?? new Date();
  const [profile] = await db
    .select({ status: creatorProfiles.profileStatus })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.id, input.creatorId))
    .limit(1);
  if (!profile) return { ok: false, reason: "profile_missing" };
  // A paused (or suspended) membership is not processed.
  if (profile.status !== "completed") return { ok: false, reason: "profile_inactive" };
  if (!(await hasValidConsent(db, input.userId, CONSENT_KEYS.professionalAnalytics, now))) {
    return { ok: false, reason: "consent_required" };
  }

  const asOf = now.toISOString().slice(0, 10);
  const engineInput = await loadEngineInput(db, input.creatorId, asOf);
  const inputsHash = hashInputs(engineInput);
  const features = computeFeatures(engineInput);
  const snapshotCount = engineInput.accounts.reduce((n, a) => n + a.snapshots.length, 0);

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: professionalGraphRuns.id })
      .from(professionalGraphRuns)
      .where(
        and(
          eq(professionalGraphRuns.creatorId, input.creatorId),
          eq(professionalGraphRuns.engineVersion, ENGINE_VERSION),
          eq(professionalGraphRuns.inputsHash, inputsHash),
        ),
      )
      .limit(1);
    if (existing) return { ok: true as const, runId: existing.id, reused: true, features };

    const [run] = await tx
      .insert(professionalGraphRuns)
      .values({
        creatorId: input.creatorId,
        engineVersion: ENGINE_VERSION,
        inputsHash,
        snapshotCount,
        trigger: input.trigger,
        computedAt: now,
      })
      .returning({ id: professionalGraphRuns.id });
    if (!run) throw new Error("graph run insert returned no row");

    await tx.insert(creatorProfessionalFeatures).values(
      features.map((f) => ({
        runId: run.id,
        creatorId: input.creatorId,
        featureKey: f.key,
        featureVersion: f.version,
        valueNumeric: typeof f.value === "number" ? String(f.value) : null,
        valueBoolean: typeof f.value === "boolean" ? f.value : null,
        unit: f.unit,
        source: f.source,
        completeness: String(f.completeness),
        confidence: f.confidence,
        provenance: f.provenance,
        computedAt: now,
      })),
    );

    await recordAuditEvent(tx, {
      actorType: "system",
      eventType: "professional_graph.computed",
      entityType: "creator_profile",
      entityId: input.creatorId,
      metadata: {
        engine_version: ENGINE_VERSION,
        features: features.length,
        snapshots: snapshotCount,
        trigger: input.trigger,
      },
    });
    return { ok: true as const, runId: run.id, reused: false, features };
  });
  // Creator Status is evaluated from the run just computed (membership tier — never a credit input).
  // A failure there never fails the graph run, which has committed; the next run re-evaluates.
  try {
    await refreshCreatorStatus(db, { creatorId: input.creatorId, graphRunId: result.runId, now });
  } catch (error) {
    logger.error("creator_status.refresh_failed", describeError(error));
  }
  return result;
}

export interface StoredFeature {
  key: FeatureKey;
  version: string;
  value: number | boolean | null;
  unit: string;
  source: string;
  completeness: number;
  confidence: string;
  provenance: Record<string, unknown>;
}

/** The latest run and its features, or null if none has been computed. */
export async function getLatestProfessionalGraph(db: DbExecutor, creatorId: string) {
  // Runs waiting to be deleted after a Professional analytics withdrawal are out of use.
  const cutoff = await outOfUseBefore(db, { creatorId, scope: "professional_graph" });
  const [run] = await db
    .select()
    .from(professionalGraphRuns)
    .where(
      and(
        eq(professionalGraphRuns.creatorId, creatorId),
        cutoff ? gt(professionalGraphRuns.createdAt, cutoff) : undefined,
      ),
    )
    .orderBy(desc(professionalGraphRuns.computedAt), desc(professionalGraphRuns.createdAt))
    .limit(1);
  if (!run) return null;
  const rows = await db.select().from(creatorProfessionalFeatures).where(eq(creatorProfessionalFeatures.runId, run.id));
  const features: StoredFeature[] = rows.map((r) => ({
    key: r.featureKey as FeatureKey,
    version: r.featureVersion,
    value: r.valueBoolean ?? (r.valueNumeric === null ? null : Number(r.valueNumeric)),
    unit: r.unit,
    source: r.source,
    completeness: Number(r.completeness),
    confidence: r.confidence,
    provenance: r.provenance,
  }));
  return {
    runId: run.id,
    engineVersion: run.engineVersion,
    inputsHash: run.inputsHash,
    computedAt: run.computedAt,
    snapshotCount: run.snapshotCount,
    features,
  };
}

/** Recomputes a stored run from current data and checks it reproduces exactly (used by tests / audits). */
export async function verifyRunReproducible(db: DbExecutor, runId: string): Promise<boolean> {
  const [run] = await db.select().from(professionalGraphRuns).where(eq(professionalGraphRuns.id, runId)).limit(1);
  if (!run) return false;
  const input = await loadEngineInput(db, run.creatorId, run.computedAt.toISOString().slice(0, 10));
  return hashInputs(input) === run.inputsHash;
}

export async function hasConnectedAccounts(db: DbExecutor, creatorId: string) {
  const rows = await db
    .select({ id: creatorSocialAccounts.id })
    .from(creatorSocialAccounts)
    .where(
      and(
        eq(creatorSocialAccounts.creatorId, creatorId),
        eq(creatorSocialAccounts.connectionStatus, "connected"),
        isNotNull(creatorSocialAccounts.connectedAt),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
