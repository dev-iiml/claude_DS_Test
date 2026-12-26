import { redirect } from "next/navigation";

import { resumePath } from "../_lib/context";

/** Old sign-up screen (before the 3-step sign-up): send the creator to where they resume. */
export default async function LegacyOnboardingStep() {
  redirect(await resumePath());
}
