import Link from "next/link";
import type { Metadata } from "next";

import { EmptyState, ListGroup, ListRow, PageHeader, StatusBadge } from "@/components/creatorco";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { listRequestsForCreator } from "@/modules/access";
import { isPendingRequest } from "@/modules/access/domain";

import { requireMember } from "../../_lib/member";
import { CreatorShell } from "../../_components/creator-shell";
import { SectionNav } from "../../_components/section-nav";
import { ACCESS_SECTIONS, dayMonth, fullDate, isActiveRequest, requestBadge } from "../_lib/present";

export const metadata: Metadata = { title: "My requests" };

/** Every request the creator made: what's still moving, then the history. Each row opens its opportunity. */
export default async function MyRequestsPage() {
  const { user } = await requireMember();
  const requests = await listRequestsForCreator(getDb(), user.userId);
  // A question waiting for the creator's reply comes first.
  const active = requests
    .filter(isActiveRequest)
    .sort((a, b) => Number(b.status === "needs_info") - Number(a.status === "needs_info"));
  const history = requests.filter((r) => !isActiveRequest(r));
  const pending = requests.filter((r) => isPendingRequest(r.status)).length;

  const row = (r: (typeof requests)[number]) => {
    const badge = requestBadge(r);
    const when = r.closedAt ?? r.completedAt;
    return (
      <ListRow
        key={r.id}
        href={`/access/${r.opportunityId}`}
        label={r.title}
        detail={`${r.brandName} · requested ${dayMonth.format(r.requestedAt)}${
          isPendingRequest(r.status) && r.pointsHeld > 0 ? ` · ${r.pointsHeld} points held` : ""
        }${when && !isActiveRequest(r) ? ` · ${fullDate.format(when)}` : ""}`}
        accessory={<StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
      />
    );
  };

  return (
    <CreatorShell>
      <SectionNav label="Access sections" links={ACCESS_SECTIONS(pending)} current="/access/requests" />
      <PageHeader
        title="My requests"
        description="Requests you've made, and what happened to each. Points held for a request come back if it isn't approved."
      />
      <div className="flex max-w-2xl flex-col gap-8">
        {requests.length === 0 ? (
          <EmptyState
            title="No requests yet"
            description="When you request an opportunity, you can follow it here."
            action={
              <Button asChild variant="secondary">
                <Link href="/access">Browse opportunities</Link>
              </Button>
            }
          />
        ) : null}
        {active.length ? (
          <ListGroup id="active" label="In progress">
            {active.map(row)}
          </ListGroup>
        ) : null}
        {history.length ? (
          <ListGroup
            id="history"
            label="History"
            footer="Declined, cancelled and expired requests returned their points."
          >
            {history.map(row)}
          </ListGroup>
        ) : null}
      </div>
    </CreatorShell>
  );
}
