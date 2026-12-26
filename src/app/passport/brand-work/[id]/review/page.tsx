import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { BackLink, FormFooter, PageHeader, ProgressSteps } from "@/components/creatorco";
import { Alert } from "@/components/ui/alert";
import { getDb } from "@/db";
import { getRecordForCreator } from "@/modules/brand-work";
import { RECORD_STEPS } from "@/modules/brand-work/presentation";

import { requireMember } from "../../../../_lib/member";
import { CreatorShell } from "../../../../_components/creator-shell";
import { SubmitRecordForm } from "../forms";
import { RecordSummary } from "../summary";

export const metadata: Metadata = { title: "Review and send" };

/**
 * Step 3 of adding brand work: a read-only summary of the saved record before it is sent. It is a view of the same
 * record (no new draft); sending uses the existing submit action, which checks documents and scan state itself.
 */
export default async function ReviewBrandWorkPage({ params }: PageProps<"/passport/brand-work/[id]/review">) {
  const { user } = await requireMember();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const r = await getRecordForCreator(getDb(), user.userId, id);
  if (!r) notFound();
  if (r.verificationStatus !== "draft" && r.verificationStatus !== "needs_info") redirect(`/passport/brand-work/${id}`);

  const evidence = r.documents.filter((d) => d.kind !== "remittance_advice" && d.scanStatus !== "rejected");
  const scanning = evidence.some((d) => d.scanStatus === "pending");

  return (
    <CreatorShell>
      <BackLink href={`/passport/brand-work/${id}`} label="Evidence" />
      <ProgressSteps steps={RECORD_STEPS} currentKey="review" label="Brand work progress" className="mb-6 max-w-2xl" />
      <PageHeader
        title="Review and send"
        description="Check the details and documents. A CreatorCo reviewer compares them; nothing is published by sending."
      />
      <div className="flex max-w-2xl flex-col gap-8">
        {evidence.length === 0 ? (
          <Alert tone="warning" title="Add a document first">
            A reviewer needs an invoice, purchase order or agreement.{" "}
            <Link href={`/passport/brand-work/${id}#add-document`} className="text-gold underline underline-offset-2">
              Add a document
            </Link>
          </Alert>
        ) : scanning ? (
          <Alert tone="info">
            Some documents are still being checked. You can send now — a reviewer opens the record once the checks
            finish.
          </Alert>
        ) : null}

        <RecordSummary r={r} editable />

        <p className="px-1 text-footnote text-ink-subtle">
          Sent under your Verified brand work consent. Documents stay private to CreatorCo&rsquo;s reviewers; the record
          only appears on a public Passport if you show it there.
        </p>

        {evidence.length ? (
          <FormFooter>
            <SubmitRecordForm recordId={r.id} resubmit={r.verificationStatus === "needs_info"} />
          </FormFooter>
        ) : null}
      </div>
    </CreatorShell>
  );
}
