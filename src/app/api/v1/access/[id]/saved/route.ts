import { z } from "zod";

import { rateLimit } from "@/app/_lib/rate-limit";
import { getDb } from "@/db";
import { saveOpportunity, unsaveOpportunity } from "@/modules/access";

import { toApiError } from "../../../_lib/errors";
import { ApiError, json, rateLimited, route } from "../../../_lib/http";
import { requireApiMember } from "../../_member";

/** Save an opportunity to the creator's private Saved list (idempotent). Never shown to staff or brands. */
export const PUT = route<RouteContext<"/api/v1/access/[id]/saved">>("access.save", async (request, ctx) => {
  const { user } = await requireApiMember(request);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Opportunity not found.");
  const limited = await rateLimit("access.save", user.userId);
  if (!limited.ok) throw rateLimited(limited.retryAfterSeconds);
  try {
    await saveOpportunity(getDb(), { userId: user.userId, opportunityId: id });
    return json({ saved: true });
  } catch (error) {
    toApiError(error);
  }
});

/** Remove an opportunity from the Saved list (idempotent). */
export const DELETE = route<RouteContext<"/api/v1/access/[id]/saved">>("access.unsave", async (request, ctx) => {
  const { user } = await requireApiMember(request);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Opportunity not found.");
  const limited = await rateLimit("access.save", user.userId);
  if (!limited.ok) throw rateLimited(limited.retryAfterSeconds);
  await unsaveOpportunity(getDb(), { userId: user.userId, opportunityId: id });
  return json({ saved: false });
});
