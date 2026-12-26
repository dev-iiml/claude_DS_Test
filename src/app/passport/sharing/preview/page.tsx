import Link from "next/link";
import type { Metadata } from "next";

import { BackLink, FormFooter, PageHeader, ProgressSteps } from "@/components/creatorco";
import { SubmitButton } from "@/components/creatorco/submit-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { ownerPreviewMaterial } from "@/modules/public-passport/page-service";
import { getSharingState } from "@/modules/public-passport/settings-service";

import { requireMember } from "../../../_lib/member";
import { CreatorShell } from "../../../_components/creator-shell";
import { discardChangesAction, publishChangesAction } from "../actions";
import { PreviewPanel } from "../forms";
import { draftSummary, one, SHARING_STEPS } from "../_lib";
import { SharingNotices } from "../_parts";

export const metadata: Metadata = { title: "Preview" };

/**
 * Three cases, one view model:
 * - not live: step 2 of 3, then "Continue to publish";
 * - live with a pending draft: your changes vs live now, "Publish changes" (or discard);
 * - live, nothing pending: the live page — and never a publish button.
 */
export default async function SharingPreviewPage({ searchParams }: PageProps<"/passport/sharing/preview">) {
  const { user } = await requireMember();
  const db = getDb();
  const q = await searchParams;
  const state = await getSharingState(db, user.userId);
  const p = state.passport;
  const now = new Date();
  const { editing, live, draft, differences } = state.content;
  const photoSrc = (c: typeof editing, version: "draft" | "live") =>
    c.photo?.scan === "clean" ? `/passport/sharing/photo${version === "live" ? "?version=live" : ""}` : null;
  const notices = <SharingNotices notice={one(q, "notice")} error={one(q, "error")} />;

  if (!state.published) {
    const open = await ownerPreviewMaterial(db, p, now, editing);
    return (
      <CreatorShell>
        <BackLink href="/passport/sharing" label="Visibility" />
        <ProgressSteps steps={SHARING_STEPS} currentKey="preview" label="Sharing steps" className="mb-6" />
        <PageHeader
          title="Preview"
          description="This is your page as people will see it. Switch between what everyone sees and what someone you unlock sees."
        />
        {notices}
        <div className="flex max-w-3xl flex-col gap-6">
          {open ? (
            <PreviewPanel draft={{ open, tiers: editing.tiers, photoSrc: photoSrc(editing, "draft") }} />
          ) : (
            <Alert tone="info">Your Passport preview isn&apos;t available right now.</Alert>
          )}
          <FormFooter>
            <Button asChild size="lg">
              <Link href="/passport/sharing/publish">Continue to publish</Link>
            </Button>
          </FormFooter>
        </div>
      </CreatorShell>
    );
  }

  const [draftOpen, liveOpen] = await Promise.all([
    draft ? ownerPreviewMaterial(db, p, now, editing) : null,
    ownerPreviewMaterial(db, p, now, live),
  ]);
  const liveView = liveOpen ? { open: liveOpen, tiers: live.tiers, photoSrc: photoSrc(live, "live") } : undefined;

  if (draft && draftOpen && differences) {
    return (
      <CreatorShell>
        <BackLink href="/passport/sharing" label="Sharing" />
        <PageHeader
          title="Preview changes"
          description="Compare your changes with what your live page shows now, then publish them."
        />
        {notices}
        <div className="flex max-w-3xl flex-col gap-6">
          <Alert tone="info" title="Not live yet">
            {draftSummary(differences).join(" · ")}.
          </Alert>
          <PreviewPanel
            draft={{ open: draftOpen, tiers: editing.tiers, photoSrc: photoSrc(editing, "draft") }}
            live={liveView}
          />
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="secondary" className="h-touch">
              <Link href="/passport/sharing/edit">Keep editing</Link>
            </Button>
            <form action={discardChangesAction}>
              <SubmitButton variant="ghost" className="h-touch" pendingLabel="Discarding…">
                Discard changes
              </SubmitButton>
            </form>
          </div>
          <form action={publishChangesAction}>
            <FormFooter>
              <SubmitButton size="lg" pendingLabel="Publishing…">
                Publish changes
              </SubmitButton>
            </FormFooter>
          </form>
        </div>
      </CreatorShell>
    );
  }

  return (
    <CreatorShell>
      <BackLink href="/passport/sharing" label="Sharing" />
      <PageHeader title="Your live page" description="What people see right now. There are no unpublished changes." />
      {notices}
      <div className="flex max-w-3xl flex-col gap-6">
        {liveView ? (
          <PreviewPanel draft={liveView} />
        ) : (
          <Alert tone="info">Your Passport preview isn&apos;t available right now.</Alert>
        )}
        <div className="flex flex-wrap gap-3">
          {p.slug ? (
            <Button asChild variant="secondary" className="h-touch">
              <Link href={`/p/${p.slug}`}>Open public page</Link>
            </Button>
          ) : null}
          <Button asChild variant="ghost" className="h-touch">
            <Link href="/passport/sharing/edit">Change what people see</Link>
          </Button>
        </div>
      </div>
    </CreatorShell>
  );
}
