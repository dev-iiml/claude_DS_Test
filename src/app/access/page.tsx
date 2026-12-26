import Link from "next/link";
import type { Metadata } from "next";

import { CreatorStatusBadge, EmptyState, PageHeader, StatusBadge } from "@/components/creatorco";
import { getDb } from "@/db";
import { listOpportunitiesForCreator, listRequestsForCreator } from "@/modules/access";
import { hasAnsweredInterests } from "@/modules/creator-profile/queries";
import {
  ACCESS_SHOW,
  ACCESS_SHOW_LABELS,
  ACCESS_SORTS,
  ACCESS_SORT_LABELS,
  accessBrowseSchema,
  browseOpportunities,
} from "@/modules/access/browse";
import { OPPORTUNITY_KINDS, isPendingRequest } from "@/modules/access/domain";
import { firstParam } from "@/modules/passport/activity-query";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { OPPORTUNITY_KIND_LABELS } from "@/modules/access/presentation";
import { getPointsSummary } from "@/modules/rewards/ledger-service";
import { formatPoints } from "@/modules/rewards/rules";

import { requireMember } from "../_lib/member";
import { CreatorShell } from "../_components/creator-shell";
import { SectionNav } from "../_components/section-nav";

import { ACCESS_SECTIONS, availabilityBadge, costLabel, fullDate } from "./_lib/present";

export const metadata: Metadata = { title: "Access" };

export default async function AccessPage({ searchParams }: PageProps<"/access">) {
  const { user, passport } = await requireMember();
  const db = getDb();
  const [all, requests, points, answeredInterests] = await Promise.all([
    listOpportunitiesForCreator(db, { userId: user.userId, creatorId: passport.creatorId }),
    listRequestsForCreator(db, user.userId),
    getPointsSummary(db, passport.creatorId, 0),
    hasAnsweredInterests(db, passport.creatorId),
  ]);

  const raw = await searchParams;
  const interestsNotice = firstParam(raw.notice) === "interests";
  const b = accessBrowseSchema.parse({
    q: firstParam(raw.q) || undefined,
    kind: firstParam(raw.kind) || undefined,
    category: firstParam(raw.category) || undefined,
    show: firstParam(raw.show) || undefined,
    sort: firstParam(raw.sort) || undefined,
    page: firstParam(raw.page) || undefined,
  });
  const { items: opportunities, total, categories, pages } = browseOpportunities(all, b);
  const filtered = Boolean(b.q || b.kind || b.category || b.show !== "all");
  // Filters other than search live behind one disclosure; it opens by itself when one of them is in use.
  const activeFilters = [
    b.kind,
    b.category,
    b.show !== "all" ? b.show : null,
    b.sort !== "recommended" ? b.sort : null,
  ].filter(Boolean).length;
  const pending = requests.filter((r) => isPendingRequest(r.status)).length;
  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (b.q) p.set("q", b.q);
    if (b.kind) p.set("kind", b.kind);
    if (b.category) p.set("category", b.category);
    if (b.show !== "all") p.set("show", b.show);
    if (b.sort !== "recommended") p.set("sort", b.sort);
    if (page > 1) p.set("page", String(page));
    const qs = p.toString();
    return qs ? `/access?${qs}` : "/access";
  };

  return (
    <CreatorShell>
      <SectionNav label="Access sections" links={ACCESS_SECTIONS(pending)} current="/access" />
      <PageHeader
        title="Access"
        description="Brand programmes, PR and experiences for working creators."
        action={<StatusBadge tone="brand">Preview</StatusBadge>}
      />

      <div className="-mt-3 mb-5 flex flex-wrap items-center justify-between gap-x-4 text-footnote text-ink-muted">
        <p className="flex flex-wrap items-center gap-x-1.5">
          <Link href="/access/points" className="flex min-h-touch items-center text-gold">
            {formatPoints(points.balance)} available
          </Link>
          {points.onHold > 0 ? (
            <span className="whitespace-nowrap">· {formatPoints(points.onHold)} held for requests</span>
          ) : null}
        </p>
        <Link href="/passport/status" className="flex min-h-touch items-center">
          <CreatorStatusBadge tier={passport.tier} />
        </Link>
      </div>

      {interestsNotice ? (
        <Alert tone="success" className="mb-5">
          Your interests were saved.
        </Alert>
      ) : !answeredInterests ? (
        <Alert tone="info" title="What interests you?" className="mb-5">
          Optional. Tell us the brand programmes and experiences you&apos;d like, so we can show what fits.{" "}
          <Link href="/passport/edit/interests?from=access" className="text-gold underline underline-offset-2">
            Choose interests
          </Link>
        </Alert>
      ) : null}

      <form
        method="get"
        action="/access"
        role="search"
        aria-label="Filter opportunities"
        className="mb-6 flex flex-col gap-3"
      >
        <label className="flex flex-col gap-1">
          <span className="text-footnote text-ink-muted">Search</span>
          <Input
            name="q"
            type="search"
            defaultValue={b.q ?? ""}
            placeholder="Brand, title or category"
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>
        <details open={activeFilters > 0} className="group rounded-card bg-surface ring-1 ring-line ring-inset">
          <summary className="flex min-h-touch cursor-pointer list-none items-center justify-between gap-3 px-4 text-subhead [&::-webkit-details-marker]:hidden">
            <span>
              Filters and sort
              {activeFilters ? <span className="ml-1.5 text-gold">{activeFilters}</span> : null}
            </span>
            <span aria-hidden="true" className="text-ink-subtle transition-transform group-open:rotate-90">
              ›
            </span>
          </summary>
          <div className="grid grid-cols-2 gap-3 px-4 pt-1 pb-4 sm:grid-cols-4">
            <label className="flex flex-col gap-1">
              <span className="text-footnote text-ink-muted">Type</span>
              <NativeSelect name="kind" defaultValue={b.kind ?? ""}>
                <option value="">All types</option>
                {OPPORTUNITY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {OPPORTUNITY_KIND_LABELS[k]}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-footnote text-ink-muted">Category</span>
              <NativeSelect name="category" defaultValue={b.category ?? ""}>
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-footnote text-ink-muted">Show</span>
              <NativeSelect name="show" defaultValue={b.show}>
                {ACCESS_SHOW.map((v) => (
                  <option key={v} value={v}>
                    {ACCESS_SHOW_LABELS[v]}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-footnote text-ink-muted">Sort by</span>
              <NativeSelect name="sort" defaultValue={b.sort}>
                {ACCESS_SORTS.map((v) => (
                  <option key={v} value={v}>
                    {ACCESS_SORT_LABELS[v]}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </div>
        </details>
        <div className="flex items-center justify-between gap-3">
          <p className="text-footnote text-ink-subtle" aria-live="polite">
            {total} {total === 1 ? "opportunity" : "opportunities"}
            {filtered ? " match" : ""}
          </p>
          <div className="flex items-center gap-3">
            {filtered || b.sort !== "recommended" ? (
              <Link href="/access" className="flex min-h-touch items-center text-subhead text-gold">
                Clear
              </Link>
            ) : null}
            <Button type="submit" variant="secondary" size="sm" className="h-touch">
              Apply
            </Button>
          </div>
        </div>
      </form>

      {opportunities.length ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Opportunities">
          {opportunities.map((o) => {
            const badge = availabilityBadge(o);
            return (
              <li key={o.id}>
                <Link
                  href={`/access/${o.id}`}
                  className="flex h-full min-h-[200px] flex-col justify-between gap-4 rounded-card bg-surface p-5 ring-1 ring-line ring-inset"
                >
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
                    <span>
                      {costLabel(o.pointsCost)}
                      {o.saved ? " · Saved" : ""}
                    </span>
                    <span>Closes {fullDate.format(o.closesAt)}</span>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {opportunities.length && pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-subhead">
          {b.page > 1 ? (
            <Link href={pageHref(b.page - 1)} className="flex min-h-touch items-center text-gold">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-subtle">
            Page {Math.min(b.page, pages)} of {pages}
          </span>
          {b.page < pages ? (
            <Link href={pageHref(b.page + 1)} className="flex min-h-touch items-center text-gold">
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      {opportunities.length === 0 ? (
        <EmptyState
          title={filtered ? "Nothing matches these filters" : "Nothing open right now"}
          description={
            filtered
              ? "Try another type or category, or clear the filters."
              : "New opportunities appear here when they open."
          }
        />
      ) : null}

      <p className="mt-6 max-w-prose text-footnote text-ink-subtle">
        Preview: every brand and opportunity here is a sample. Requests are reviewed by CreatorCo, but nothing is sent
        to a brand and nothing is fulfilled. Creator Points are simulated membership points with no cash value.
      </p>
    </CreatorShell>
  );
}
