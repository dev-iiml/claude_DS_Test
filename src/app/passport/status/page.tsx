import type { Metadata } from "next";

import { BackLink, CreatorStatusBadge, ListGroup, ListRow, StatusBadge } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import {
  STATUS_CRITERION_LABELS,
  STATUS_NOT_CREDIT_NOTE,
  criterionRequirement,
  criterionValue,
} from "@/modules/creator-status/presentation";
import type { CriterionResult } from "@/modules/creator-status/rules";
import { CREATOR_STATUS_LABELS } from "@/modules/creator-status/status";

import { requireMember } from "@/app/_lib/member";
import { CreatorShell } from "@/app/_components/creator-shell";
import { PageTitle } from "@/app/_components/page-title";

export const metadata: Metadata = { title: "Creator Status" };

const STATE = {
  met: { label: "Met", tone: "success" },
  not_met: { label: "Not yet", tone: "neutral" },
  missing: { label: "Not available yet", tone: "neutral" },
} as const;

const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function TierCriteria({ tier, criteria }: { tier: "onyx" | "icon"; criteria: CriterionResult[] }) {
  return (
    <ListGroup
      id={`tier-${tier}`}
      label={`What ${CREATOR_STATUS_LABELS[tier]} looks for`}
      footer={
        tier === "icon"
          ? "Icon includes everything Onyx asks for, at a higher level."
          : "Every item must be met. Anything we can\u2019t measure yet shows as not available — it\u2019s never guessed."
      }
    >
      {criteria.map((c) => (
        <ListRow
          key={c.key}
          label={STATUS_CRITERION_LABELS[c.key]}
          detail={
            c.state === "missing" ? criterionRequirement(c) : `${criterionRequirement(c)} · You: ${criterionValue(c)}`
          }
          accessory={<StatusBadge tone={STATE[c.state].tone}>{STATE[c.state].label}</StatusBadge>}
        />
      ))}
    </ListGroup>
  );
}

export default async function StatusPage() {
  const { passport } = await requireMember();
  const { status } = passport;
  const tiers = (["onyx", "icon"] as const).map((tier) => ({
    tier,
    criteria: status.criteria.filter((c) => c.tier === tier),
  }));
  const connected = passport.accounts.some((a) => a.status === "connected");
  const signalsOn = passport.consents.professionalAnalytics;
  // With signals, the next tier's criteria are the useful view; the rest open on demand. Without signals every item
  // would read "not available", so all criteria start folded and the next step leads.
  const next =
    status.basis === "no_signals" ? null : status.tier === "member" ? "onyx" : status.tier === "onyx" ? "icon" : null;
  const nextTier = tiers.find((t) => t.tier === next) ?? null;
  const folded = tiers.filter((t) => t.tier !== next);

  return (
    <CreatorShell>
      <BackLink href="/passport" label="Passport" />
      <PageTitle
        title="Creator Status"
        description="Your standing in the CreatorCo network: Member, Onyx or Icon."
        status={<CreatorStatusBadge tier={status.tier} />}
      />

      <div className="flex max-w-2xl flex-col gap-8">
        <Alert tone="neutral">{STATUS_NOT_CREDIT_NOTE}</Alert>

        {status.basis === "no_signals" ? (
          <ListGroup
            id="get-started"
            label="Your next step"
            footer="Status is built from activity verified through a connected account, not from what you add yourself."
          >
            {!connected ? (
              <ListRow
                href="/passport/connect"
                label="Connect a social account"
                detail="Verifies your creator activity. CreatorCo never posts for you."
              />
            ) : null}
            {!signalsOn ? (
              <ListRow
                href="/passport/signals"
                label="Turn on insights"
                detail="Status reads how long you've been creating, your reach, engagement, consistency and authenticity."
              />
            ) : null}
            {connected && signalsOn ? (
              <ListRow label="Your first insights are on their way" detail="Status updates after they're computed." />
            ) : null}
          </ListGroup>
        ) : (
          <p className="text-subhead text-ink-muted">
            Your Creator Status is {CREATOR_STATUS_LABELS[status.tier]}. Updated {dateTime.format(status.computedAt!)}{" "}
            from your latest insights.
            {next ? "" : " Icon is the highest tier."}
          </p>
        )}

        {nextTier ? <TierCriteria tier={nextTier.tier} criteria={nextTier.criteria} /> : null}

        {folded.length ? (
          <details className="group">
            <summary className="flex min-h-touch cursor-pointer list-none items-center justify-between rounded-card bg-surface px-4 text-subhead ring-1 ring-line ring-inset [&::-webkit-details-marker]:hidden">
              <span>
                {nextTier
                  ? `What ${folded.map((t) => CREATOR_STATUS_LABELS[t.tier]).join(" and ")} looks for`
                  : "What Onyx and Icon look for"}
              </span>
              <span aria-hidden="true" className="text-ink-subtle transition-transform group-open:rotate-90">
                ›
              </span>
            </summary>
            <div className="mt-6 flex flex-col gap-8">
              {folded.map((t) => (
                <TierCriteria key={t.tier} tier={t.tier} criteria={t.criteria} />
              ))}
            </div>
          </details>
        ) : null}

        <ListGroup
          id="rewards"
          label="Rewards"
          footer="Brand activity will count towards Status once it can be verified."
        >
          <ListRow
            href="/access/points"
            label="Creator Points"
            detail="Earned the first time you reach Onyx or Icon. See your points and how to earn more."
          />
        </ListGroup>
      </div>
    </CreatorShell>
  );
}
