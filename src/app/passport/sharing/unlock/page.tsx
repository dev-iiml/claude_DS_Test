import type { Metadata } from "next";

import { BackLink, ListGroup, ListRow, PageHeader } from "@/components/creatorco";
import { getDb } from "@/db";
import { CONSENT_KEYS } from "@/modules/consent";
import { isFeatureEnabled } from "@/modules/integrations/change-service";
import { getSharingState } from "@/modules/public-passport/settings-service";

import { requireMember } from "../../../_lib/member";
import { CreatorShell } from "../../../_components/creator-shell";
import { pendingConsent } from "../../brand-work/_lib";
import { AudienceForm } from "../forms";
import { one } from "../_lib";
import { SharingNotices } from "../_parts";

export const metadata: Metadata = { title: "Who can unlock" };

/** Who can unlock more than the public parts. Applies at once (not drafted); needs its own consent. */
export default async function SharingUnlockPage({ searchParams }: PageProps<"/passport/sharing/unlock">) {
  const { user } = await requireMember();
  const db = getDb();
  const q = await searchParams;
  const state = await getSharingState(db, user.userId);
  const [definition, discoveryOn] = await Promise.all([
    pendingConsent(user.userId, CONSENT_KEYS.passportUnlock),
    isFeatureEnabled(db, "brand_discovery"),
  ]);
  const p = state.passport;
  return (
    <CreatorShell>
      <BackLink href="/passport/sharing" label="Sharing" />
      <PageHeader
        title="Who can unlock"
        description="People who unlock see the parts you marked for unlockers. Changes here apply straight away."
      />
      <SharingNotices notice={one(q, "notice")} />
      <div className="flex max-w-3xl flex-col gap-8">
        <AudienceForm
          audience={p.audience as "code_holders_only" | "code_holders_and_verified_brands"}
          discoverable={p.discoverable}
          definition={definition}
          discoveryOn={discoveryOn}
        />
        <ListGroup id="unlock-links" label="Access">
          <ListRow
            href="/passport/sharing/codes"
            label="Access codes"
            detail={state.consents.passportUnlock ? "Create, see and revoke codes" : "Save who can unlock first"}
          />
          <ListRow href="/passport/sharing/log" label="Access log" detail="Who unlocked your Passport, and when" />
        </ListGroup>
      </div>
    </CreatorShell>
  );
}
