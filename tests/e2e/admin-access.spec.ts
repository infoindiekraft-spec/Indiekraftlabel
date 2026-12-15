import { expect, test } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { asNewVisitor } from "./helpers/visitor";

/*
 * Admin access is decided on the server for every request: signed-out visitors are sent to
 * sign in, customers get the store's "not found" page, staff and admins get the admin area.
 * (The check runs inside the streamed response, so the HTTP status is already 200 when the
 * not-found content arrives; what matters is that no admin content is sent.)
 */
const admin = testAdmin();
const PASSWORD = "e2e-Password-123";

test.beforeEach(async ({ page }) => {
  await asNewVisitor(page);
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
});

test.describe("with accounts", () => {
  test.skip(!admin, "Needs the local Supabase stack");

  test("a customer gets the not-found page and no admin link", async ({ page }) => {
    const email = uniqueEmail("e2e-admin-customer");
    await createConfirmedUser(admin!, email, PASSWORD);
    await signInViaUi(page, email, PASSWORD);
    await expect(page.getByRole("link", { name: "Open admin" })).toHaveCount(0);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page could not be found.");
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
    expect(await page.content()).not.toContain("Indiekraft <!-- -->Admin");
    expect(await page.content()).not.toContain(email + " · ");
  });

  test("staff reach the admin area from their account", async ({ page }) => {
    const email = uniqueEmail("e2e-admin-staff");
    const id = await createConfirmedUser(admin!, email, PASSWORD);
    const { error } = await admin!.from("user_roles").insert({ user_id: id, role: "staff" });
    if (error) throw error;
    await signInViaUi(page, email, PASSWORD);
    await page.getByRole("link", { name: "Open admin" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
    await expect(page.getByText(`${email} · Staff`)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(await page.locator('meta[name="robots"]').getAttribute("content")).toMatch(/noindex/);

    // Losing the role takes effect on the next request.
    await admin!.from("user_roles").delete().eq("user_id", id);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page could not be found.");
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
  });
});
