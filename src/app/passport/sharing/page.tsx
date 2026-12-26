import Link from "next/link";
import type { Metadata } from "next";

import { FormFooter, ListGroup, ListRow, PageHeader, ProgressSteps, StatusBadge } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { getServerEnv } from "@/lib/env";
import { ownerPreviewMaterial } from "@/modules/public-passport/page-service";
import { getSharingState, type SharingState } from "@/modules/public-passport/settings-service";
import { isFeatureEnabled } from "@/modules/integrations/change-service";

import { requireMember } from "../../_lib/member";
import { CopyButton } from "../../_components/copy-button";
import { CreatorShell } from "../../_components/creator-shell";
import { PASSPORT_SECTIONS, SectionNav } from "../../_components/section-nav";
import { unpublishAction } from "./actions";
import { VisibilityForm } from "./forms";
import { draftSummary, one, SHARING_STEPS } from "./_lib";
import { AudienceSummary, PhotoForm, SharingExplainer, SharingNotices } from "./_parts";

export const metadata: Metadata = { title: "Sharing" };

const NOT_CREDIT_NOTE =
  "Your Passport shows verified creator-professional information. It isn't a credit assessment, and nothing on it comes from your financial eligibility.";

export default async function SharingPage({ searchParams }: PageProps<"/passport/sharing">) {
  const { user } = await requireMember();
  const db = getDb();
  const q = await searchParams;
  const [state, discoveryOn] = await Promise.all([
    getSharingState(db, user.userId),
    isFeatureEnabled(db, "brand_discovery"),
  ]);
  const notices = <SharingNotices notice={one(q, "notice")} error={one(q, "error")} />;
  return (
    <CreatorShell>
      <SectionNav label="Passport sections" links={PASSPORT_SECTIONS} current="/passport/sharing" />
      {state.published && state.passport.slug ? (
        <LiveSharing state={state} notices={notices} discoveryOn={discoveryOn} />
      ) : (
        <FirstTimeSharing state={state} notices={notices} discoveryOn={discoveryOn} />
      )}
    </CreatorShell>
  );
}

/** Not live (never published, or taken offline): step 1 of Visibility → Preview → Publish. */
async function FirstTimeSharing({
  state,
  notices,
  discoveryOn,
}: {
  state: SharingState;
  notices: React.ReactNode;
  discoveryOn: boolean;
}) {
  const p = state.passport;
  const editing = state.content.editing;
  const open = await ownerPreviewMaterial(getDb(), p, new Date(), editing);
  const hasPhoto = editing.photo?.scan === "clean";
  const offline = p.status === "unpublished";
  return (
    <>
      <ProgressSteps steps={SHARING_STEPS} currentKey="visibility" label="Sharing steps" className="mb-6" />
      <PageHeader
        eyebrow={offline ? "Offline" : undefined}
        title="Choose what people see"
        description="Recommended settings are already chosen. Change anything, then preview — nothing is public until you publish."
      />
      {notices}
      <div className="flex max-w-5xl flex-col gap-8">
        {!state.canPublish.feature ? (
          <Alert tone="info">Public passports are paused right now. Your choices are kept.</Alert>
        ) : !state.canPublish.verifiedAccount ? (
          <Alert tone="info">
            You&apos;ll need one connected, verified social account to publish — it shows the page is really yours.{" "}
            <Link href="/passport/connect" className="text-gold underline-offset-2 hover:underline">
              Connect an account
            </Link>
          </Alert>
        ) : null}
        <AudienceSummary tiers={editing.tiers} />
        <SharingExplainer audience={p.audience} discoverable={p.discoverable} discoveryOn={discoveryOn} />
        <PhotoForm hasPhoto={hasPhoto} live={false} />
        <VisibilityForm
          tiers={editing.tiers}
          bio={editing.bio}
          includePrivateInTotals={editing.includePrivateInTotals}
          open={open}
          photoSrc={hasPhoto ? "/passport/sharing/photo" : null}
          submitLabel="Save and preview"
          live={false}
        />
        {offline ? (
          <ListGroup label="While your page is offline">
            <ListRow href="/passport/sharing/unlock" label="Who can unlock" detail="Codes and verified brands" />
            <ListRow href="/passport/sharing/log" label="Access log" detail="Who unlocked your Passport, and when" />
          </ListGroup>
        ) : null}
        <p className="text-footnote text-ink-muted">{NOT_CREDIT_NOTE}</p>
      </div>
    </>
  );
}

/** Live: a short management page. Pending changes come first; viewing the page never asks to republish. */
function LiveSharing({
  state,
  notices,
  discoveryOn,
}: {
  state: SharingState;
  notices: React.ReactNode;
  discoveryOn: boolean;
}) {
  const p = state.passport;
  const slug = p.slug!;
  const pending = state.content.differences;
  const unlockDetail =
    p.audience === "code_holders_and_verified_brands" ? "Code holders and verified brands" : "Only code holders";
  return (
    <>
      <PageHeader
        title="Sharing"
        description="Your public Passport is live. Change what people see, who can unlock more, or take it offline."
        action={<StatusBadge tone="success">Live</StatusBadge>}
      />
      {notices}
      <div className="flex max-w-3xl flex-col gap-8">
        {pending ? (
          <div className="flex flex-col gap-4">
            <Alert tone="warning" title="You have changes that aren't live yet">
              {draftSummary(pending).join(" · ")}. Your live page shows the previous version until you publish.
            </Alert>
            <FormFooter>
              <Button asChild size="lg">
                <Link href="/passport/sharing/preview">Review and publish changes</Link>
              </Button>
            </FormFooter>
          </div>
        ) : null}

        <div className="flex flex-col gap-4">
          <ListGroup id="live-link" label="Your public link">
            <ListRow href={`/p/${slug}`} label={`/p/${slug}`} detail="Opens your live page as the public sees it" />
            <ListRow
              href="/passport/sharing/preview"
              label="Preview your page"
              detail="Public view and unlocked view"
            />
          </ListGroup>
          <CopyButton value={new URL(`/p/${slug}`, getServerEnv().APP_URL).toString()} label="Copy link" />
        </div>

        <AudienceSummary tiers={state.content.live.tiers} label="Live now" />
        <SharingExplainer audience={p.audience} discoverable={p.discoverable} discoveryOn={discoveryOn} />

        <ListGroup label="Manage">
          <ListRow href="/passport/sharing/edit" label="What people see" detail="Bio, photo and who sees each part" />
          <ListRow href="/passport/sharing/unlock" label="Who can unlock" detail={unlockDetail} />
          <ListRow
            href="/passport/sharing/codes"
            label="Access codes"
            detail={state.consents.passportUnlock ? "Create, see and revoke codes" : "Choose who can unlock first"}
          />
          <ListRow href="/passport/sharing/log" label="Access log" detail="Who unlocked your Passport, and when" />
          <ListRow
            href="/passport/sharing/link"
            label="Link and search engines"
            detail={p.indexable ? "Search engines may list your page" : "Search engines are asked not to list it"}
          />
        </ListGroup>

        <form action={unpublishAction}>
          <Button type="submit" variant="secondary" className="h-touch">
            Take my Passport offline
          </Button>
        </form>
        <p className="text-footnote text-ink-muted">{NOT_CREDIT_NOTE}</p>
      </div>
    </>
  );
}
