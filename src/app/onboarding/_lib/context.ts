import "server-only";

import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { getOnboardingState } from "@/modules/creator-profile/queries";
import { requireCreator } from "@/modules/identity";

import { onboardingPath, screenFor } from "./steps";

/**
 * Authorises and loads a sign-up screen. Completed creators go to the
 * dashboard; creators cannot jump ahead of the next incomplete screen.
 */
export async function loadOnboardingStep(step: "you" | "business") {
  const user = await requireCreator();
  const state = await getOnboardingState(getDb(), user.userId);

  if (state.profile && state.profile.profileStatus !== "draft") redirect("/dashboard");

  const resume = screenFor(state.profile?.lastCompletedStep ?? null);
  if (step === "business" && resume === "you") redirect(onboardingPath("you"));

  return { user, ...state };
}

/** Where a creator should resume sign-up. */
export async function resumePath(): Promise<string> {
  const user = await requireCreator();
  const { profile } = await getOnboardingState(getDb(), user.userId);
  if (!profile) return onboardingPath("you");
  if (profile.profileStatus !== "draft") return "/dashboard";
  return onboardingPath(screenFor(profile.lastCompletedStep));
}
