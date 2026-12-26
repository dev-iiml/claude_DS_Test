import { getDb } from "@/db";
import { discardDraft } from "@/modules/public-passport/settings-service";

import { requireApiMember } from "../../../access/_member";
import { toApiError } from "../../../_lib/errors";
import { json, route } from "../../../_lib/http";

/** Discard the pending draft of a live page; the live page is unchanged. `{ discarded: false }` when there was none. */
export const DELETE = route("passport_sharing.draft_discard", async (request) => {
  const { user } = await requireApiMember(request);
  try {
    return json({ discarded: await discardDraft(getDb(), { userId: user.userId }) });
  } catch (error) {
    toApiError(error);
  }
});
