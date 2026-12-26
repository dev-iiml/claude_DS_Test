import Link from "next/link";

import { cn } from "@/lib/cn";

export interface SectionLink {
  href: string;
  label: string;
  /** Optional count, e.g. requests waiting for a decision. Only real counts. */
  count?: number;
}

/**
 * Route navigation between the sections of one area (Passport: Overview · Work · Insights · Sharing;
 * Opportunities: Browse · My requests). Feature-local composition of design-system tokens — links with
 * aria-current, not tabs or radios, because each item is its own URL. Scrolls sideways on narrow screens;
 * every item keeps a 44px touch target.
 */
export function SectionNav({ label, links, current }: { label: string; links: SectionLink[]; current: string }) {
  return (
    <nav aria-label={label} className="-mx-4 mb-6 border-b border-line px-4 sm:mx-0 sm:px-0">
      <ul className="flex [scrollbar-width:none] gap-6 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {links.map((l) => {
          const active = l.href === current;
          return (
            <li key={l.href} className="shrink-0">
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-touch items-center gap-1.5 text-body whitespace-nowrap",
                  active ? "font-semibold text-ink" : "font-medium text-ink-muted hover:text-ink",
                )}
              >
                {l.label}
                {l.count ? (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-elevated px-1.5 text-caption leading-5 font-semibold text-ink-muted ring-1 ring-line ring-inset">
                    {l.count}
                    <span className="sr-only"> waiting</span>
                  </span>
                ) : null}
                {active ? (
                  <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-gold" />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export const PASSPORT_SECTIONS: SectionLink[] = [
  { href: "/passport", label: "Overview" },
  { href: "/passport/brand-work", label: "Work" },
  { href: "/passport/signals", label: "Insights" },
  { href: "/passport/sharing", label: "Sharing" },
];
