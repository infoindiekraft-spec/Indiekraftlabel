import { expect, test, type Page } from "@playwright/test";
import { latestLinkFor, mailpitAvailable, uniqueEmail } from "./helpers/mailpit";
import { testAdmin } from "./helpers/supabase-admin";

// These run against the local Supabase stack (npm run db:start) and its Mailpit inbox.
const supabaseConfigured = testAdmin() !== null;

test.beforeAll(async () => {
  test.skip(!supabaseConfigured || !(await mailpitAvailable()), "Local Supabase stack (and Mailpit) is not configured");
});

async function hasSession(page: Page) {
  const cookies = await page.context().cookies();
  return cookies.some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
}

async function signUp(page: Page, email: string, password: string) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Full name (optional)" }).fill("Test Customer");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Check your inbox" })).toBeVisible();
}

test("sign up, confirm email, sign out and sign back in", async ({ page }) => {
  const email = uniqueEmail("signup");
  const password = "correct horse 1";
  await signUp(page, email, password);

  // Unconfirmed accounts cannot sign in yet.
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Please confirm your email first");
  await expect(page.getByRole("button", { name: "Resend confirmation email" })).toBeVisible();

  const link = await latestLinkFor(email, "Confirm your Indiekraft account");
  expect(new URL(link).pathname).toBe("/auth/confirm");
  await page.goto(link);
  await expect(page).toHaveURL(/\/account\?verified=1$/);
  await expect(page.getByRole("main").getByRole("status")).toContainText("Your email is confirmed");
  expect(await hasSession(page)).toBe(true);

  // A used link cannot be replayed.
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?error=link/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("invalid or has expired");

  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account(\?password=updated)?$/);
  expect(await hasSession(page)).toBe(true);
});

test("wrong password shows a clear error and keeps the email", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill("nobody@example.com");
  await page.getByLabel("Password").filter({ visible: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Email or password is incorrect.");
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue("nobody@example.com");
});

test("form validation messages are shown next to the fields", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill("not-an-email");
  await page.getByLabel("Password").filter({ visible: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveAttribute("aria-invalid", "true");
});

test("forgot password: same message for unknown emails, and reset works", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByRole("textbox", { name: "Email" }).fill(uniqueEmail("unknown"));
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists for that email");

  const email = uniqueEmail("reset");
  await signUp(page, email, "first password 1");
  await page.goto(await latestLinkFor(email, "Confirm your Indiekraft account"));
  await page.context().clearCookies();

  await page.goto("/forgot-password");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists for that email");

  await page.goto(await latestLinkFor(email, "Reset your Indiekraft password"));
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).filter({ visible: true }).fill("second password 2");
  await page.getByLabel("Confirm new password").filter({ visible: true }).fill("second password 2");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/account(\?password=updated)?$/);

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill("second password 2");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account(\?password=updated)?$/);
  expect(await hasSession(page)).toBe(true);
});

test("reset password without a valid link explains what to do", async ({ page }) => {
  await page.goto("/reset-password");
  await page.getByLabel("New password", { exact: true }).filter({ visible: true }).fill("another password");
  await page.getByLabel("Confirm new password").filter({ visible: true }).fill("another password");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("expired or was already used");
  await expect(page.getByRole("link", { name: "Request a new link" })).toBeVisible();
});

test("login ignores off-site next parameters", async ({ page }) => {
  await page.goto("/login?next=//evil.example");
  await expect(page.locator('input[name="next"]')).toHaveValue("/account");
});
