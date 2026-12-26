import Link from "next/link";
import type { Metadata } from "next";

import { EmptyState, PageHeader, StatusBadge } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { listRequestsForCreator, listSavedForCreator } from "@/modules/access";
import { isPendingRequest } from "@/modules/access/domain";
import { OPPORTUNITY_KIND_LABELS } from "@/modules/access/presentation";

import { requireMember } from "../../_lib/member";
import { CreatorShell } from "../../_components/creator-shell";
import { SectionNav } from "../../_components/section-nav";
import { SaveToggle } from "../_components/save-toggle";
import { ACCESS_SECTIONS, availabilityBadge, costLabel, fullDate } from "../_lib/present";

export const metadata: Metadata = { title: "Saved" };

const NOTICES: Record<string, string> = { unsaved: "Removed from Saved." };

/** The creator's private saved list (D3). Only they see it. */
export default async function SavedPage({ searchParams }: PageProps<"/access/saved">) {
  const { user, passport } = await requireMember();
  const db = getDb();
  const [saved, requests] = await Promise.all([
    listSavedForCreator(db, { userId: user.userId, creatorId: passport.creatorId }),
    listRequestsForCreator(db, user.userId),
  ]);
  const pending = requests.filter((r) => isPendingRequest(r.status)).length;
  const q = await searchParams;
  const notice = typeof q.notice === "string" ? NOTICES[q.notice] : undefined;

  return (
    <CreatorShell>
      <SectionNav label="Access sections" links={ACCESS_SECTIONS(pending)} current="/access/saved" />
      <PageHeader title="Saved" description="Opportunities you saved for later. Only you can see this list." />
      {notice ? (
        <Alert tone="success" className="mb-6">
          {notice}
        </Alert>
      ) : null}
      {saved.length ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Saved opportunities">
          {saved.map((o) => {
            const badge = availabilityBadge(o);
            return (
              <li key={o.id} className="flex flex-col rounded-card bg-surface ring-1 ring-line ring-inset">
                <Link href={`/access/${o.id}`} className="flex flex-1 flex-col gap-4 p-5 pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-footnote font-semibold tracking-[var(--tracking-eyebrow)] text-gold uppercase">
                      {OPPORTUNITY_KIND_LABELS[o.kind]}
                    </p>
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                  </div>
                  <div>
                    <p className="line-clamp-2 text-title-2 leading-tight font-semibold tracking-tight">{o.title}</p>
                    <p className="mt-1 text-subhead text-ink-muted">
                      {o.brand.name}
                      {o.brand.isSample ? " · Sample brand" : ""}
                    </p>
                  </div>
                  <p className="flex items-center justify-between text-footnote text-ink-subtle">
                    <span>{costLabel(o.pointsCost)}</span>
                    <span>Closes {fullDate.format(o.closesAt)}</span>
                  </p>
                </Link>
                <div className="border-t border-line px-5">
                  <SaveToggle opportunityId={o.id} saved back="saved" />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          title="Nothing saved yet"
          description="Open an opportunity and choose Save for later to keep it here."
          action={
            <Button asChild variant="secondary">
              <Link href="/access">Browse opportunities</Link>
            </Button>
          }
        />
      )}
    </CreatorShell>
  );
}
