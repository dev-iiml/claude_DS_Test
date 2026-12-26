import { getDb } from "@/db";
import { listSavedForCreator } from "@/modules/access";

import { json, route } from "../../_lib/http";
import { requireApiMember } from "../_member";

/** The creator's saved opportunities (live or closed), soonest closing first. */
export const GET = route("access.saved", async (request) => {
  const { user, creatorId } = await requireApiMember(request);
  const opportunities = await listSavedForCreator(getDb(), { userId: user.userId, creatorId });
  return json({ preview: true, opportunities });
});
