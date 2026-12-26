import Link from "next/link";
import type { Metadata } from "next";

import { EmptyState, ListGroup, ListRow, PageHeader, StatusBadge } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FEATURE_COPY, formatFeatureValue } from "@/modules/professional-graph/presentation";
import type { FeatureKey } from "@/modules/professional-graph/engine";

import { requireMember } from "@/app/_lib/member";
import { CreatorShell } from "@/app/_components/creator-shell";
import { PASSPORT_SECTIONS, SectionNav } from "@/app/_components/section-nav";

import { EnableSignalsForm } from "./enable-form";

export const metadata: Metadata = { title: "Insights" };

const GROUPS = [
  { key: "career", label: "Career" },
  { key: "audience", label: "Audience" },
  { key: "consistency", label: "Consistency" },
  { key: "authenticity", label: "Authenticity" },
  { key: "brand_work", label: "Brand work" },
] as const;

const SOURCE_LABEL: Record<string, string> = { verified: "Verified", declared: "Added by you", derived: "Calculated" };

/** The few measures a creator looks for first (Dec 2026); everything else opens on demand, with source and confidence. */
const HEADLINE: FeatureKey[] = [
  "professional_longevity_months",
  "total_audience",
  "engagement_rate_3m",
  "verified_brand_count",
];
const SOURCE_TONE = { verified: "success", declared: "neutral", derived: "info" } as const;

const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export default async function SignalsPage({ searchParams }: PageProps<"/passport/signals">) {
  const { passport } = await requireMember();
  const q = await searchParams;
  const { graph } = passport;
  const on = passport.consents.professionalAnalytics;

  return (
    <CreatorShell>
      <SectionNav label="Passport sections" links={PASSPORT_SECTIONS} current="/passport/signals" />
      <PageHeader
        title="Insights"
        description="How your creator business is trending, from your connected accounts and verified brand work."
      />

      {q.enabled ? (
        <Alert tone="success" className="mb-6">
          Insights are on.
        </Alert>
      ) : null}

      <div className="max-w-2xl">
        {!on ? (
          passport.consents.analyticsDefinition ? (
            <div className="flex flex-col gap-6">
              <ListGroup id="what-you-see" label="What you’ll see">
                <ListRow label="Career" detail="How long you’ve been creating, and how steadily you post." />
                <ListRow label="Audience" detail="Reach and engagement across your connected accounts." />
                <ListRow label="Consistency" detail="Platform mix and how stable your growth has been." />
                <ListRow label="Authenticity" detail="Signs that your audience and engagement are genuine." />
              </ListGroup>
              <EnableSignalsForm definition={passport.consents.analyticsDefinition} />
            </div>
          ) : (
            <EmptyState title="Not available yet" description="Insights aren't available right now." />
          )
        ) : !graph ? (
          <EmptyState title="No insights yet" description="Connect an account and we'll compute your first insights." />
        ) : (
          <div className="flex flex-col gap-8">
            <ul aria-label="Highlights" className="grid grid-cols-2 gap-3">
              {HEADLINE.map((key) => {
                const f = graph.features.find((x) => x.key === key);
                const copy = FEATURE_COPY[key];
                const noBrandWork = key === "verified_brand_count" && !f?.value;
                return (
                  <li key={key} className="flex flex-col gap-1 rounded-card bg-surface p-4 ring-1 ring-line ring-inset">
                    <span className="text-footnote text-ink-muted">{copy.label}</span>
                    {noBrandWork ? (
                      <Link href="/passport/brand-work" className="text-subhead text-gold">
                        Add brand work
                      </Link>
                    ) : (
                      <span className="text-title-2 font-semibold tracking-tight">
                        {f ? formatFeatureValue(key, f.value) : "—"}
                      </span>
                    )}
                    <span className="text-footnote leading-snug text-ink-subtle">{copy.explain}</span>
                  </li>
                );
              })}
            </ul>

            <details className="group flex flex-col gap-6">
              <summary className="flex min-h-touch cursor-pointer list-none items-center justify-between rounded-card bg-surface px-4 text-subhead ring-1 ring-line ring-inset [&::-webkit-details-marker]:hidden">
                <span>All insights, with where each comes from</span>
                <span aria-hidden="true" className="text-ink-subtle transition-transform group-open:rotate-90">
                  ›
                </span>
              </summary>
              <div className="mt-6 flex flex-col gap-8">
                {GROUPS.map((g) => {
                  const items = graph.features.filter((f) => FEATURE_COPY[f.key as FeatureKey]?.group === g.key);
                  if (!items.length) return null;
                  if (g.key === "brand_work" && !graph.features.find((f) => f.key === "verified_brand_count")?.value) {
                    return (
                      <ListGroup key={g.key} id={`group-${g.key}`} label={g.label}>
                        <ListRow
                          href="/passport/brand-work"
                          label="No verified brand work yet"
                          detail="Add collaborations with brands and back them with documents to see these signals."
                        />
                      </ListGroup>
                    );
                  }
                  return (
                    <ListGroup key={g.key} id={`group-${g.key}`} label={g.label}>
                      {items.map((f) => {
                        const copy = FEATURE_COPY[f.key];
                        return (
                          <ListRow
                            key={f.key}
                            label={copy.label}
                            detail={
                              <span className="flex flex-col gap-1.5">
                                <span>{copy.explain}</span>
                                <span className="flex flex-wrap gap-1.5">
                                  <StatusBadge tone={SOURCE_TONE[f.source as keyof typeof SOURCE_TONE] ?? "neutral"}>
                                    {SOURCE_LABEL[f.source] ?? "Calculated"}
                                  </StatusBadge>
                                  <StatusBadge>{`${f.confidence[0]!.toUpperCase()}${f.confidence.slice(1)} confidence`}</StatusBadge>
                                </span>
                              </span>
                            }
                            value={formatFeatureValue(f.key, f.value)}
                          />
                        );
                      })}
                    </ListGroup>
                  );
                })}
              </div>
            </details>

            <div className="flex flex-col gap-1 px-1 text-footnote leading-snug text-ink-subtle">
              <p>
                Insights describe your creator business. They are not a credit score and are never shared with a
                financial partner without your separate consent.
              </p>
              <p>
                Updated {dateTime.format(graph.computedAt)} · from {graph.snapshotCount} monthly snapshots
              </p>
            </div>
          </div>
        )}

        {on ? (
          <div className="mt-10">
            <Button asChild variant="ghost" className="text-danger">
              <Link href="/account/consents/professional_analytics/withdraw">Turn off professional signals</Link>
            </Button>
          </div>
        ) : null}
      </div>
    </CreatorShell>
  );
}
