import Link from "next/link";
import type { Metadata } from "next";

import { BackLink, PageHeader, StatusBadge } from "@/components/creatorco";
import { buildPassportView } from "@/modules/public-passport/view";
import { EXAMPLE_PASSPORT_SOURCE, EXAMPLE_PASSPORT_TIERS } from "@/modules/public-passport/example";

import { requireMember } from "../../_lib/member";
import { CreatorShell } from "../../_components/creator-shell";
import { PassportRender } from "../../p/_components/passport-render";

export const metadata: Metadata = { title: "Example Passport" };

const VIEWS = [
  { value: "locked", label: "Public view", note: "What anyone with the link sees." },
  {
    value: "unlocked",
    label: "Unlocked view",
    note: "What someone with an access code — or a verified brand, if allowed — sees.",
  },
] as const;

/** A fictional example Passport, so a creator can see the outcome before setting theirs up. */
export default async function ExamplePassportPage({ searchParams }: PageProps<"/passport/example">) {
  await requireMember();
  const q = await searchParams;
  const access = q.as === "unlocked" ? "unlocked" : "locked";
  const view = buildPassportView(EXAMPLE_PASSPORT_SOURCE, EXAMPLE_PASSPORT_TIERS, access);
  const current = VIEWS.find((v) => v.value === access)!;

  return (
    <CreatorShell>
      <BackLink href="/passport" label="Passport" />
      <PageHeader
        title="Example Passport"
        description="A made-up creator, to show what a Passport looks like. Yours shows your own details, and you choose who sees each part."
        action={<StatusBadge tone="brand">Example</StatusBadge>}
      />
      <div className="flex max-w-2xl flex-col gap-5">
        <nav aria-label="Example views" className="flex gap-2">
          {VIEWS.map((v) => (
            <Link
              key={v.value}
              href={v.value === "locked" ? "/passport/example" : "/passport/example?as=unlocked"}
              aria-current={v.value === access ? "page" : undefined}
              className={`inline-flex min-h-touch items-center rounded-full px-4 text-subhead ring-1 ring-line ring-inset ${
                v.value === access ? "bg-elevated font-semibold text-ink" : "text-ink-muted"
              }`}
            >
              {v.label}
            </Link>
          ))}
        </nav>
        <p className="text-footnote text-ink-muted">{current.note}</p>
        <div className="rounded-card ring-1 ring-line ring-inset">
          <div className="p-4 sm:p-6">
            <PassportRender view={view} photoSrc={null} logoBase={null} />
          </div>
        </div>
        <p className="text-footnote text-ink-subtle">
          Example only: the creator, handles and brands are invented. Amounts never appear on a Passport — at most a
          range you choose to show.
        </p>
        <div>
          <Link href="/passport#guide" className="inline-flex min-h-touch items-center text-subhead text-gold">
            Set up your Passport
          </Link>
        </div>
      </div>
    </CreatorShell>
  );
}
