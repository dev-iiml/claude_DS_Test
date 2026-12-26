"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { isSecureCookieEnv } from "@/lib/env";
import { requireCreator } from "@/modules/identity";

import { PASSPORT_GUIDE_COOKIE, guideHiddenValue } from "./_lib/guide-cookie";

/**
 * Hide or reopen the "Get started with Passport" card. A per-account preference on this device, in a cookie (no
 * schema): hiding it on one phone doesn't hide it on another. Presentation only — it never counts as a step done.
 */
export async function hidePassportGuideAction(): Promise<void> {
  const user = await requireCreator();
  // Namespaced to the account, so another creator signing in on this device still sees their guide.
  (await cookies()).set(PASSPORT_GUIDE_COOKIE, guideHiddenValue(user.userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookieEnv(),
    path: "/passport",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/passport");
}

export async function showPassportGuideAction(): Promise<void> {
  await requireCreator();
  (await cookies()).delete({ name: PASSPORT_GUIDE_COOKIE, path: "/passport" });
  redirect("/passport#guide");
}
