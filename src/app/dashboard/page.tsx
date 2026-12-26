import Link from "next/link";
import type { Metadata } from "next";

import {
  CreatorStatusBadge,
  ListGroup,
  ListRow,
  MembershipCard,
  PageHeader,
  SectionHeading,
  StatusBadge,
} from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { listOpportunitiesForCreator } from "@/modules/access";
import { OPPORTUNITY_KIND_LABELS } from "@/modules/access/presentation";
import { getCreatorDashboard } from "@/modules/creator-profile/queries";
import { getOpenApplication, listApplications } from "@/modules/financial-eligibility/application-service";
import { getCreatorLenderView } from "@/modules/lending";
import { FEATURE_COPY, formatFeatureValue } from "@/modules/professional-graph/presentation";
import { getPointsSummary } from "@/modules/rewards/ledger-service";
import { formatPoints } from "@/modules/rewards/rules";

import { requireMember } from "../_lib/member";
import { lenderBadge } from "../eligibility/_lib/lender-badge";
import { CreatorShell } from "../_components/creator-shell";

export const metadata: Metadata = { title: "Home" };

const HIGHLIGHTS = ["professional_longevity_months", "total_audience", "engagement_rate_3m"] as const;

export default async function HomePage({ searchParams }: PageProps<"/dashboard">) {
  const { user, passport } = await requireMember();
  const view = await getCreatorDashboard(getDb(), user.userId);
  const openCheck = await getOpenApplication({ db: getDb() }, user.userId);
  // The latest check shared with a partner lender (its decision, once reviewed). Looked up even when a newer check is
  // open, so starting a new check never hides an offer or decision on an earlier one.
  const sentCheck = (await listApplications(getDb(), user.userId)).find((a) => a.status === "submitted") ?? null;
  const sentView = sentCheck
    ? await getCreatorLenderView(getDb(), { userId: user.userId, applicationId: sentCheck.id })
    : null;
  const sentBadge = sentView ? lenderBadge(sentView) : null;
  const simulatedPilot = sentView !== null && "simulated" in sentView && sentView.simulated === true;
  const [opportunities, points] = await Promise.all([
    listOpportunitiesForCreator(getDb(), { userId: user.userId, creatorId: passport.creatorId }),
    getPointsSummary(getDb(), passport.creatorId, 0),
  ]);
  // What the creator can act on first; tier-locked and full ones after.
  const rank = (a: string) => (a === "open" || a === "requested" || a === "approved" ? 0 : 1);
  const featured = [...opportunities].sort((a, b) => rank(a.availability) - rank(b.availability)).slice(0, 3);
  const { welcome } = await searchParams;

  const sentLink =
    sentCheck && sentBadge ? (
      <Link href={`/eligibility/${sentCheck.id}`}>
        {sentBadge.label === "Offer ready"
          ? "View your offer"
          : sentBadge.actionable
            ? "View the decision"
            : "View your check"}
      </Link>
    ) : null;
  const openLink = (className?: string) => (
    <Link
      href={openCheck?.status === "inputs_ready" ? `/eligibility/${openCheck.id}` : "/eligibility"}
      className={className}
    >
      {openCheck?.status === "inputs_ready"
        ? "Review and share"
        : openCheck
          ? sentCheck
            ? "Continue your new check"
            : "Continue your check"
          : "Check financial eligibility"}
    </Link>
  );

  const connected = passport.accounts.filter((a) => a.status === "connected").length;
  const declared = passport.connectablePlatforms.find((p) => p.declaredHandle);
  // Profile details (asked in onboarding) and verification (connecting an account) are separate states.
  const missingDetails = view ? view.completion.items.filter((i) => !i.done && i.key !== "connected") : [];
  const nextSteps = [
    connected === 0 && {
      href: declared ? `/passport/connect?platform=${declared.code}` : "/passport/connect",
      label: declared ? `Connect ${declared.label} to verify your creator activity` : "Connect a creator account",
      detail: "Until then, your activity shows as self-declared.",
    },
    !passport.consents.professionalAnalytics && {
      href: "/passport/signals",
      label: "Turn on professional signals",
      detail: "Optional. See how your creator business is trending.",
    },
    missingDetails.length > 0 && {
      href: "/passport",
      label: "Add missing profile details",
      detail: missingDetails.map((i) => i.label).join(", "),
    },
  ].filter((s): s is { href: string; label: string; detail: string } => Boolean(s));

  const highlights = passport.graph
    ? HIGHLIGHTS.map((key) => {
        const f = passport.graph!.features.find((x) => x.key === key);
        return { key, label: FEATURE_COPY[key].label, value: formatFeatureValue(key, f?.value ?? null) };
      })
    : null;

  return (
    <CreatorShell>
      <PageHeader eyebrow="Welcome back" title={passport.displayName} />

      {welcome ? (
        <Alert tone="success" className="mb-6">
          Your Creator Professional Profile is created. Welcome to CreatorCo.
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <div className="flex flex-col gap-4">
          <Link href="/passport" className="block rounded-xl">
            {/* Visible content stays part of the name (WCAG 2.5.3 label in name). */}
            <span className="sr-only">Open your Creator Passport: </span>
            <MembershipCard
              displayName={passport.displayName}
              handle={passport.handle}
              tier={passport.tier}
              memberSince={passport.memberSince}
              memberNumber={passport.memberNumber}
            />
          </Link>
          <p className="px-1 text-footnote text-ink-muted">
            {missingDetails.length ? "Profile details missing" : "Profile created"} ·{" "}
            {connected > 0 ? "Creator activity verified" : "Creator activity not verified yet"}
          </p>
        </div>

        <div className="flex flex-col gap-8">
          {nextSteps.length ? (
            <ListGroup id="next" label="Next steps">
              {nextSteps.map((s) => (
                <ListRow key={s.href} href={s.href} label={s.label} detail={s.detail} />
              ))}
            </ListGroup>
          ) : null}

          {highlights ? (
            <ListGroup
              id="signals"
              label="Professional signals"
              action={
                <Link href="/passport/signals" className="text-subhead text-gold">
                  See all
                </Link>
              }
              footer="About your creator business — not a credit score."
            >
              {highlights.map((h) => (
                <ListRow key={h.key} label={h.label} value={h.value} />
              ))}
            </ListGroup>
          ) : null}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Creator Status</CardTitle>
              <CreatorStatusBadge tier={passport.tier} />
            </div>
            <CardDescription>Your professional standing in the network.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-4">
            <p className="text-subhead text-ink-muted">
              Built from verified activity, longevity, reach, engagement and consistency. It never affects financial
              eligibility.
            </p>
            <Button asChild variant="secondary" size="sm">
              <Link href="/passport/status">See how Status works</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Financial eligibility</CardTitle>
              {sentBadge && (sentBadge.actionable || !openCheck) ? (
                <StatusBadge tone={sentBadge.tone}>{sentBadge.label}</StatusBadge>
              ) : openCheck ? (
                <StatusBadge tone={openCheck.status === "inputs_ready" ? "brand" : "info"}>
                  {openCheck.status === "inputs_ready" ? "Ready to share" : "In progress"}
                </StatusBadge>
              ) : null}
            </div>
            <CardDescription>
              {simulatedPilot
                ? "Simulated pilot — illustrative terms only. No loan will be made."
                : "Optional, with its own separate consent."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-4">
            <p className="text-subhead text-ink-muted">
              Any eligibility shown will be a CreatorCo recommendation, subject to partner-lender approval.
            </p>
            {/* An offer or decision on a shared check comes first; an open check is the other action. */}
            <div className="flex flex-wrap items-center gap-3">
              {sentLink && (sentBadge?.actionable || !openCheck) ? (
                <>
                  <Button asChild variant="secondary" size="sm">
                    {sentLink}
                  </Button>
                  {openCheck ? openLink("text-subhead text-gold") : null}
                </>
              ) : (
                <>
                  <Button asChild variant="secondary" size="sm">
                    {openLink()}
                  </Button>
                  {sentLink ? (
                    <Link href={`/eligibility/${sentCheck!.id}`} className="text-subhead text-gold">
                      View your shared check
                    </Link>
                  ) : null}
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="access-heading" className="mt-10">
        <div className="mb-3 flex items-end justify-between gap-3">
          <SectionHeading id="access-heading">Access</SectionHeading>
          <Link href="/access" className="text-subhead text-gold">
            See all
          </Link>
        </div>
        {opportunities.length ? (
          <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {featured.map((o) => (
              <li key={o.id} className="w-[72%] shrink-0 snap-start sm:w-auto">
                <Link
                  href={`/access/${o.id}`}
                  className="block h-full rounded-card bg-surface p-5 ring-1 ring-line ring-inset"
                >
                  <p className="text-footnote font-semibold tracking-[var(--tracking-eyebrow)] text-gold uppercase">
                    {OPPORTUNITY_KIND_LABELS[o.kind]}
                  </p>
                  <p className="mt-3 text-title-3 leading-tight font-semibold tracking-tight">{o.title}</p>
                  <p className="mt-1 text-subhead text-ink-muted">{o.brand.name}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-subhead text-ink-muted">Nothing open right now.</p>
        )}
        <p className="mt-2 text-footnote text-ink-subtle">
          <Link href="/access/points" className="text-gold underline underline-offset-2">
            {formatPoints(points.balance)} available
          </Link>{" "}
          · Preview with sample brands.
        </p>
      </section>
    </CreatorShell>
  );
}
