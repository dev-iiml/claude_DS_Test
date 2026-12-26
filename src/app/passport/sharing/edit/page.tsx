import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BackLink, PageHeader } from "@/components/creatorco";
import { getDb } from "@/db";
import { ownerPreviewMaterial } from "@/modules/public-passport/page-service";
import { getSharingState } from "@/modules/public-passport/settings-service";

import { requireMember } from "../../../_lib/member";
import { CreatorShell } from "../../../_components/creator-shell";
import { VisibilityForm } from "../forms";
import { one } from "../_lib";
import { PhotoForm, SharingNotices } from "../_parts";

export const metadata: Metadata = { title: "What people see" };

/** Live page only: edit what it shows. Showing less applies at once; the rest waits in the draft. */
export default async function EditSharingPage({ searchParams }: PageProps<"/passport/sharing/edit">) {
  const { user } = await requireMember();
  const db = getDb();
  const q = await searchParams;
  const state = await getSharingState(db, user.userId);
  if (!state.published) redirect("/passport/sharing");
  const editing = state.content.editing;
  const open = await ownerPreviewMaterial(db, state.passport, new Date(), editing);
  const hasPhoto = editing.photo?.scan === "clean";
  return (
    <CreatorShell>
      <BackLink href="/passport/sharing" label="Sharing" />
      <PageHeader
        title="What people see"
        description={
          state.content.draft
            ? "You're editing your unpublished changes. Your live page stays as it is until you publish."
            : "Your live page stays as it is until you publish — except anything you hide or remove, which applies straight away."
        }
      />
      <SharingNotices notice={one(q, "notice")} error={one(q, "error")} />
      <div className="flex max-w-5xl flex-col gap-8">
        <section aria-labelledby="photo-heading" className="flex flex-col gap-3">
          <h2 id="photo-heading" className="text-headline font-semibold">
            Photo
          </h2>
          <PhotoForm hasPhoto={hasPhoto} live />
        </section>
        <VisibilityForm
          tiers={editing.tiers}
          bio={editing.bio}
          includePrivateInTotals={editing.includePrivateInTotals}
          open={open}
          photoSrc={hasPhoto ? "/passport/sharing/photo" : null}
          submitLabel="Save changes"
          live
        />
      </div>
    </CreatorShell>
  );
}
