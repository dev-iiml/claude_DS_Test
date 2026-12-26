/**
 * Help at the point of uploading (Dec 2026): why a document helps, who can see it, and a clearly labelled sample —
 * before the creator picks a file. Accurate to the brand-work rules: files are seen only by CreatorCo's brand-work
 * reviewers, and nothing printed on them (PAN, GSTIN, bank details) is copied out of the file.
 */
export function EvidenceHelp() {
  return (
    <div className="flex flex-col gap-3 text-footnote leading-snug text-ink-muted">
      <p>
        <span className="font-medium text-ink">Why add one:</span> it lets a reviewer confirm the collaboration
        happened. Verified work counts on your Passport and in your brand insights.
      </p>
      <p>
        <span className="font-medium text-ink">Who sees the file:</span> only CreatorCo&apos;s brand-work reviewers —
        never brands, partners or anyone viewing your Passport. PAN or bank details printed on it stay inside the file
        and are never copied out.
      </p>
      <p>
        <span className="font-medium text-ink">What works:</span> an invoice, purchase order or agreement that shows the
        brand or agency, your name or handle, the work and a date.
      </p>
      <details className="group">
        <summary className="inline-flex min-h-touch cursor-pointer list-none items-center gap-1 text-gold [&::-webkit-details-marker]:hidden">
          See an example
          <span aria-hidden="true" className="transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <figure
          aria-label="Sample document, not a real invoice"
          className="relative mt-2 overflow-hidden rounded-lg bg-elevated p-4 ring-1 ring-line ring-inset"
        >
          <span className="absolute top-3 right-3 rounded-full px-2 py-0.5 text-caption font-semibold tracking-wide text-gold uppercase ring-1 ring-gold/40 ring-inset">
            Sample
          </span>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-footnote">
            <dt className="text-ink-subtle">From</dt>
            <dd className="text-ink">Meher Example (@meher.example)</dd>
            <dt className="text-ink-subtle">Billed to</dt>
            <dd className="text-ink">Hillside Stays (example)</dd>
            <dt className="text-ink-subtle">Work</dt>
            <dd className="text-ink">2 reels and 3 stories — monsoon campaign</dd>
            <dt className="text-ink-subtle">Date</dt>
            <dd className="text-ink">5 June 2026</dd>
          </dl>
          <figcaption className="mt-3 text-caption text-ink-subtle">
            An illustration only — invented names, not a real invoice. Your own document can look completely different.
          </figcaption>
        </figure>
      </details>
    </div>
  );
}
