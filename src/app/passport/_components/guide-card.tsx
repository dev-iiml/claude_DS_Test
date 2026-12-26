import Link from "next/link";

import { Button } from "@/components/ui/button";

import { CopyButton } from "../../_components/copy-button";
import { hidePassportGuideAction } from "../guide-actions";
import { guideCopy, type GuideStep } from "@/modules/passport/guide";

/**
 * "Get started with Passport" (Dec 2026): one next step from the creator's real state, an example to look at first,
 * and a way to hide it (reopened from "Guide" in the page header). Never a completion score.
 */
export function PassportGuideCard({ step, linkUrl }: { step: GuideStep; linkUrl: string | null }) {
  const copy = guideCopy(step);
  return (
    <section
      id="guide"
      aria-labelledby="guide-title"
      className="flex flex-col gap-4 rounded-card bg-surface p-5 ring-1 ring-line ring-inset"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-footnote font-semibold tracking-[var(--tracking-eyebrow)] text-gold uppercase">
            {step.kind === "live" ? "Your Passport" : "Get started with Passport"}
          </p>
          <h2 id="guide-title" className="mt-1 text-title-3 font-semibold tracking-tight">
            {copy.title}
          </h2>
        </div>
        <form action={hidePassportGuideAction}>
          <button
            type="submit"
            className="-mt-2 -mr-2 inline-flex min-h-touch items-center px-2 text-subhead text-ink-muted"
            aria-label="Hide the Passport guide"
          >
            Hide
          </button>
        </form>
      </div>
      <p className="text-subhead leading-relaxed text-ink-muted">{copy.body}</p>

      {step.kind === "live" && linkUrl ? (
        <div className="flex flex-col gap-3">
          <p className="truncate rounded-control bg-elevated px-3 py-2.5 text-subhead">{linkUrl}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <CopyButton value={linkUrl} label="Copy your link" />
            <Link href="/passport/sharing" className="inline-flex min-h-touch items-center text-subhead text-gold">
              Manage sharing
            </Link>
          </div>
        </div>
      ) : copy.action ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Button asChild size="lg" className="w-full sm:w-auto">
            <Link href={copy.action.href}>{copy.action.label}</Link>
          </Button>
          <Link
            href="/passport/example"
            className="inline-flex min-h-touch items-center justify-center text-subhead text-gold sm:justify-start"
          >
            See an example
          </Link>
        </div>
      ) : null}
    </section>
  );
}
