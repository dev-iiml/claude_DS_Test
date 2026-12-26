import { getDb } from "@/db";
import { getServerEnv } from "@/lib/env";
import { isFeatureEnabled } from "@/modules/integrations/change-service";
import { guideCopy, passportGuideStep, PASSPORT_PROMISE } from "@/modules/passport/guide";
import { sharingSummary } from "@/modules/public-passport/settings-service";

import { json, route } from "../../_lib/http";
import { requireApiMember } from "../../access/_member";

/**
 * The "Get started with Passport" guide: one next step from the creator's real state (connect → preview → live),
 * with its copy. Never a completion score. Hiding the card is a device preference, kept by the app.
 */
export const GET = route("passport.guide", async (request) => {
  const { user, passport } = await requireApiMember(request);
  const db = getDb();
  const [sharing, sharingAvailable, discoveryOn] = await Promise.all([
    sharingSummary(db, user.userId),
    isFeatureEnabled(db, "public_passports"),
    isFeatureEnabled(db, "brand_discovery"),
  ]);
  const step = passportGuideStep({
    connectedAccounts: passport.accounts.filter((a) => a.status === "connected").length,
    sharingAvailable,
    published: sharing.published,
    slug: sharing.slug,
    discoveryOn,
    discoverable: sharing.discoverable,
  });
  return json({
    promise: PASSPORT_PROMISE,
    step,
    copy: guideCopy(step),
    link: sharing.slug ? new URL(`/p/${sharing.slug}`, getServerEnv().APP_URL).toString() : null,
    exampleAvailable: true,
  });
});
