import { z } from "zod";

import { rateLimit } from "@/app/_lib/rate-limit";
import { getDb } from "@/db";
import { listRequestMessagesForCreator, replyToRequest } from "@/modules/access";
import { requestReplySchema } from "@/modules/access/schemas";

import { toApiError } from "../../../../_lib/errors";
import { ApiError, json, rateLimited, readJson, route } from "../../../../_lib/http";
import { requireApiMember } from "../../../_member";

/**
 * Reply to the partnerships team's question on a request that needs information. The request goes back into review;
 * points stay held. No IDs, contact details or account numbers in the reply (refused with 422).
 */
export const POST = route<RouteContext<"/api/v1/access/requests/[id]/reply">>("access.reply", async (request, ctx) => {
  const { user } = await requireApiMember(request);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Request not found.");
  const body = await readJson(request, z.object({ reply: requestReplySchema }).strict());
  const limited = await rateLimit("access.reply", user.userId);
  if (!limited.ok) throw rateLimited(limited.retryAfterSeconds);
  try {
    const db = getDb();
    await replyToRequest(db, { userId: user.userId, requestId: id, reply: body.reply });
    return json({
      status: "in_review",
      messages: await listRequestMessagesForCreator(db, { userId: user.userId, requestId: id }),
    });
  } catch (error) {
    toApiError(error);
  }
});
