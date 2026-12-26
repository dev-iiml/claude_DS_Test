import { getDb } from "@/db";
import { publishDraft } from "@/modules/public-passport/settings-service";

import { requireApiMember } from "../../../../access/_member";
import { toApiError } from "../../../../_lib/errors";
import { json, route } from "../../../../_lib/http";

/** "Publish changes": the pending draft becomes what the live page shows. 409 `wrong_state` when not live or no draft. */
export const POST = route("passport_sharing.draft_publish", async (request) => {
  const { user } = await requireApiMember(request);
  try {
    await publishDraft(getDb(), { userId: user.userId });
    return json({ published: true });
  } catch (error) {
    toApiError(error);
  }
});
