import "server-only";

import { redirect } from "next/navigation";
import type { z } from "zod";

import { getDb } from "@/db";
import { fieldErrorsFromZod, formError, readCheckbox, readList, readText, type FormState } from "@/lib/forms";
import { describeError, logger } from "@/lib/logger";
import { ConsentError } from "@/modules/consent";
import {
  completeOnboarding,
  OnboardingError,
  saveAboutStep,
  saveBusinessStep,
  saveInterestsStep,
  saveProfileStep,
} from "@/modules/creator-profile/onboarding-service";
import type { EditMode } from "@/modules/creator-profile/onboarding-service";
import {
  aboutStepSchema,
  businessStepSchema,
  consentStepSchema,
  interestsStepSchema,
  profileStepSchema,
} from "@/modules/creator-profile/schemas";
import { requireCreator } from "@/modules/identity";

/**
 * Shared step handlers for onboarding and Passport editing: authorise → parse
 * → call the domain service. Returns `null` on success so each caller decides
 * where to route. Form payloads are never logged.
 */

const INVALID = "Please check the highlighted fields.";

function invalid(error: z.ZodError, values: FormState["values"]): FormState {
  return formError(INVALID, { fieldErrors: fieldErrorsFromZod(error), values });
}

export function fromDomainError(error: unknown, values: FormState["values"], step: string, mode: EditMode): FormState {
  if (error instanceof OnboardingError) {
    if (error.code === "already_completed") redirect("/dashboard");
    if (error.code === "step_locked" || error.code === "profile_missing")
      redirect(mode === "passport" ? "/dashboard" : "/onboarding");
    const message = error.message !== error.code ? error.message : INVALID;
    return formError(message, { fieldErrors: error.field ? { [error.field]: [message] } : undefined, values });
  }
  if (error instanceof ConsentError) {
    return formError("The consent text has been updated. Please review the latest version and try again.", { values });
  }
  logger.error("profile.step_failed", { step, mode, ...describeError(error) });
  return formError("We couldn't save this. Please try again.", { values });
}

function readAbout(form: FormData) {
  const values = {
    legalName: readText(form, "legalName") ?? "",
    displayName: readText(form, "displayName") ?? "",
    state: readText(form, "state") ?? "",
    city: readText(form, "city") ?? "",
    cityOther: readText(form, "cityOther") ?? "",
    languages: readList(form, "languages"),
    languagesOther: readList(form, "languagesOther"),
  };
  return { values, parsed: aboutStepSchema.safeParse(values) };
}

function readProfile(form: FormData) {
  const platforms = readList(form, "platforms");
  const platformHandles = Object.fromEntries(platforms.map((p) => [p, readText(form, `handle_${p}`) ?? ""]));
  const values = {
    primaryCreatorHandle: readText(form, "primaryCreatorHandle") ?? "",
    categories: readList(form, "categories"),
    primaryCategory: readText(form, "primaryCategory") ?? "",
    creatorSince: readText(form, "creatorSince") ?? "",
    platforms,
    ...Object.fromEntries(Object.entries(platformHandles).map(([p, h]) => [`handle_${p}`, h])),
  };
  return { values, parsed: profileStepSchema.safeParse({ ...values, platformHandles }) };
}

function readBusiness(form: FormData) {
  // The GSTIN is deliberately NOT echoed back in form state.
  const values = { legalForm: readText(form, "legalForm") ?? "", gstStatus: readText(form, "gstStatus") ?? "" };
  return { values, parsed: businessStepSchema.safeParse({ ...values, gstin: readText(form, "gstin") }) };
}

export async function handleAbout(form: FormData, mode: EditMode): Promise<FormState | null> {
  const user = await requireCreator();
  const { values, parsed } = readAbout(form);
  if (!parsed.success) return invalid(parsed.error, values);
  try {
    await saveAboutStep(getDb(), user.userId, parsed.data, { mode });
  } catch (error) {
    return fromDomainError(error, values, "about", mode);
  }
  return null;
}

export async function handleProfile(form: FormData, mode: EditMode): Promise<FormState | null> {
  const user = await requireCreator();
  const { values, parsed } = readProfile(form);
  if (!parsed.success) return invalid(parsed.error, values);
  try {
    await saveProfileStep(getDb(), user.userId, parsed.data, new Date(), { mode });
  } catch (error) {
    return fromDomainError(error, values, "profile", mode);
  }
  return null;
}

export async function handleBusiness(form: FormData, mode: EditMode): Promise<FormState | null> {
  const user = await requireCreator();
  const { values, parsed } = readBusiness(form);
  if (!parsed.success) return invalid(parsed.error, values);
  try {
    await saveBusinessStep(getDb(), user.userId, parsed.data, { mode });
  } catch (error) {
    return fromDomainError(error, values, "business", mode);
  }
  return null;
}

export async function handleInterests(form: FormData, mode: EditMode): Promise<FormState | null> {
  const user = await requireCreator();
  const values = {
    prInterest: readCheckbox(form, "prInterest"),
    preferredCategories: readList(form, "preferredCategories"),
    brandInterests: readList(form, "brandInterests"),
    travelInterest: readCheckbox(form, "travelInterest"),
  };
  const parsed = interestsStepSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
  try {
    await saveInterestsStep(getDb(), user.userId, parsed.data, { mode });
  } catch (error) {
    return fromDomainError(error, values, "interests", mode);
  }
  return null;
}

/**
 * Sign-up step 1, "You and your work": About you and the creator profile in
 * one save. Both are validated before either is saved, and every typed value
 * is echoed back on an error, so nothing the creator typed is lost.
 */
export async function handleYou(form: FormData): Promise<FormState | null> {
  const user = await requireCreator();
  const about = readAbout(form);
  const profile = readProfile(form);
  const values = { ...about.values, ...profile.values };
  if (!about.parsed.success || !profile.parsed.success) {
    const fieldErrors = {
      ...(about.parsed.success ? {} : fieldErrorsFromZod(about.parsed.error)),
      ...(profile.parsed.success ? {} : fieldErrorsFromZod(profile.parsed.error)),
    };
    return formError(INVALID, { fieldErrors, values });
  }
  try {
    await saveAboutStep(getDb(), user.userId, about.parsed.data, { mode: "onboarding" });
    await saveProfileStep(getDb(), user.userId, profile.parsed.data, new Date(), { mode: "onboarding" });
  } catch (error) {
    return fromDomainError(error, values, "you", "onboarding");
  }
  return null;
}

/**
 * Sign-up step 2, "Business and consent": the Cohort A0 business check, then
 * the Creator Profile consent, which completes membership. The business answers
 * are saved even if the consent box isn't ticked yet (progress is kept).
 */
export async function handleBusinessAndJoin(form: FormData): Promise<FormState | null> {
  const user = await requireCreator();
  const business = readBusiness(form);
  const consent = consentStepSchema.safeParse({
    consentDefinitionId: readText(form, "consentDefinitionId"),
    agree: readCheckbox(form, "agree"),
  });
  const consentErrors = consent.success ? {} : fieldErrorsFromZod(consent.error);
  if (!business.parsed.success)
    return formError(INVALID, {
      fieldErrors: { ...fieldErrorsFromZod(business.parsed.error), ...consentErrors },
      values: business.values,
    });
  try {
    await saveBusinessStep(getDb(), user.userId, business.parsed.data, { mode: "onboarding" });
  } catch (error) {
    return fromDomainError(error, business.values, "business", "onboarding");
  }
  if (!consent.success) return formError(INVALID, { fieldErrors: consentErrors, values: business.values });
  try {
    await completeOnboarding(getDb(), user.userId, { consentDefinitionId: consent.data.consentDefinitionId });
  } catch (error) {
    return fromDomainError(error, business.values, "consent", "onboarding");
  }
  return null;
}
