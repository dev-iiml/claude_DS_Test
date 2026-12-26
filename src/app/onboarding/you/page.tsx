import type { Metadata } from "next";

import { getDb } from "@/db";

import { loadOnboardingStep } from "../_lib/context";
import { aboutFormProps, profileFormProps } from "../_lib/form-props";
import { OnboardingFrame } from "../_lib/frame";
import { YouForm } from "./you-form";

export const metadata: Metadata = { title: "You and your work" };

export default async function YouStep() {
  const { user, ...state } = await loadOnboardingStep("you");
  const db = getDb();
  const [about, profile] = await Promise.all([aboutFormProps(db, user.userId, state), profileFormProps(db, state)]);
  return (
    <OnboardingFrame
      step="you"
      title="You and your work"
      description="Your legal name stays private to CreatorCo; your display name is how you appear. Each step is saved when you continue."
    >
      <YouForm about={about} profile={profile} />
    </OnboardingFrame>
  );
}
