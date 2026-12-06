import { expect, test } from "@playwright/test";

test.describe("Study Watch 2.0 End-to-End Verification", () => {
  test("renders immersive focus workspace with zero overflow, timer controls, modes, and command palette", async ({
    page,
    isMobile,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page).toHaveTitle("Study Watch - Find your focus.");

    const timer = page.getByRole("timer");
    await expect(timer).toBeVisible();
    await expect(timer).toHaveText("00:00");

    // Verify no horizontal overflow
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);

    // Start, tick, pause, reset
    await page.getByRole("button", { name: "Start timer" }).click();
    await expect(timer).not.toHaveText("00:00");
    await page.getByRole("button", { name: "Pause timer" }).click();
    await expect(timer).not.toHaveText("00:00");

    await page.getByRole("button", { name: "Reset timer" }).click();
    await expect(timer).toHaveText("00:00");

    // Switch modes via segmented control
    await page.getByRole("tab", { name: "Pomodoro" }).click();
    await expect(timer).toHaveText("25:00");

    await page.getByRole("tab", { name: "Countdown" }).click();
    await expect(timer).toHaveText("25:00");

    await page.getByRole("tab", { name: "Clock" }).click();
    await expect(page.locator('output[role="status"]')).toBeVisible();

    await page.getByRole("tab", { name: "Stopwatch" }).click();

    if (!isMobile) {
      // Command palette shortcut on desktop
      await page.keyboard.press("Control+k");
      await expect(
        page.getByPlaceholder("Type a command, task, subject, preset, or route…")
      ).toBeVisible();
      await page.keyboard.press("Escape");

      // Zen mode toggle via dock button & recovery
      await page.getByRole("button", { name: "Zen Mode" }).click();
      await expect(page.getByRole("button", { name: "Exit Zen Mode (Z)" })).toBeVisible();
      await page.getByRole("button", { name: "Exit Zen Mode (Z)" }).click();
    } else {
      // Mobile floating bottom navigation and More bottom sheet
      await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
      await page.getByRole("button", { name: "More navigation and account options" }).click();
      await expect(page.getByText("Study Watch Workspace")).toBeVisible();
      await page.keyboard.press("Escape");
    }

    expect(errors).toEqual([]);
  });

  test("planner quick-add, task-to-focus link, and session history flow", async ({ page }) => {
    await page.goto("/planner");
    await expect(page.getByRole("heading", { name: "Study Planner", level: 1 })).toBeVisible();

    await page.getByLabel("Quick add task title").fill("Review Thermodynamics Notes");
    await page.getByLabel("Quick add subject").fill("Physics");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await expect(page.getByText("Review Thermodynamics Notes")).toBeVisible();

    // Start focus directly from task -> navigates to Focus Room
    await page.getByRole("button", { name: "Focus" }).first().click();
    await page.waitForURL("**/");
    await expect(page.getByText("Physics", { exact: true }).first()).toBeVisible();
  });

  test("verifies all workspace routes, atmosphere studio, settings, and API health", async ({
    page,
    request,
  }) => {
    for (const [route, heading] of [
      ["/calendar", "Study Calendar"],
      ["/subjects", "Subjects"],
      ["/insights", "Insights & Analytics"],
      ["/sessions", "Session History"],
      ["/exams", "Exam Preparation"],
      ["/atmosphere", "Atmosphere Studio"],
      ["/settings", "Settings"],
      ["/welcome", "A calm, atmospheric workspace built for deep study."],
    ] as const) {
      await page.goto(route);
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow).toBe(false);
    }

    // Atmosphere Studio: select another wallpaper and switch to Sound Mixer tab
    await page.goto("/atmosphere");
    await page.getByRole("button", { name: "Sunlit Vine Library", exact: true }).click();
    await page.getByRole("tab", { name: "Sound Mixer" }).click();
    await expect(page.getByRole("heading", { name: "Ambient Sound Studio" })).toBeVisible();

    // API routes check
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);

    const planRes = await request.post("/api/ai/study-plan", {
      data: {
        examName: "Calculus Final",
        examDate: "2026-12-25",
        dailyAvailableHours: 2,
        subjects: ["Math"],
        topics: [{ title: "Integrals", difficulty: "hard", estimatedHours: 3, completed: false }],
      },
    });
    expect(planRes.status()).toBe(200);
    const planJson = await planRes.json();
    expect(planJson.source).toBe("rule-based");
    expect(planJson.schedule).toHaveLength(1);
  });

  test("supports 320px narrow mobile viewport, reduced motion, and manual session persistence", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");

    await expect(page.getByRole("timer")).toBeVisible();
    const narrowOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(narrowOverflow).toBe(false);

    // Ensure mode switcher tablist can scroll horizontally on narrow screens
    const modeTablist = page.getByRole("tablist", { name: "Timer mode" });
    const tablistScrollable = await modeTablist.evaluate((el) => {
      el.scrollLeft = 220;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollLeft: el.scrollLeft };
    });
    expect(tablistScrollable.scrollWidth).toBeGreaterThan(tablistScrollable.clientWidth);
    expect(tablistScrollable.scrollLeft).toBeGreaterThan(0);

    // Ensure center timer controls fit inside 320px without horizontal clipping
    for (const btnName of ["Start timer", "Presets", "Log manual study time"]) {
      const box = await page.getByRole("button", { name: btnName }).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    }

    // Explicit Ambient visual layer animates even when OS prefers reduced motion
    await page.goto("/atmosphere");
    await page.getByRole("button", { name: /^rain$/i }).click();
    await expect(page.locator(".sw-rain-streak").first()).toBeVisible();
    const rainDuration = await page
      .locator(".sw-rain-streak")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
    expect(rainDuration).toBeGreaterThan(0.1);
    await page.goto("/");
    await expect(page.getByRole("timer")).toBeVisible();
    await expect(page.locator(".sw-rain-streak").first()).toBeVisible();

    // Tablet portrait (768x1024) exposes primary navigation pills in header
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(
      page.locator('nav[aria-label="Primary workspace navigation"] a').first()
    ).toBeVisible();

    // Landscape phone (844x390) keeps primary controls visible within viewport height
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(async () => {
      const landscapeStart = await page.getByRole("button", { name: "Start timer" }).boundingBox();
      expect(landscapeStart).not.toBeNull();
      expect(landscapeStart!.y + landscapeStart!.height).toBeLessThanOrEqual(390);
    }).toPass({ timeout: 3000 });
    await page.setViewportSize({ width: 320, height: 640 });

    // Log a manual study session and verify it appears in Session History
    await page.goto("/sessions");
    await page.getByRole("button", { name: "Log manual" }).click();
    await page.getByLabel("Session title").fill("Organic Chemistry Mechanisms");
    await page.getByLabel("Subject", { exact: true }).fill("Chemistry");
    await page.getByLabel("Duration (minutes)").fill("45");
    await page.getByRole("button", { name: "Add study time" }).click();

    const sessionTitle = page.locator("p:visible", {
      hasText: "Organic Chemistry Mechanisms",
    });
    await expect(sessionTitle).toBeVisible();
    await page.reload();
    await expect(sessionTitle).toBeVisible();
  });
});
