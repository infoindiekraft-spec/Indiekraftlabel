import { expect, test, type Page } from "@playwright/test";
import { testAdmin } from "./helpers/supabase-admin";

/*
 * The stylist with the labelled mock model (AI_PROVIDER=mock) over the seeded local catalogue:
 * real tools, real stock and prices, product cards, and add to cart only after the customer
 * taps the confirmation card.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }, info) => {
  if (!info.title.startsWith("sample mode")) test.skip(!admin, "The stylist needs the local Supabase stack");
  // A network address of its own, so the per-person message limit is not shared between tests.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` });
});
const rand = () => Math.floor(Math.random() * 250) + 1;

async function openStylist(page: Page) {
  await page.getByRole("button", { name: "Ask the stylist" }).click();
  const panel = page.getByRole("dialog", { name: "Indiekraft Stylist" });
  await expect(panel).toBeVisible();
  return panel;
}

async function ask(page: Page, text: string) {
  const panel = page.getByRole("dialog", { name: "Indiekraft Stylist" });
  await panel.getByLabel("Message the stylist").fill(text);
  await panel.getByRole("button", { name: "Send" }).click();
}

test("suggests real products within a budget as cards", async ({ page }) => {
  await page.goto("/collections/all");
  const panel = await openStylist(page);
  await panel.getByRole("button", { name: "Shirts under ₹2,000" }).click();

  await expect(panel.getByText(/^\[TEST\/MOCK\] I found \d+ pieces? that could work\.$/)).toBeVisible();
  await expect(panel.getByText("Test replies, not the real assistant.")).toBeVisible();
  const cards = panel.getByRole("list", { name: "Suggested products" }).getByRole("link");
  // Every suggestion is within budget: the oxford shirt (₹1,890) is in, the linen shirt (₹2,190) is not.
  const hrefs = await cards.evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  expect(hrefs).toContain("/products/sample-oxford-shirt");
  expect(hrefs).not.toContain("/products/sample-linen-shirt");
  for (const text of await cards.allInnerTexts()) {
    const price = Number(text.match(/₹([\d,]+)/)![1].replace(/,/g, ""));
    expect(price).toBeLessThanOrEqual(2000);
  }
  const reply = await panel.getByText(/I found \d+ piece/).innerText();
  // The conversation survives moving to another page in the same tab.
  await panel.getByRole("link", { name: /Sample Oxford Shirt/ }).click();
  await expect(page).toHaveURL(/\/products\/sample-oxford-shirt$/);
  await openStylist(page);
  await expect(page.getByText(reply)).toBeVisible();
});

test("adds to the cart only after the customer confirms on the card", async ({ page }) => {
  await page.goto("/collections/all");
  const panel = await openStylist(page);
  await ask(page, "Add the oxford shirt in size M");

  const card = panel.locator("div", { has: page.getByRole("button", { name: "Add to cart" }) }).last();
  await expect(panel.getByText("[TEST/MOCK] Tap Add to cart on the card to confirm.")).toBeVisible();
  await expect(card).toContainText("Oxford");
  await expect(card).toContainText("Size M");
  await expect(card).toContainText("₹1,890");
  // Nothing is in the cart yet.
  await expect(page.getByRole("button", { name: /^Open cart, 0 items$/ })).toBeAttached();

  await card.getByRole("button", { name: "Add to cart" }).click();
  await expect(panel.getByText("Added to your cart")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open cart, 1 item" })).toBeAttached();

  await panel.getByRole("button", { name: "View cart" }).click();
  await expect(page.getByRole("dialog", { name: "Indiekraft Stylist" })).toBeHidden();
  const cart = page.getByRole("dialog", { name: /cart/i });
  await expect(cart).toContainText("Oxford");
});

test("keeps messages within the length limit and offers a new chat", async ({ page }) => {
  await page.goto("/search");
  const panel = await openStylist(page);
  await panel.getByLabel("Message the stylist").fill("x".repeat(1001));
  await expect(panel.getByText(/Please keep it under 1,000 characters/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Send" })).toBeDisabled();

  await ask(page, "linen");
  await expect(panel.getByRole("list", { name: "Suggested products" })).toBeVisible();
  await panel.getByRole("button", { name: "New chat" }).click();
  await expect(panel.getByRole("list", { name: "Suggested products" })).toHaveCount(0);
  await expect(panel.getByRole("list", { name: "Suggestions" })).toBeVisible();
});

test("is offered on shopping pages only", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask the stylist" })).toHaveCount(0);
  await page.goto("/products/sample-linen-shirt");
  await expect(page.getByRole("button", { name: "Ask the stylist" })).toBeVisible();
});

test("sample mode: no stylist without the database (it answers only from real store data)", async ({ page }) => {
  test.skip(!!admin, "Runs only without Supabase");
  await page.goto("/collections/all");
  await expect(page.getByRole("heading", { name: "All products" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask the stylist" })).toHaveCount(0);
});
