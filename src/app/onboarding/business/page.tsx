import type { Metadata } from "next";

import { Alert } from "@/components/ui/alert";
import { getDb } from "@/db";
import { CONSENT_KEYS, getActiveDefinition } from "@/modules/consent";

import { loadOnboardingStep } from "../_lib/context";
import { businessFormProps } from "../_lib/form-props";
import { OnboardingFrame } from "../_lib/frame";
import { BusinessForm } from "./business-form";

export const metadata: Metadata = { title: "Business and consent" };

/** Sign-up step 2: the Cohort A0 business check, then the Creator Profile consent — membership starts here. */
export default async function BusinessStep() {
  const { user, ...state } = await loadOnboardingStep("business");
  const db = getDb();
  const [props, definition] = await Promise.all([
    businessFormProps(db, user.userId, state),
    getActiveDefinition(db, CONSENT_KEYS.creatorProfile),
  ]);
  return (
    <OnboardingFrame
      step="business"
      title="How you operate"
      description="Legal form and GST registration are separate things — tell us both as they are today. Then agree to your Creator Profile consent."
    >
      {definition ? (
        <BusinessForm
          mode="join"
          consent={{
            id: definition.id,
            title: definition.title,
            purpose: definition.purpose,
            body: definition.body,
            version: definition.version,
            activeFrom: definition.activeFrom.toISOString().slice(0, 10),
          }}
          {...props}
        />
      ) : (
        <Alert tone="danger" title="Consent is temporarily unavailable">
          We can&rsquo;t show the consent text right now, so we can&rsquo;t complete your profile. Please try again
          later.
        </Alert>
      )}
    </OnboardingFrame>
  );
}
