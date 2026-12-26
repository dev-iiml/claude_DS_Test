import type { OnboardingStep } from "@/modules/creator-profile/domain";

/**
 * Sign-up screens (Dec 2026): "you" saves About you + the creator profile,
 * "business" saves the Cohort A0 business check + the Creator Profile consent
 * (membership starts), "goal" is the first screen as a member.
 */
export type OnboardingRouteStep = "you" | "business" | "goal";

export const ONBOARDING_PROGRESS: { key: OnboardingRouteStep; label: string }[] = [
  { key: "you", label: "You and your work" },
  { key: "business", label: "Business and consent" },
  { key: "goal", label: "Choose a goal" },
];

export function onboardingPath(step: OnboardingRouteStep | "done"): string {
  return step === "done" ? "/dashboard" : `/onboarding/${step}`;
}

/** The screen a draft profile resumes at, from the last persisted step. */
export function screenFor(lastCompleted: OnboardingStep | null): "you" | "business" | "done" {
  if (lastCompleted === null || lastCompleted === "about") return "you";
  if (lastCompleted === "profile" || lastCompleted === "business") return "business";
  return "done";
}

export function previousStep(step: OnboardingRouteStep): OnboardingRouteStep | null {
  return step === "business" ? "you" : null;
}
