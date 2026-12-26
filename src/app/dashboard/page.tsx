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
import { getDb } from "@/db";
import { listOpportunitiesForCreator, listRequestsForCreator } from "@/modules/access";
import { listRecordsForCreator } from "@/modules/brand-work";
import { OPPORTUNITY_KIND_LABELS } from "@/modules/access/presentation";
import { getCreatorDashboard, hasAnsweredInterests } from "@/modules/creator-profile/queries";
import { getConsentCentre } from "@/modules/privacy/consent-centre";
import { getOpenApplication, listApplications } from "@/modules/financial-eligibility/application-service";
import { getCreatorLenderView } from "@/modules/lending";
import { getPointsSummary } from "@/modules/rewards/ledger-service";
import { formatPoints } from "@/modules/rewards/rules";

import { requireMember } from "../_lib/member";
import { lenderBadge } from "../eligibility/_lib/lender-badge";
import { CreatorShell } from "../_components/creator-shell";
import { buildHomeQueue, isHomeGoal, type QueueItem } from "./_lib/queue";

export const metadata: Metadata = { title: "Home" };

function QueueRow({ item }: { item: QueueItem }) {
  return (
    <ListRow
      href={item.href}
      label={item.label}
      detail={item.detail}
      accessory={<StatusBadge tone={item.badge.tone}>{item.badge.label}</StatusBadge>}
    />
  );
}

export default async function HomePage({ searchParams }: PageProps<"/dashboard">) {
  const { user, passport } = await requireMember();
  const db = getDb();
  // Independent reads in one round; each is scoped to this creator.
  const [view, openCheck, checks, work, requests, opportunities, points, answeredInterests, consents] =
    await Promise.all([
      getCreatorDashboard(db, user.userId),
      getOpenApplication({ db }, user.userId),
      listApplications(db, user.userId),
      listRecordsForCreator(db, user.userId),
      listRequestsForCreator(db, user.userId),
      listOpportunitiesForCreator(db, { userId: user.userId, creatorId: passport.creatorId }),
      getPointsSummary(db, passport.creatorId, 0),
      hasAnsweredInterests(db, passport.creatorId),
      getConsentCentre(db, user.userId),
    ]);
  // The latest check shared with a partner lender — looked up even when a newer check is open, so starting a new
  // check never hides an offer or decision on an earlier one.
  const sentCheck = checks.find((a) => a.status === "submitted") ?? null;
  const sentView = sentCheck
    ? await getCreatorLenderView(db, { userId: user.userId, applicationId: sentCheck.id })
    : null;
  const sentBadge = sentView ? lenderBadge(sentView) : null;
  const simulatedPilot = sentView !== null && "simulated" in sentView && sentView.simulated === true;
  // What the creator can act on first; tier-locked and full ones after.
  const rank = (a: string) => (a === "open" || a === "requested" || a === "approved" ? 0 : 1); // "requested" = any pending state
  const featured = [...opportunities].sort((a, b) => rank(a.availability) - rank(b.availability)).slice(0, 3);
  const { welcome, goal } = await searchParams;

  const connected = passport.accounts.filter((a) => a.status === "connected").length;
  const declared = passport.connectablePlatforms.find((p) => p.declaredHandle) ?? null;
  // Profile details (asked in onboarding) and verification (connecting an account) are separate states.
  const missingAll = view ? view.completion.items.filter((i) => !i.done && i.key !== "connected") : [];
  // Professional interests are optional (asked in Access), so they never make the profile "missing details".
  const missingDetails = missingAll.filter((i) => i.key !== "interests");

  const queue = buildHomeQueue({
    work: work.map((r) => ({
      id: r.id,
      title: r.brandName ?? r.endBrandName,
      status: r.verificationStatus,
      message: r.message,
      updatedAt: r.verifiedAt ?? r.submittedAt ?? r.createdAt,
    })),
    requests,
    openCheck: openCheck
      ? { id: openCheck.id, status: openCheck.status as "draft" | "inputs_ready", updatedAt: openCheck.updatedAt }
      : null,
    sharedCheck:
      sentCheck && sentBadge && sentView
        ? {
            id: sentCheck.id,
            badge: sentBadge,
            offerExpiresAt: sentView.stage === "decided" ? (sentView.offer?.expiresAt ?? null) : null,
            updatedAt: sentView.stage === "decided" ? sentView.decidedAt : sentCheck.createdAt,
          }
        : null,
    setup: {
      connected: connected > 0,
      declared: declared ? { code: declared.code, label: declared.label } : null,
      signalsOn: passport.consents.professionalAnalytics,
      missingDetails: missingDetails.map((i) => i.label),
      interestsMissing: !answeredInterests,
    },
    goal: isHomeGoal(goal) ? goal : null,
    consentsToReview: consents
      .filter((c) => c.status === "needs_review")
      .map((c) => ({ key: c.policy.key, label: c.policy.label, core: c.policy.core })),
  });
  const caughtUp = !queue.attention.length && !queue.inProgress.length && !queue.nextStep;

  return (
    <CreatorShell>
      <PageHeader eyebrow="Welcome back" title={passport.displayName} />

      {welcome ? (
        <Alert tone="success" className="mb-6">
          Your Creator Professional Profile is created. Welcome to CreatorCo.
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <div className="flex flex-col gap-3">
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
          <Link
            href="/passport/status"
            className="flex min-h-touch items-center gap-2 self-start px-1 text-footnote text-ink-muted"
          >
            <CreatorStatusBadge tier={passport.tier} />
            <span className="text-gold">How Creator Status works</span>
          </Link>
        </div>

        <div className="flex flex-col gap-8">
          {queue.attention.length ? (
            <ListGroup id="attention" label="Needs your attention">
              {queue.attention.map((i) => (
                <QueueRow key={i.key} item={i} />
              ))}
            </ListGroup>
          ) : null}

          {queue.inProgress.length ? (
            <ListGroup id="progress" label="In progress">
              {queue.inProgress.map((i) => (
                <QueueRow key={i.key} item={i} />
              ))}
            </ListGroup>
          ) : null}

          {queue.nextStep ? (
            <ListGroup id="next" label="Next step">
              <ListRow href={queue.nextStep.href} label={queue.nextStep.label} detail={queue.nextStep.detail} />
            </ListGroup>
          ) : null}

          {caughtUp ? <p className="px-1 text-subhead text-ink-muted">You&rsquo;re all caught up.</p> : null}

          <ListGroup
            id="finance"
            label="Financial eligibility"
            footer={
              simulatedPilot
                ? "Simulated pilot — illustrative terms only. No loan will be made."
                : "Any eligibility shown is a CreatorCo recommendation, subject to partner-lender approval."
            }
          >
            {openCheck || sentCheck ? (
              <ListRow href="/eligibility" label="Your financial checks" detail="Open and past checks" />
            ) : (
              <ListRow
                href="/eligibility"
                label="Check financial eligibility"
                detail="Optional, with its own separate consent."
              />
            )}
          </ListGroup>
        </div>
      </div>

      <section aria-labelledby="access-heading" className="mt-10">
        <div className="mb-3 flex items-end justify-between gap-3">
          <SectionHeading id="access-heading">Access</SectionHeading>
          <Link href="/access" className="flex min-h-touch items-center text-subhead text-gold">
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
          <Link
            href="/access/points"
            className="inline-flex min-h-touch items-center text-gold underline underline-offset-2"
          >
            {formatPoints(points.balance)} available
          </Link>{" "}
          · Preview with sample brands.
        </p>
      </section>
    </CreatorShell>
  );
}
