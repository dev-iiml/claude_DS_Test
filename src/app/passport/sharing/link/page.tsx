import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BackLink, PageHeader } from "@/components/creatorco";
import { getDb } from "@/db";
import { getSharingState } from "@/modules/public-passport/settings-service";

import { requireMember } from "../../../_lib/member";
import { CreatorShell } from "../../../_components/creator-shell";
import { IndexingForm, SlugForm } from "../forms";
import { one } from "../_lib";
import { SharingNotices } from "../_parts";

export const metadata: Metadata = { title: "Link and search engines" };

/** Live page only: change the link (the old one forwards for 30 days) and search-engine listing. Both apply at once. */
export default async function SharingLinkPage({ searchParams }: PageProps<"/passport/sharing/link">) {
  const { user } = await requireMember();
  const q = await searchParams;
  const state = await getSharingState(getDb(), user.userId);
  if (!state.published || !state.passport.slug) redirect("/passport/sharing");
  return (
    <CreatorShell>
      <BackLink href="/passport/sharing" label="Sharing" />
      <PageHeader title="Link and search engines" description="These apply to your live page straight away." />
      <SharingNotices notice={one(q, "notice")} />
      <div className="flex max-w-3xl flex-col gap-10">
        <section aria-labelledby="search-heading" className="flex flex-col gap-4">
          <h2 id="search-heading" className="text-headline font-semibold">
            Search engines
          </h2>
          <IndexingForm indexable={state.passport.indexable} />
        </section>
        <section aria-labelledby="link-heading" className="flex flex-col gap-4">
          <h2 id="link-heading" className="text-headline font-semibold">
            Your link
          </h2>
          <SlugForm slug={state.passport.slug} />
        </section>
      </div>
    </CreatorShell>
  );
}
