import { z } from "zod";

import { getDb } from "@/db";
import { getOpportunityForCreator, listRequestMessagesForCreator } from "@/modules/access";
import { CONSENT_KEYS, hasValidConsent } from "@/modules/consent";

import { ApiError, json, route } from "../../_lib/http";
import { requireApiMember } from "../_member";

/**
 * One opportunity, this creator's latest request for it (with any questions from the partnerships team and replies),
 * and whether the brand consent is still needed.
 */
export const GET = route<RouteContext<"/api/v1/access/[id]">>("access.get", async (request, ctx) => {
  const { user, creatorId } = await requireApiMember(request);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Opportunity not found.");
  const db = getDb();
  const opportunity = await getOpportunityForCreator(db, { userId: user.userId, creatorId, opportunityId: id });
  if (!opportunity) throw new ApiError(404, "not_found", "Opportunity not found.");
  const [consentGiven, messages] = await Promise.all([
    hasValidConsent(db, user.userId, CONSENT_KEYS.brandOpportunities),
    opportunity.request
      ? listRequestMessagesForCreator(db, { userId: user.userId, requestId: opportunity.request.id })
      : Promise.resolve([]),
  ]);
  return json({ preview: true, opportunity, messages, consentRequired: !consentGiven });
});
