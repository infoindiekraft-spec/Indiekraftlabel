import { expect, test } from "@playwright/test";
import { signInAsStaff } from "./helpers/staff";
import { testAdmin } from "./helpers/supabase-admin";
import { asNewVisitor } from "./helpers/visitor";

/*
 * Acceptance flow C (products part): create a product, add sizes, price it, publish it, see it
 * in the store, change stock and see availability change, unpublish, delete. Slugs start with
 * e2e-test-product- so global setup removes anything a failed run leaves behind.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Needs the local Supabase stack");
  await asNewVisitor(page);
});

test("staff create, price, stock, publish, unpublish and delete a product", async ({ page }) => {
  const key = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const name = `E2E Test Product ${key}`;
  const slug = `e2e-test-product-${key}`;
  const sku = `E2E-${key}`.toUpperCase();
  await signInAsStaff(page, admin!, "staff", "/admin/products");
  const main = page.locator("#admin-main");

  await main.getByRole("link", { name: "New product" }).click();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("New product");

  // Mistakes are explained and what was typed stays.
  await main.getByRole("textbox", { name: "Name" }).fill(name);
  await main.getByRole("textbox", { name: "Selling price (₹)" }).fill("12.345");
  await main.getByRole("button", { name: "Create draft" }).click();
  await expect(main.getByText("Enter a SKU.")).toBeVisible();
  await expect(main.getByText("Enter the selling price in rupees, like 1299 or 1299.50.")).toBeVisible();
  await expect(main.getByRole("textbox", { name: "Name" })).toHaveValue(name);
  await expect(main.getByRole("textbox", { name: "Web address" })).toHaveValue(slug);

  await main.getByRole("textbox", { name: "Selling price (₹)" }).fill("");
  await main.getByRole("textbox", { name: "SKU" }).fill(sku);
  await main.getByRole("button", { name: "Create draft" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}\?created=1$/);
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(main.getByText("Selling price missing")).toBeVisible();
  await expect(main.getByRole("button", { name: "Publish" })).toBeDisabled();

  // Sizes in a colour, with starting stock.
  const add = main.locator("form", { has: page.getByRole("heading", { name: "Add sizes in a colour" }) });
  await add.locator("label", { hasText: /^M$/ }).click();
  await add.locator("label", { hasText: /^L$/ }).click();
  await add.getByRole("textbox", { name: "Colour", exact: true }).fill("Black");
  await add.getByRole("textbox", { name: "Swatch" }).fill("#141414");
  await add.getByRole("textbox", { name: "Stock per size" }).fill("3");
  await add.getByRole("button", { name: "Add sizes" }).click();
  await expect(add.getByRole("status")).toHaveText("Added 2 sizes in Black.");
  await expect(main.getByRole("listitem", { name: "M · Black" })).toBeVisible();
  await expect(main.getByRole("listitem", { name: "M · Black" }).getByRole("textbox", { name: "SKU" })).toHaveValue(`${sku}-BLA-M`);

  // Price with a discount from MRP.
  await main.getByRole("textbox", { name: "MRP (₹)" }).fill("1999");
  await main.getByRole("button", { name: "25% off" }).isVisible();
  await main.getByRole("textbox", { name: "Selling price (₹)" }).fill("1499");
  await expect(main.getByText("Customers see ₹1,499, 25% off MRP.")).toBeVisible();
  await main.getByRole("button", { name: "Save details" }).click();
  await expect(main.getByText("Product saved.")).toBeVisible();

  await main.getByRole("button", { name: "Publish" }).click();
  await expect(main.getByText("Published: the product is on sale.")).toBeVisible();
  await expect(main.getByRole("region", { name: "Status" }).getByText("On sale", { exact: true })).toBeVisible();

  // In the store.
  await main.getByRole("link", { name: "View in store" }).click();
  await expect(page).toHaveURL(new RegExp(`/products/${slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByRole("main").getByText("₹1,499").first()).toBeVisible();
  await expect(page.getByRole("radio", { name: /^M/ })).toBeEnabled();

  // Stock change: M sells out in the store.
  await page.goBack();
  const m = main.getByRole("listitem", { name: "M · Black" });
  await m.getByRole("textbox", { name: "Stock", exact: true }).fill("0");
  await m.getByRole("button", { name: "Save size" }).click();
  await expect(m.getByRole("status")).toHaveText("Saved M · Black.");
  await page.goto(`/products/${slug}`);
  await expect(page.getByRole("radio", { name: /^M/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /^L/ })).toBeEnabled();

  // Every change was recorded with who made it.
  const { data: product } = await admin!.from("products").select("id").eq("slug", slug).single();
  const { data: audit } = await admin!.from("audit_logs").select("action").eq("entity", "product").eq("entity_id", product!.id);
  expect(audit!.map((a) => a.action)).toEqual(expect.arrayContaining(["product.create", "product.update"]));
  const { count: stockAudits } = await admin!.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", "inventory.adjust").like("diff->>on_hand", "%0]");
  expect(stockAudits).toBeGreaterThan(0);

  // Unpublish hides it; then delete it (never ordered).
  await page.goto(`/admin/products/${product!.id}`);
  await main.getByRole("button", { name: "Unpublish" }).click();
  await expect(main.getByText("Unpublished: the product is hidden from the store.")).toBeVisible();
  await page.goto(`/products/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page could not be found.");

  await page.goto(`/admin/products/${product!.id}`);
  await main.getByRole("button", { name: "Delete product…" }).click();
  await main.getByRole("button", { name: "Delete for good" }).click();
  await expect(page).toHaveURL(/\/admin\/products\?deleted=1$/);
  await expect(main.getByRole("status")).toHaveText("Product deleted.");
  const { count } = await admin!.from("products").select("id", { count: "exact", head: true }).eq("slug", slug);
  expect(count).toBe(0);
});

test("the product list filters by search and status", async ({ page }) => {
  await signInAsStaff(page, admin!, "staff", "/admin/products?status=active");
  const main = page.locator("#admin-main");
  await expect(main.getByRole("combobox", { name: "Status" })).toHaveValue("active");
  const rows = main.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  for (const status of await rows.locator("td:nth-child(2)").allTextContents()) expect(status).toBe("On sale");
  await main.getByRole("searchbox", { name: "Search" }).or(main.getByRole("textbox", { name: "Search" })).fill("zz-no-such-product");
  await main.getByRole("button", { name: "Filter" }).click();
  await expect(main.getByText("No products match these filters.")).toBeVisible();
  await main.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/admin\/products$/);
});
