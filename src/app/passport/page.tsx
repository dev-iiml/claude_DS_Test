import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";

import {
  CreatorStatusBadge,
  ListGroup,
  ListRow,
  MembershipCard,
  PageHeader,
  StatusBadge,
  VerificationMark,
} from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { getServerEnv } from "@/lib/env";
import { listRecordsForCreator } from "@/modules/brand-work";
import { isFeatureEnabled } from "@/modules/integrations/change-service";
import { sharingSummary } from "@/modules/public-passport/settings-service";

import { requireMember } from "../_lib/member";
import { CreatorShell } from "../_components/creator-shell";
import { PASSPORT_SECTIONS, SectionNav } from "../_components/section-nav";
import { refreshAccountsAction } from "./connect-actions";
import { CONNECT_ERROR_COPY } from "./connect/constants";
import { PassportGuideCard } from "./_components/guide-card";
import { PASSPORT_PROMISE, passportGuideStep } from "@/modules/passport/guide";
import { PASSPORT_GUIDE_COOKIE, guideHiddenValue } from "./_lib/guide-cookie";
import { showPassportGuideAction } from "./guide-actions";

export const metadata: Metadata = { title: "Creator Passport" };

const UPDATED_COPY: Record<string, string> = {
  about: "Your details were updated.",
  profile: "Your creator profile was updated.",
  business: "Your business details were updated.",
  interests: "Your interests were updated.",
};

const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function notice(q: Record<string, string | string[] | undefined>) {
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const err = one("connect_error");
  if (err)
    return {
      tone: err === "cancelled" ? ("neutral" as const) : ("danger" as const),
      text: CONNECT_ERROR_COPY[err] ?? CONNECT_ERROR_COPY.provider_error!,
    };
  if (one("connected"))
    return { tone: "success" as const, text: "Account connected. Your creator activity is now verified." };
  if (one("disconnected")) return { tone: "neutral" as const, text: "Account disconnected." };
  if (one("refreshed")) return { tone: "success" as const, text: "Connected accounts refreshed." };
  const updated = one("updated");
  if (updated && UPDATED_COPY[updated]) return { tone: "success" as const, text: UPDATED_COPY[updated]! };
  return null;
}

export default async function PassportPage({ searchParams }: PageProps<"/passport">) {
  const { user, passport } = await requireMember();
  const banner = notice(await searchParams);
  const connected = passport.accounts.filter((a) => a.status === "connected");
  const db = getDb();
  const [sharing, sharingAvailable, discoveryOn, work, store] = await Promise.all([
    sharingSummary(db, user.userId),
    isFeatureEnabled(db, "public_passports"),
    isFeatureEnabled(db, "brand_discovery"),
    listRecordsForCreator(db, user.userId),
    cookies(),
  ]);
  const guideHidden = store.get(PASSPORT_GUIDE_COOKIE)?.value === guideHiddenValue(user.userId);
  const step = passportGuideStep({
    connectedAccounts: connected.length,
    sharingAvailable,
    published: sharing.published,
    slug: sharing.slug,
    discoveryOn,
    discoverable: sharing.discoverable,
  });
  const linkUrl = sharing.slug ? new URL(`/p/${sharing.slug}`, getServerEnv().APP_URL).toString() : null;
  // A reviewer's request is the creator's to act on — shown on its own, never as an optional setup step.
  const changesAsked = work.filter((r) => r.verificationStatus === "needs_info");

  return (
    <CreatorShell>
      <SectionNav label="Passport sections" links={PASSPORT_SECTIONS} current="/passport" />
      <PageHeader
        title="Passport"
        description={PASSPORT_PROMISE}
        action={
          guideHidden ? (
            <form action={showPassportGuideAction}>
              <button type="submit" className="inline-flex min-h-touch items-center text-subhead text-gold">
                Guide
              </button>
            </form>
          ) : undefined
        }
      />

      {banner ? (
        <Alert tone={banner.tone} className="mb-6">
          {banner.text}
        </Alert>
      ) : null}

      {changesAsked.length ? (
        <Alert tone="warning" title="A reviewer asked for a change" className="mb-6">
          <ul className="flex flex-col gap-1">
            {changesAsked.map((r) => (
              <li key={r.id}>
                <Link href={`/passport/brand-work/${r.id}`} className="text-gold underline-offset-2 hover:underline">
                  {r.brandName ?? r.endBrandName}
                </Link>
                {r.message ? ` — ${r.message}` : ""}
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <div className="flex flex-col gap-8 lg:sticky lg:top-10">
          {guideHidden ? null : <PassportGuideCard step={step} linkUrl={linkUrl} />}

          <MembershipCard
            displayName={passport.displayName}
            handle={passport.handle}
            tier={passport.tier}
            memberSince={passport.memberSince}
            memberNumber={passport.memberNumber}
          />

          <ListGroup id="status" label="Creator Status">
            <ListRow
              href="/passport/status"
              label="Your Creator Status"
              detail={
                passport.status.basis === "no_signals"
                  ? "Member for now — see how Onyx and Icon work"
                  : "See what each tier looks for"
              }
              accessory={<CreatorStatusBadge tier={passport.tier} />}
            />
          </ListGroup>

          <ListGroup id="verification" label="Verification">
            {passport.verifications.map((v) => (
              <ListRow
                key={v.key}
                href={v.href}
                leading={<VerificationMark state={v.state} />}
                label={v.label}
                detail={v.detail}
              />
            ))}
          </ListGroup>
        </div>

        <div className="flex flex-col gap-8">
          <ListGroup
            id="accounts"
            label="Social accounts"
            action={
              connected.length ? (
                <form action={refreshAccountsAction}>
                  <button type="submit" className="text-subhead text-gold">
                    Refresh
                  </button>
                </form>
              ) : null
            }
            footer={
              connected.length
                ? undefined
                : "Connecting reads your public metrics with your permission. CreatorCo never posts for you."
            }
          >
            {passport.accounts.map((a) =>
              a.status === "connected" ? (
                <ListRow
                  key={a.id}
                  href={`/passport/accounts/${a.id}`}
                  label={a.platformLabel}
                  detail={`@${a.handle}${a.sharesPlatform && a.isPrimary ? " · primary" : ""}${a.handleDiffers ? ` · declared @${a.declaredHandle}` : ""}`}
                  accessory={<StatusBadge tone="success">Connected</StatusBadge>}
                />
              ) : (
                <ListRow
                  key={a.id}
                  label={a.platformLabel}
                  detail={`@${a.handle} · not verified yet`}
                  accessory={
                    a.connectable ? (
                      <Button asChild size="sm" variant="secondary" className="h-touch">
                        <Link
                          href={`/passport/connect?platform=${a.platform}`}
                          aria-label={`Connect ${a.platformLabel}`}
                        >
                          Connect
                        </Link>
                      </Button>
                    ) : (
                      <StatusBadge>Not yet supported</StatusBadge>
                    )
                  }
                />
              ),
            )}
            {passport.addablePlatforms.map((p) => (
              <ListRow
                key={`add-${p.code}`}
                href={`/passport/connect?platform=${p.code}&additional=1`}
                label={<span className="text-gold">Add another {p.label} account</span>}
              />
            ))}
            {connected.length === 0 ? null : passport.connectablePlatforms.some(
                (p) => !passport.accounts.some((a) => a.platform === p.code),
              ) ? (
              <ListRow href="/passport/connect" label={<span className="text-gold">Connect another account</span>} />
            ) : null}
          </ListGroup>

          <ListGroup id="details" label="Your details" footer="Your legal name is private to CreatorCo.">
            <ListRow
              href="/passport/edit/about"
              label="About you"
              detail={[passport.displayName, passport.location, passport.languages.join(", ")]
                .filter(Boolean)
                .join(" · ")}
            />
            <ListRow
              href="/passport/edit/profile"
              label="Creator profile"
              detail={
                [passport.handle ? `@${passport.handle}` : null, passport.categories.map((c) => c.label).join(", ")]
                  .filter(Boolean)
                  .join(" · ") || "Add your handle and categories"
              }
            />
            <ListRow
              href="/passport/edit/business"
              label="Business"
              detail={[passport.business.legalForm, passport.business.gstStatus].filter(Boolean).join(" · ") || "—"}
            />
            <ListRow
              href="/passport/edit/interests"
              label="Interests"
              detail={
                passport.interests.prInterest || passport.interests.travelInterest
                  ? [
                      passport.interests.prInterest ? "PR packages" : null,
                      passport.interests.travelInterest ? "Travel and events" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "Optional — shapes what Access shows you"
              }
            />
          </ListGroup>

          {passport.activity.length ? (
            <ListGroup
              id="activity"
              label="Recent activity"
              action={
                passport.moreActivity ? (
                  <Link href="/passport/activity" className="text-subhead text-gold">
                    See all
                  </Link>
                ) : undefined
              }
            >
              {passport.activity.map((a) => (
                <ListRow
                  key={a.id}
                  label={a.label}
                  value={
                    <time dateTime={a.at} className="text-subhead">
                      {dayMonth.format(new Date(a.at))}
                    </time>
                  }
                />
              ))}
            </ListGroup>
          ) : null}
        </div>
      </div>
    </CreatorShell>
  );
}
