import { expect, test } from "@playwright/test";

const ROUTES = [
  "/",
  "/get-started",
  "/login",
  "/signup",
  "/dashboard",
  "/dashboard/discovery",
  "/dashboard/reports",
  "/client/intake",
  "/client/dashboard",
];

for (const route of ROUTES) {
  test(`route ${route} renders without console or page errors`, async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    const response = await page.goto(route, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
}

test("removed playground routes return 404", async ({ page }) => {
  const response = await page.goto("/playground", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(404);
});

test("root landing page renders hero, showcase, and audience strip with no horizontal overflow", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });

  await expect(page.getByText("Your AI Business Analyst", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Clarity before you build\./i })).toBeVisible();
  await expect(page.getByText(/Transform any client conversation into evidence-backed requirements/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /Analyze a client request/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /Explore how it works/i })).toBeVisible();

  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasOverflow).toBe(false);

  // Audience Strip
  const audience = page.getByRole("region", { name: "Built for" });
  await audience.scrollIntoViewIfNeeded();
  await expect(audience.getByText("Built for")).toBeVisible();
  await expect(audience.getByText("Freelancers")).toBeVisible();
  await expect(audience.getByText("Agencies")).toBeVisible();
  await expect(audience.getByText("Product Teams")).toBeVisible();
  await expect(audience.getByText("Businesses")).toBeVisible();
});

test("navbar supports desktop dropdown, keyboard escape, and sticky scroll on root", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop navbar test");
  await page.goto("/", { waitUntil: "networkidle" });

  const header = page.locator("header");
  await expect(header.getByRole("link", { name: /CLARIVO/i })).toBeVisible();
  await expect(header.getByRole("link", { name: "Use Cases" })).toBeVisible();
  await expect(header.getByRole("link", { name: "How it Works" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Pricing" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(header.getByRole("link", { name: /Get Started/i })).toBeVisible();

  const productBtn = header.getByRole("button", { name: "Product" });
  await productBtn.click();
  await expect(page.getByRole("menu", { name: "Product capabilities" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Discovery Studio/i })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "Product capabilities" })).toBeHidden();

  await page.evaluate(() => window.scrollTo(0, 240));
  await expect(header).toHaveClass(/backdrop-blur-md/);
});

test("navbar supports mobile navigation drawer on root", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile navbar test");
  await page.goto("/", { waitUntil: "networkidle" });

  const openBtn = page.getByRole("button", { name: "Open navigation menu" });
  await openBtn.click();
  const mobileNav = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(mobileNav).toBeVisible();

  await mobileNav.getByRole("button", { name: "Product", exact: true }).click();
  await expect(mobileNav.getByRole("link", { name: "Living Blueprint" })).toBeVisible();

  await page.getByRole("button", { name: "Close navigation menu" }).click();
  await expect(mobileNav).toBeHidden();
});

test("features, marquee, and footer render cleanly on root", async ({ page, isMobile }) => {
  await page.goto("/", { waitUntil: "networkidle" });

  // Features CardSwap
  await expect(page.getByText("Powered by Intelligence")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Everything you need to build with clarity\./i })).toBeVisible();
  await expect(page.locator(".clarivo-feature-card")).toHaveCount(10);

  const activeRegion = page.locator("[data-active-feature]");
  await expect(activeRegion).toHaveAttribute("data-active-feature", "analysis");
  await page.locator('[data-swap-index="0"]').click();
  await expect(activeRegion).toHaveAttribute("data-active-feature", "classification");

  // Marquee
  const marquee = page.locator("[data-marquee-section]");
  await marquee.scrollIntoViewIfNeeded();
  await expect(marquee).toBeVisible();
  await expect(marquee.locator("h1, h2, h3, h4")).toHaveCount(0);
  if (!isMobile) {
    const box = await marquee.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(180);
    expect(box!.height).toBeLessThanOrEqual(250);
  }

  // Footer
  const footer = page.locator("footer");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeVisible();
  await expect(footer.getByRole("heading", { name: /Great projects begin\s*with clarity\./i })).toBeVisible();
  await expect(footer.getByRole("link", { name: /Get Started/i }).first()).toHaveAttribute("href", "/get-started");
  await expect(footer.getByText("© 2026 CLARIVO.")).toBeVisible();
});

test("get-started page renders role cards, interactive demo, and safe auth/client entry", async ({ page }) => {
  await page.goto("/get-started", { waitUntil: "networkidle" });

  await expect(page.getByText("YOUR JOURNEY STARTS HERE")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Great projects begin with clarity\./i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "I'm a Developer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "I'm a Client" })).toBeVisible();

  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasOverflow).toBe(false);

  // Interactive Judge Demo drawer
  await page.getByRole("button", { name: /Experience the Interactive Demo/i }).click();
  await expect(page.getByRole("button", { name: /Try as Developer/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Try as Client/i })).toBeVisible();
  await page.getByRole("button", { name: /Try as Client/i }).click();
  await expect(page.getByText(/Authorized Client Intake Session Required/i)).toBeVisible();

  // Unauthenticated client entry shows honest token/sign-in panel
  await page.getByRole("button", { name: /Continue as Client/i }).click();
  await expect(page.getByText("Client Access Required")).toBeVisible();
});

test("login and signup pages render validated forms and password visibility toggle", async ({ page }) => {
  await page.goto("/login?next=/dashboard", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /Sign in to CLARIVO/i })).toBeVisible();

  const passwordInput = page.getByLabel("Password", { exact: true });
  await expect(passwordInput).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "text");

  await page.getByRole("link", { name: /Create an account/i }).click();
  await expect(page).toHaveURL(/\/signup\?next=%2Fdashboard/);
  await expect(page.getByRole("heading", { name: /Create your CLARIVO account/i })).toBeVisible();
});

test("production dashboard enforces authentication gate when unauthenticated", async ({ page }) => {
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /Sign in to access your workspace/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sign In/i })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: /Create Account/i })).toHaveAttribute("href", "/signup");
});
