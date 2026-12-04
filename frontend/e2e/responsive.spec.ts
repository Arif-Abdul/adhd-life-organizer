import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "StrongPass123!";

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

function visibleNav(page: Page, projectName: string) {
  return page.getByTestId(projectName === "mobile" ? "mobile-nav" : "desktop-nav");
}

async function register(page: Page): Promise<string> {
  const email = uniqueEmail();
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Password/).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

test("landing page introduces the product and routes to auth", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A calmer place for your thoughts to land." }),
  ).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(/\/register$/);

  await page.goto("/");
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("layout is responsive and navigation works at this viewport", async ({ page }, testInfo) => {
  await register(page);

  const mobile = testInfo.project.name === "mobile";
  const desktopNav = page.getByTestId("desktop-nav");
  const mobileNav = page.getByTestId("mobile-nav");
  if (mobile) {
    await expect(desktopNav).toBeHidden();
    await expect(mobileNav).toBeVisible();
  } else {
    await expect(desktopNav).toBeVisible();
    await expect(mobileNav).toBeHidden();
  }

  await visibleNav(page, testInfo.project.name).getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByRole("button", { name: "New task" })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();

  const loginOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(loginOverflow).toBeLessThanOrEqual(1);
});

test("a user can capture, process, and complete a task", async ({ page }, testInfo) => {
  await register(page);

  const thought = `e2e buy oat milk ${Date.now()}`;
  await page.getByPlaceholder(/e\.g\. I need to finish the website/).fill(thought);
  await page.getByRole("button", { name: "Capture thought" }).click();
  await expect(page.getByRole("button", { name: "Captured!" })).toBeVisible();

  await page.getByRole("link", { name: "Open inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByText(thought).first()).toBeVisible();

  await page.getByRole("button", { name: "Move to tasks" }).first().click();
  await expect(page.getByText("Inbox is clear. Nice work.")).toBeVisible();

  await visibleNav(page, testInfo.project.name).getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page.getByText(thought).first()).toBeVisible();
  await page.getByRole("link", { name: new RegExp(thought) }).click();
  await expect(page).toHaveURL(/\/tasks\/\d+$/);

  await page.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(page.getByRole("button", { name: "Complete", exact: true })).toHaveCount(0);

  await page.goto("/dashboard");
  await expect(page.getByText("1 completed · 0 open")).toBeVisible();
});

test("login works after logging out and rejects a wrong password", async ({ page }, testInfo) => {
  const email = await register(page);

  await visibleNav(page, testInfo.project.name).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Invalid email or password")).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Your next step" })).toBeVisible();
});

test("focus mode, recovery mode, and settings profile update work cleanly", async ({ page }, testInfo) => {
  await register(page);

  await visibleNav(page, testInfo.project.name).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByLabel("Display name", { exact: true }).fill("Sam");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.goto("/focus");
  await expect(page.getByText("Focus Mode")).toBeVisible();

  await page.goto("/recovery");
  await expect(page.getByRole("heading", { name: "Make a simpler plan" })).toBeVisible();
});
