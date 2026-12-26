import { EXAMPLE_PASSPORT_SOURCE, EXAMPLE_PASSPORT_TIERS } from "@/modules/public-passport/example";
import { buildPassportView } from "@/modules/public-passport/view";

import { json, route } from "../../_lib/http";
import { requireApiMember } from "../../access/_member";

/** A clearly fictional example Passport: `{ example: true, public, unlocked }` view models (same redaction as real pages). */
export const GET = route("passport.example", async (request) => {
  await requireApiMember(request);
  return json({
    example: true,
    public: buildPassportView(EXAMPLE_PASSPORT_SOURCE, EXAMPLE_PASSPORT_TIERS, "locked"),
    unlocked: buildPassportView(EXAMPLE_PASSPORT_SOURCE, EXAMPLE_PASSPORT_TIERS, "unlocked"),
  });
});
