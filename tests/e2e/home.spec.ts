import { expect, test } from "@playwright/test";

test("homepage shows every section with catalogue products", async ({ page }) => {
  await page.goto("/");
  for (const name of [
    "Sample Collection One",
    "New arrivals",
    "Best sellers",
    "Placeholder brand story",
    "Placeholder campaign title",
    "Find your piece",
    "Featured",
    "@indiekraftlabel",
    "First to know.",
  ]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeAttached();
  }
  // Products come from the catalogue source and are marked as samples.
  await expect(page.getByRole("list", { name: "New arrivals" }).getByRole("article").first()).toBeAttached();
  await expect(page.getByText("Sample", { exact: true }).first()).toBeAttached();
});

test("no horizontal overflow", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("newsletter validates and says plainly that nothing is saved yet", async ({ page }) => {
  await page.goto("/");
  const form = page.locator("form").filter({ hasText: "Email address" });
  await form.getByLabel("Email address").fill("not-an-email");
  await form.getByRole("button", { name: "Subscribe" }).click();
  await expect(form.getByRole("status")).toHaveText("Enter a valid email address.");
  await form.getByLabel("Email address").fill("test@example.com");
  await form.getByRole("button", { name: "Subscribe" }).click();
  await expect(form.getByRole("status")).toContainText("was not saved");
});
