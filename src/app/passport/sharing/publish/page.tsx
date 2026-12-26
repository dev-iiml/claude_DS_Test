import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BackLink, PageHeader, ProgressSteps } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { getDb } from "@/db";
import { CONSENT_KEYS } from "@/modules/consent";
import { getSharingState } from "@/modules/public-passport/settings-service";

import { requireMember } from "../../../_lib/member";
import { CreatorShell } from "../../../_components/creator-shell";
import { pendingConsent } from "../../brand-work/_lib";
import { PublishForm } from "../forms";
import { SHARING_STEPS } from "../_lib";
import { AudienceSummary } from "../_parts";

export const metadata: Metadata = { title: "Publish" };

/** Step 3 of 3: choose the link and agree to publishing. A live page has nothing to publish here. */
export default async function SharingPublishPage() {
  const { user } = await requireMember();
  const db = getDb();
  const state = await getSharingState(db, user.userId);
  if (state.published) redirect("/passport/sharing");
  const definition = await pendingConsent(user.userId, CONSENT_KEYS.publicPassport);
  return (
    <CreatorShell>
      <BackLink href="/passport/sharing/preview" label="Preview" />
      <ProgressSteps steps={SHARING_STEPS} currentKey="publish" label="Sharing steps" className="mb-6" />
      <PageHeader
        title="Publish"
        description="Choose your link. Anyone with it sees the public parts; people you unlock see more."
      />
      <div className="flex max-w-3xl flex-col gap-8">
        <AudienceSummary tiers={state.content.editing.tiers} label="What you're publishing" />
        <p className="text-footnote text-ink-muted">
          Who can unlock starts as only people you give a code to. You can change that, create codes or take the page
          offline at any time after publishing.
        </p>
        {!state.canPublish.feature ? (
          <Alert tone="info">Public passports are paused right now. Your choices are kept.</Alert>
        ) : !state.canPublish.verifiedAccount ? (
          <Alert tone="info">
            Connect and verify at least one social account before you publish — it shows the page is really yours.{" "}
            <Link href="/passport/connect" className="text-gold underline-offset-2 hover:underline">
              Connect an account
            </Link>
          </Alert>
        ) : (
          <PublishForm suggestedSlug={state.suggestedSlug} definition={definition} />
        )}
      </div>
    </CreatorShell>
  );
}
