import Link from "next/link";

import { ListGroup, ListRow, StatusBadge } from "@/components/creatorco";
import type { CreatorRecordView } from "@/modules/brand-work";
import {
  BILLED_PARTY_LABELS,
  DELIVERABLE_LABELS,
  DOCUMENT_KIND_LABELS,
  INDUSTRY_LABELS,
  PLATFORM_LABELS,
  formatPaise,
} from "@/modules/brand-work/presentation";

const day = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

/** A brand-work record's details and documents — the record page and the review step show the same summary. */
export function RecordSummary({ r, editable }: { r: CreatorRecordView; editable: boolean }) {
  return (
    <>
      <ListGroup
        id="details"
        label="Details"
        action={
          editable ? (
            <Link href={`/passport/brand-work/${r.id}/edit`} className="text-subhead text-gold">
              Edit
            </Link>
          ) : undefined
        }
      >
        <ListRow label="Brand" value={r.endBrandName} />
        <ListRow
          label="Billed to"
          value={r.billedPartyType === "brand" ? BILLED_PARTY_LABELS.brand : r.billedPartyName}
        />
        {r.industryCode ? <ListRow label="Industry" value={INDUSTRY_LABELS[r.industryCode] ?? r.industryCode} /> : null}
        <ListRow label="Platforms" value={r.platforms.map((p) => PLATFORM_LABELS[p] ?? p).join(", ")} />
        <ListRow
          label="Deliverables"
          value={r.deliverables.map((d) => DELIVERABLE_LABELS[d]).join(", ")}
          detail={r.deliverablesSummary ?? undefined}
        />
        {r.invoiceDate ? (
          <ListRow label="Invoice date" value={day.format(new Date(`${r.invoiceDate}T00:00:00Z`))} />
        ) : null}
        {r.invoiceAmountPaise !== null ? (
          <ListRow label="Invoice amount" value={formatPaise(r.invoiceAmountPaise)} />
        ) : null}
        <ListRow label="On your Passport" value={r.visibility === "private" ? "Private" : "Shown"} />
      </ListGroup>

      <ListGroup
        id="documents"
        label="Documents"
        footer="PDF, JPEG or PNG, up to 10 MB each. We don't keep the file name."
      >
        {r.documents.length ? (
          r.documents.map((d) => (
            <ListRow
              key={d.id}
              label={DOCUMENT_KIND_LABELS[d.kind]}
              detail={`${kb(d.sizeBytes)} · added ${day.format(d.uploadedAt)}`}
              accessory={
                <StatusBadge
                  tone={d.scanStatus === "clean" ? "success" : d.scanStatus === "pending" ? "info" : "danger"}
                >
                  {d.scanStatus === "clean" ? "Ready" : d.scanStatus === "pending" ? "Checking" : "Couldn't use"}
                </StatusBadge>
              }
            />
          ))
        ) : (
          <ListRow label="No documents yet" detail="Add an invoice, purchase order or agreement." />
        )}
      </ListGroup>
    </>
  );
}
