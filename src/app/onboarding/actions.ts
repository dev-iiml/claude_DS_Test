"use server";

import { redirect } from "next/navigation";

import type { FormState } from "@/lib/forms";

import { handleBusinessAndJoin, handleYou } from "./_lib/step-handlers";
import { onboardingPath } from "./_lib/steps";

/**
 * Sign-up in three steps (Dec 2026): You and your work → Business and consent
 * (membership starts) → Choose a goal. Thin: shared step handler, then route.
 */

export async function saveYouAction(_prev: FormState, form: FormData): Promise<FormState> {
  const error = await handleYou(form);
  if (error) return error;
  redirect(onboardingPath("business"));
}

export async function saveBusinessAndJoinAction(_prev: FormState, form: FormData): Promise<FormState> {
  const error = await handleBusinessAndJoin(form);
  if (error) return error;
  redirect(onboardingPath("goal"));
}
