import { expect, test } from "@playwright/test";

const unavailableCatalog = {
  plans: [
    { planId: "freelancer", planName: "Freelancer", billingCycle: "MONTHLY", available: false, amountSubunits: null, currency: null },
    { planId: "freelancer", planName: "Freelancer", billingCycle: "YEARLY", available: false, amountSubunits: null, currency: null },
    { planId: "agency", planName: "Agency / Team", billingCycle: "MONTHLY", available: false, amountSubunits: null, currency: null },
    { planId: "agency", planName: "Agency / Team", billingCycle: "YEARLY", available: false, amountSubunits: null, currency: null },
  ],
};

test("pricing stays disabled and fits common viewport widths", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "chromium-mobile", "The desktop project resizes the same page through every required width.");
  await page.route("**/api/v1/billing/plans", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(unavailableCatalog) }),
  );
  await page.goto("/");
  const section = page.locator("#pricing");
  await expect(section).toBeVisible();
  await expect(page.getByText("Paid plan prices are still being finalized. No payment can be started yet.")).toBeVisible();

  const checkout = page.getByRole("button", { name: "Continue to secure checkout" });
  await expect(checkout).toBeDisabled();
  for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(section).toBeVisible();
    const dimensions = await section.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
    await expect(checkout).toBeDisabled();
  }
});
