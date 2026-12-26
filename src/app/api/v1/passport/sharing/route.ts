import { z } from "zod";

import { getDb } from "@/db";
import {
  FIELD_RULES,
  FIELD_TIERS,
  PASSPORT_FIELDS,
  UNLOCK_AUDIENCES,
  type PassportField,
} from "@/modules/public-passport/domain";
import {
  getSharingState,
  publishPassport,
  setSlug,
  setUnlockAudience,
  unpublishOwnPassport,
  updatePageContent,
  updateToggles,
} from "@/modules/public-passport/settings-service";
import type { PageContent, SaveOutcome } from "@/modules/public-passport/drafts";

import { requireApiMember } from "../../access/_member";
import { toApiError } from "../../_lib/errors";
import { json, readJson, route } from "../../_lib/http";

/**
 * Passport → Sharing (Stage 19). GET: the creator's settings. PATCH: change
 * any of them; publishing / unlocking need their own consent (send the active
 * definition id with `agree: true` the first time).
 *
 * Drafts: `bio`, `hasPhoto`, `fields` and `includePrivateInTotals` are what the
 * creator is editing. While the page is live, changes that show more wait in
 * one draft (`changesPending`, `pendingChanges`) until
 * `POST /passport/sharing/draft/publish`; changes that show less apply at once.
 * `live` is what the public page shows now. PATCH reports `saved`.
 */

const contentView = (c: PageContent) => ({
  bio: c.bio,
  hasPhoto: c.photo?.scan === "clean",
  fields: PASSPORT_FIELDS.map((f) => ({
    field: f,
    label: FIELD_RULES[f].label,
    allowed: FIELD_RULES[f].allowed,
    tier: c.tiers[f],
  })),
  includePrivateInTotals: c.includePrivateInTotals,
});

async function view(userId: string, saved?: SaveOutcome | null) {
  const s = await getSharingState(getDb(), userId);
  return {
    ...(saved === undefined ? {} : { saved }),
    published: s.published,
    status: s.passport.status,
    slug: s.passport.slug,
    suggestedSlug: s.suggestedSlug,
    url: s.published && s.passport.slug ? `/p/${s.passport.slug}` : null,
    ...contentView(s.content.editing),
    changesPending: s.content.draft !== null,
    pendingChanges: s.content.differences,
    live: contentView(s.content.live),
    indexable: s.passport.indexable,
    audience: s.passport.audience,
    discoverable: s.passport.discoverable,
    canPublish: s.canPublish,
    consents: s.consents,
  };
}

export const GET = route("passport_sharing.get", async (request) => {
  const { user } = await requireApiMember(request);
  try {
    return json(await view(user.userId));
  } catch (error) {
    toApiError(error);
  }
});

const consent = { consentDefinitionId: z.uuid().optional(), agree: z.literal(true).optional() };
const patchSchema = z
  .object({
    publish: z.boolean().optional(),
    slug: z.string().max(40).optional(),
    bio: z.string().max(400).nullable().optional(),
    fields: z.record(z.string(), z.enum(FIELD_TIERS)).optional(),
    indexable: z.boolean().optional(),
    includePrivateInTotals: z.boolean().optional(),
    audience: z.enum(UNLOCK_AUDIENCES).optional(),
    discoverable: z.boolean().optional(),
    publicPassportConsent: z.object(consent).optional(),
    passportUnlockConsent: z.object(consent).optional(),
  })
  .strict();

const agreed = (c: { consentDefinitionId?: string; agree?: true } | undefined) =>
  c?.agree ? (c.consentDefinitionId ?? null) : null;

export const PATCH = route("passport_sharing.update", async (request) => {
  const { user } = await requireApiMember(request);
  const body = await readJson(request, patchSchema);
  const db = getDb();
  try {
    let saved: SaveOutcome | null = null;
    if (body.publish === false) await unpublishOwnPassport(db, user.userId);
    if (body.slug !== undefined && body.publish !== true) await setSlug(db, { userId: user.userId, slug: body.slug });
    if (body.bio !== undefined || body.fields || body.includePrivateInTotals !== undefined)
      saved = await updatePageContent(db, {
        userId: user.userId,
        bio: body.bio,
        tiers: body.fields as Partial<Record<PassportField, (typeof FIELD_TIERS)[number]>> | undefined,
        includePrivateInTotals: body.includePrivateInTotals,
      });
    if (body.indexable !== undefined) await updateToggles(db, { userId: user.userId, indexable: body.indexable });
    if (body.audience !== undefined || body.discoverable !== undefined) {
      const current = await getSharingState(db, user.userId);
      await setUnlockAudience(db, {
        userId: user.userId,
        audience: body.audience ?? (current.passport.audience as (typeof UNLOCK_AUDIENCES)[number]),
        discoverable: body.discoverable ?? current.passport.discoverable,
        consentDefinitionId: agreed(body.passportUnlockConsent),
        source: "api",
      });
    }
    if (body.publish === true)
      await publishPassport(db, {
        userId: user.userId,
        slug: body.slug ?? null,
        consentDefinitionId: agreed(body.publicPassportConsent),
        source: "api",
      });
    return json(await view(user.userId, saved));
  } catch (error) {
    toApiError(error);
  }
});
