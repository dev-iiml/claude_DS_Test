import type { Metadata } from "next";

import { BackLink, PageHeader, ProgressSteps } from "@/components/creatorco";
import { RECORD_STEPS } from "@/modules/brand-work/presentation";
import { CONSENT_KEYS } from "@/modules/consent";

import { requireMember } from "../../../_lib/member";
import { CreatorShell } from "../../../_components/creator-shell";
import { istToday, pendingConsent } from "../_lib";
import { RecordForm } from "../record-form";

export const metadata: Metadata = { title: "Add brand work" };

export default async function NewBrandWorkPage() {
  const { user } = await requireMember();
  const definition = await pendingConsent(user.userId, CONSENT_KEYS.brandWorkRecords);
  return (
    <CreatorShell>
      <BackLink href="/passport/brand-work" label="Verified brand work" />
      <ProgressSteps steps={RECORD_STEPS} currentKey="details" label="Brand work progress" className="mb-6 max-w-2xl" />
      <PageHeader
        title="Add brand work"
        description="Verified work strengthens your Passport and shows brands your experience. Tell us about the collaboration — you'll add documents next. Drafts stay private."
      />
      <div className="max-w-2xl">
        <RecordForm definition={definition} today={istToday()} />
      </div>
    </CreatorShell>
  );
}
