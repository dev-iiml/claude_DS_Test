"use client";

import { useActionState, useState } from "react";

import { FormFooter, FormMessage } from "@/components/creatorco";
import { SubmitButton } from "@/components/creatorco/submit-button";
import { initialFormState } from "@/lib/forms";

import { saveYouAction } from "../actions";
import { AboutFields, type AboutForm } from "../about/about-form";
import { MobileIdentityPanel } from "../about/mobile-identity-panel";
import { ProfileFields, type ProfileForm } from "../profile/profile-form";
import { textValue } from "../_lib/form-values";

type AboutProps = React.ComponentProps<typeof AboutForm>;
type ProfileProps = React.ComponentProps<typeof ProfileForm>;

/**
 * Sign-up step 1: About you and your creator work in one form and one save.
 * Filling the legal name from a verified mobile stays optional, at the top.
 */
export function YouForm({ about, profile }: { about: AboutProps; profile: ProfileProps }) {
  const [state, action] = useActionState(saveYouAction, initialFormState);
  // React resets a form after its action returns; controlled choices would then look unchecked. Remount the form per
  // result so every field renders from state (typed values are echoed back in it).
  const [formKey, setFormKey] = useState({ state, n: 0 });
  if (formKey.state !== state) setFormKey({ state, n: formKey.n + 1 });
  const [legalName, setLegalName] = useState(() => textValue(state, "legalName", about.saved?.legalName));
  const [verifiedName, setVerifiedName] = useState(about.identity.prefill?.fullName ?? null);

  return (
    <div className="flex flex-col gap-8">
      <MobileIdentityPanel
        initial={about.identity}
        consent={about.prefillConsent}
        onUseName={(name) => {
          setVerifiedName(name);
          setLegalName(name);
        }}
      />
      <form key={formKey.n} action={action} className="flex flex-col gap-7" noValidate>
        <FormMessage state={state} />
        <h2 className="text-title-3 font-semibold tracking-tight">You</h2>
        <AboutFields
          state={state}
          saved={about.saved}
          languages={about.languages}
          states={about.states}
          legalName={legalName}
          setLegalName={setLegalName}
          verifiedName={verifiedName}
        />
        <h2 className="mt-4 text-title-3 font-semibold tracking-tight">Your creator work</h2>
        <ProfileFields
          state={state}
          categories={profile.categories}
          platforms={profile.platforms}
          saved={profile.saved}
          maxMonth={profile.maxMonth}
        />
        <FormFooter>
          <SubmitButton size="lg">Save and continue</SubmitButton>
        </FormFooter>
      </form>
    </div>
  );
}
