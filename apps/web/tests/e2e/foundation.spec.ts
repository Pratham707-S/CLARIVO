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
      if (msg.type() === "error" && !msg.text().includes("status of 401")) {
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
  await expect(page.getByRole("button", { name: /Open Demo Developer Dashboard/i })).toBeVisible();
  await page.getByRole("button", { name: /Try as Client/i }).click();
  await expect(page.getByRole("button", { name: /Open Demo Client Intake/i })).toBeVisible();

  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "Auth required", requestId: "e2e" } }),
    }),
  );

  // Unauthenticated client entry shows honest token/sign-in panel
  await page.getByRole("button", { name: /Continue as Client/i }).click();
  await expect(page.getByText("Client Access Required")).toBeVisible({ timeout: 10000 });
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
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "Auth required", requestId: "e2e" } }),
    }),
  );

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Sign in to access your workspace/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sign In/i })).toHaveAttribute("href", "/login?next=/dashboard");
  await expect(page.getByRole("link", { name: /Create Account/i })).toHaveAttribute("href", "/signup?next=/dashboard");
});

test("authenticated developer overview dashboard renders metrics, reports, projects, and workspace tabs", async ({
  page,
  isMobile,
}) => {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: { id: "user-1", email: "pratham@clarivo.dev" } }),
    }),
  );

  await page.route("**/api/v1/projects", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        projects: [
          { id: "proj-1", name: "Clinic Booking Platform", createdAt: "2026-12-06T04:00:00.000Z", role: "OWNER" },
          { id: "proj-2", name: "School Management System", createdAt: "2026-12-05T10:00:00.000Z", role: "OWNER" },
        ],
      }),
    }),
  );

  await page.route("**/api/v1/projects/*/overview", (route) => {
    const url = route.request().url();
    const isFirst = url.includes("proj-1");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        project: {
          id: isFirst ? "proj-1" : "proj-2",
          name: isFirst ? "Clinic Booking Platform" : "School Management System",
          createdAt: "2026-12-06T04:00:00.000Z",
          updatedAt: "2026-12-06T05:30:00.000Z",
        },
        requirementCounts: isFirst
          ? { CONFIRMED: 8, UNCLEAR: 3, MISSING: 2, SUGGESTED: 4 }
          : { CONFIRMED: 5, UNCLEAR: 1, MISSING: 1, SUGGESTED: 2 },
        interviews: isFirst
          ? [{ id: "int-1", status: "IN_PROGRESS", stateVersion: 2, updatedAt: "2026-12-06T05:15:00.000Z" }]
          : [],
        blockers: isFirst
          ? [{ id: "blk-1", requirementId: null, kind: "UNRESOLVED", description: "SMS provider pending" }]
          : [],
        brief: isFirst ? null : { id: "brief-2" },
        reportJob: isFirst
          ? { id: "job-1", status: "RUNNING", attempts: 1, errorCode: null, updatedAt: "2026-12-06T05:25:00.000Z" }
          : { id: "job-2", status: "SUCCEEDED", attempts: 1, errorCode: null, updatedAt: "2026-12-06T05:20:00.000Z" },
        activity: [
          {
            id: isFirst ? "evt-1" : "evt-2",
            action: isFirst ? "REQUIREMENT_REVISED" : "REPORT_JOB_SUCCEEDED",
            createdAt: "2026-12-06T05:20:00.000Z",
          },
        ],
      }),
    });
  });

  await page.route("**/api/v1/projects/*/telegram/connections", (route) => {
    const isFirst = route.request().url().includes("proj-1");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        connections: isFirst
          ? [
              {
                id: "tg-1",
                projectId: "proj-1",
                clientUserId: "client-1",
                telegramChatId: "123456789",
                status: "ACTIVE",
                createdAt: "2026-12-06T05:00:00.000Z",
                revokedAt: null,
              },
            ]
          : [],
      }),
    });
  });

  await page.route("**/api/v1/projects/*/requirements", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ requirements: [] }),
    }),
  );

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: /Welcome back, pratham\./i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Analyze a Request" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Interview a Client" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review AI Reports" })).toBeVisible();
  await expect(page.getByText("Total Projects")).toBeVisible();
  await expect(page.getByText("Active Interviews")).toBeVisible();
  await expect(page.getByText("AI Reports Ready")).toBeVisible();
  await expect(page.getByText("Pending Reviews")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your Projects" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Incoming AI Reports" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Requirements Snapshot" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Telegram Integration" })).toBeVisible();
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();

  // Open 3-tab AI workspace via Card 1 CTA
  await page.getByRole("button", { name: /Start Analysis/i }).click();
  await expect(page.getByRole("button", { name: "Paste Request" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload Files" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Interview" })).toBeVisible();

  await page.getByRole("button", { name: "Upload Files" }).click();
  await expect(page.getByText("Document Upload Parsing Not Yet Available")).toBeVisible();

  await page.getByRole("button", { name: "Close workspace panel" }).click();

  if (!isMobile) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("header").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "/Users/pratham/.gemini/antigravity/brain/faee2c33-66c4-43b2-bf7e-71e3e3168a85/overview-v4-desktop-1440.png",
    });
  } else {
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasOverflow).toBe(false);
    await page.locator("header").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "/Users/pratham/.gemini/antigravity/brain/faee2c33-66c4-43b2-bf7e-71e3e3168a85/overview-v4-mobile-390.png",
    });
  }
});

test("discovery studio renders classification filters, client request, requirements drawer, and key questions", async ({
  page,
  isMobile,
}) => {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: { id: "demo-1", email: "demo-judge@demo.clarivo.invalid" },
        demo: { isDemo: true, displayName: "Guest Developer" },
      }),
    }),
  );

  await page.route("**/api/v1/projects", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        projects: [
          {
            id: "proj-1",
            name: "CLARIVO Judge Demo Workspace",
            createdAt: "2026-12-06T04:00:00.000Z",
            role: "OWNER",
          },
        ],
      }),
    }),
  );

  await page.route("**/api/v1/projects/proj-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        project: {
          id: "proj-1",
          name: "CLARIVO Judge Demo Workspace",
          createdAt: "2026-12-06T04:00:00.000Z",
          updatedAt: "2026-12-06T05:30:00.000Z",
          messages: [
            {
              id: "msg-1",
              projectId: "proj-1",
              content:
                "I want a website like Amazon for my clothing business. Customers should be able to order clothes online. It should be fast and affordable.",
              channel: "WEB_INTERVIEW",
              createdAt: "2026-12-06T05:24:00.000Z",
            },
            {
              id: "msg-2",
              projectId: "proj-1",
              content: "Please also support UPI and Cash on Delivery checkout.",
              channel: "TELEGRAM",
              createdAt: "2026-12-06T05:30:00.000Z",
            },
          ],
        },
      }),
    }),
  );

  await page.route("**/api/v1/projects/proj-1/overview", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        project: {
          id: "proj-1",
          name: "CLARIVO Judge Demo Workspace",
          createdAt: "2026-12-06T04:00:00.000Z",
          updatedAt: "2026-12-06T05:30:00.000Z",
        },
        requirementCounts: { CONFIRMED: 1, UNCLEAR: 1, MISSING: 1, SUGGESTED: 1 },
        interviews: [],
        blockers: [],
        brief: null,
        reportJob: null,
        activity: [],
      }),
    }),
  );

  await page.route("**/api/v1/projects/proj-1/requirements", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        requirements: [
          {
            id: "req-1",
            projectId: "proj-1",
            description: "Online clothing store: Customers should be able to order clothes online.",
            classification: "CONFIRMED",
            category: "FEATURE",
            status: "APPROVED",
            approvalStatus: "APPROVED",
            version: 1,
            evidence: [
              {
                id: "ev-1",
                quotedText: "Customers should be able to order clothes online.",
                sourceMessageId: "msg-1",
                createdAt: "2026-12-06T05:24:00.000Z",
              },
            ],
          },
          {
            id: "req-2",
            projectId: "proj-1",
            description: "Single or multiple sellers?: Client referenced Amazon, but seller model is unspecified.",
            classification: "UNCLEAR",
            category: "BUSINESS_RULE",
            status: "CLARIFYING",
            approvalStatus: "PENDING",
            version: 1,
            evidence: [],
          },
          {
            id: "req-3",
            projectId: "proj-1",
            description: "Payment method: No payment preferences provided (UPI, cards, COD, etc.).",
            classification: "MISSING",
            category: "INTEGRATION",
            status: "PROPOSED",
            approvalStatus: "PENDING",
            version: 1,
            evidence: [],
          },
          {
            id: "req-4",
            projectId: "proj-1",
            description: "Size and color variants: Likely required for a clothing business.",
            classification: "SUGGESTED",
            category: "FEATURE",
            status: "PROPOSED",
            approvalStatus: "PENDING",
            version: 2,
            evidence: [],
          },
        ],
      }),
    }),
  );

  await page.route("**/api/v1/projects/proj-1/clarifications", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        clarifications: [
          {
            id: "clr-1",
            projectId: "proj-1",
            requirementId: "req-2",
            question: "Do you need a marketplace (multiple sellers) or a single-seller store?",
            priority: "HIGH",
            status: "OPEN",
            createdAt: "2026-12-06T05:25:00.000Z",
          },
          {
            id: "clr-2",
            projectId: "proj-1",
            requirementId: "req-3",
            question: "Which payment methods should be supported?",
            priority: "MEDIUM",
            status: "OPEN",
            createdAt: "2026-12-06T05:26:00.000Z",
          },
        ],
      }),
    }),
  );

  await page.route("**/api/v1/projects/proj-1/conflicts", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ conflicts: [] }),
    }),
  );

  await page.route("**/api/v1/projects/proj-1/requirements/req-4/history", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        requirementId: "req-4",
        currentVersion: 2,
        versions: [
          { version: 1, description: "Size variants only", createdAt: "2026-12-06T05:20:00.000Z" },
          {
            version: 2,
            description: "Size and color variants: Likely required for a clothing business.",
            createdAt: "2026-12-06T05:25:00.000Z",
          },
        ],
      }),
    }),
  );

  await page.goto("/dashboard/discovery", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Discovery Studio" })).toBeVisible();
  if (!isMobile) {
    await expect(page.getByText("Demo Workspace", { exact: true })).toBeVisible();
    await expect(page.getByText("Guest Developer").first()).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Client Request" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI Discovered Requirements" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Key Questions to Clarify" })).toBeVisible();
  await expect(page.getByText("Do you need a marketplace (multiple sellers) or a single-seller store?")).toBeVisible();

  // Filter by Unclear classification card and reset
  await page.getByRole("button", { name: /Unclear.*Need more information/i }).click();
  await expect(page.getByText(/Single or multiple sellers/i)).toBeVisible();
  await expect(page.getByText(/Online clothing store/i)).toBeHidden();
  await page.getByRole("button", { name: /Unclear.*Need more information/i }).click();
  await expect(page.getByText(/Online clothing store/i)).toBeVisible();

  // Open Full Conversation drawer
  await page.getByRole("button", { name: /View Full Conversation/i }).click();
  await expect(page.getByRole("dialog", { name: /Full Client Conversation/i })).toBeVisible();
  await expect(page.getByText("Please also support UPI and Cash on Delivery checkout.")).toBeVisible();
  await page.getByRole("button", { name: "Close conversation drawer" }).click();

  // Open Requirement Details drawer
  await page
    .getByText(/Online clothing store/i)
    .first()
    .click();
  await expect(page.getByRole("dialog", { name: "Requirement Details" })).toBeVisible();
  await expect(page.getByText(/Exact Source Evidence/i)).toBeVisible();
  await page.getByRole("button", { name: "Close requirement details" }).click();

  // Expand governance sections
  await page.getByRole("button", { name: /Contradictions/i }).click();
  await expect(page.getByText(/No contradictions detected across current project messages\./i)).toBeVisible();
  await page.getByRole("button", { name: /Recent Requirement Changes/i }).click();
  await expect(page.getByText("Size variants only")).toBeVisible();
});
