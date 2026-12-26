import { expect, test, type APIRequestContext } from "@playwright/test";

import { E2E_PASSWORD, signIn, uniqueEmail } from "./helpers";

/** A fresh member onboarded over the API — nothing connected, no Passport published. */
async function newMember(request: APIRequestContext) {
  const email = uniqueEmail("guide");
  const up = await request.post("/api/v1/auth/sign-up", {
    data: { email, password: E2E_PASSWORD, confirmPassword: E2E_PASSWORD, client: "ios" },
  });
  const { token } = (await up.json()) as { token: string };
  const headers = { Authorization: `Bearer ${token}` };
  const steps: [string, unknown][] = [
    [
      "about",
      { legalName: "Riya Guide", displayName: "Riya Creates", state: "Maharashtra", city: "Pune", languages: ["en"] },
    ],
    [
      "profile",
      {
        primaryCreatorHandle: `riya.${Date.now().toString(36)}.demo`,
        categories: ["beauty"],
        primaryCategory: "beauty",
        creatorSince: "2021-01",
        platforms: ["instagram"],
      },
    ],
    ["business", { legalForm: "individual", gstStatus: "not_registered" }],
  ];
  for (const [step, data] of steps) {
    const r = await request.put(`/api/v1/onboarding/${step}`, { headers, data });
    expect(r.status(), step).toBe(204);
  }
  const consent = await (await request.get("/api/v1/consents/creator_profile", { headers })).json();
  const done = await request.post("/api/v1/onboarding/complete", {
    headers,
    data: { consentDefinitionId: consent.definition.id, agree: true },
  });
  expect(done.status()).toBe(204);
  return { email, headers };
}

test.describe("Passport guide (Dec 2026)", () => {
  test("a new member sees what Passport is for, one next step and an example; the guide hides and reopens", async ({
    page,
    request,
  }) => {
    const m = await newMember(request);
    await signIn(page, m.email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/passport");
    await expect(page.getByText(/Build a creator profile you can share with brands/)).toBeVisible();
    const guide = page.getByRole("region", { name: "Start by connecting an account" });
    await expect(guide).toContainText("CreatorCo never posts for you");
    await expect(guide.getByRole("link", { name: "Connect an account" })).toHaveAttribute("href", "/passport/connect");
    // Details are one row each under "Your details" — no completion score anywhere.
    await expect(page.getByRole("region", { name: "Your details" }).getByRole("link")).toHaveCount(4);
    await expect(page.locator("main")).not.toContainText("%");

    await guide.getByRole("link", { name: "See an example" }).click();
    await expect(page).toHaveURL(/\/passport\/example$/);
    await expect(page.getByRole("heading", { level: 1, name: "Example Passport" })).toBeVisible();
    await expect(page.locator("main")).toContainText("Meher Example");
    await expect(page.locator("main")).not.toContainText("Hillside Stays"); // brand names only when unlocked
    await page.getByRole("link", { name: "Unlocked view" }).click();
    await expect(page.locator("main")).toContainText("Hillside Stays (example)");

    await page.goto("/passport");
    await page.getByRole("button", { name: "Hide the Passport guide" }).click();
    await expect(page.getByRole("region", { name: "Start by connecting an account" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: "Start by connecting an account" })).toHaveCount(0);
    await page.getByRole("button", { name: "Guide" }).click();
    await expect(page.getByRole("region", { name: "Start by connecting an account" })).toBeVisible();

    const api = await (await request.get("/api/v1/passport/guide", { headers: m.headers })).json();
    expect(api).toMatchObject({ step: { kind: "connect" }, copy: { action: { href: "/passport/connect" } } });
    const example = await (await request.get("/api/v1/passport/example", { headers: m.headers })).json();
    expect(example.example).toBe(true);
  });

  test("a connected member is pointed to Preview, which works before anything is saved", async ({ page, request }) => {
    const m = await newMember(request);
    await signIn(page, m.email, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/passport/connect?platform=instagram");
    await page.getByRole("checkbox", { name: /I agree to connect this account/ }).check();
    await page.getByRole("button", { name: "Continue to Instagram" }).click();
    await page.getByRole("button", { name: "Allow" }).click();
    await expect(page).toHaveURL(/\/passport\?connected=instagram$/);
    const guide = page.getByRole("region", { name: "See your Passport as brands would" });
    await guide.getByRole("link", { name: "Preview your Passport" }).click();
    await expect(page).toHaveURL(/\/passport\/sharing\/preview$/);
    await expect(page.getByRole("region", { name: "Preview" })).toBeVisible();
    await page.goto("/passport/sharing");
    await expect(page.getByRole("region", { name: "How people see your Passport" })).toContainText(
      "Off during the pilot",
    );
  });
});
