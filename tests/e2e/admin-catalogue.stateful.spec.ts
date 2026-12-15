import path from "node:path";
import { expect, test } from "@playwright/test";
import { signInAsStaff } from "./helpers/staff";
import { testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

/*
 * Acceptance flow C (collections and stock): create a collection, give it a banner and
 * products in a chosen order, see it in the store; change stock from Inventory and see the
 * store follow. Coupons: admins create them, staff only read them. Test collections start
 * with e2e-test-collection- so global setup removes leftovers.
 */
const admin = testAdmin();
const fixture = (name: string) => path.join(__dirname, "fixtures", name);

test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Needs the local Supabase stack");
  await asNewVisitor(page);
});

test("staff build a collection, order its products and manage stock", async ({ page }) => {
  const a = await createTestProduct(admin!, { price: 129900, stock: { M: 5 } });
  const b = await createTestProduct(admin!, { price: 139900, stock: { M: 5 } });
  const key = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const name = `E2E Test Collection ${key}`;
  const slug = `e2e-test-collection-${key}`;
  const { data: names } = await admin!.from("products").select("id, name, sku").in("id", [a.id, b.id]);
  const nameOf = (id: string) => names!.find((n) => n.id === id)!.name;
  const skuOf = (id: string) => names!.find((n) => n.id === id)!.sku;
  try {
    await signInAsStaff(page, admin!, "staff", "/admin/collections");
    const main = page.locator("#admin-main");
    await main.getByRole("link", { name: "New collection" }).click();
    await main.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await expect(main.getByRole("textbox", { name: "Web address" })).toHaveValue(slug);
    await main.getByRole("textbox", { name: "Description", exact: true }).fill("Shirts for warm evenings.");
    await main.getByRole("button", { name: "Create collection" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/[0-9a-f-]{36}\?created=1$/);
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(name);

    // Add both products by search; B first, then A.
    const productsSection = main.getByRole("region", { name: "Products" });
    const bannerSection = main.getByRole("region", { name: "Banner" });
    const search = main.getByRole("searchbox", { name: "Add products" });
    const listed = main.getByRole("list", { name: "Products in this collection" });
    for (const id of [b.id, a.id]) {
      await search.fill(skuOf(id));
      await main.getByRole("button", { name: `Add ${nameOf(id)}` }).click();
      await expect(productsSection.getByRole("status")).toHaveText(`Added ${nameOf(id)}.`);
    }
    await expect(listed.getByRole("listitem")).toHaveCount(2);
    await expect(listed.getByRole("listitem").first()).toHaveAccessibleName(nameOf(b.id));

    // Move A to the top.
    await listed.getByRole("button", { name: `Move ${nameOf(a.id)} up` }).click();
    await expect(productsSection.getByRole("status")).toHaveText("Order saved.");
    await expect(listed.getByRole("listitem").first()).toHaveAccessibleName(nameOf(a.id));

    // Banner: a real image is accepted, a renamed text file is not.
    const bannerInput = main.getByLabel("Upload banner");
    await bannerInput.setInputFiles(fixture("not-a-photo.jpg"));
    await expect(bannerSection.getByRole("status")).toHaveText("This isn't a JPG, PNG, WebP or AVIF image.");
    await bannerInput.setInputFiles(fixture("photo-landscape.png"));
    await expect(bannerSection.getByRole("status")).toHaveText("Banner saved.", { timeout: 30_000 });
    await expect(main.getByRole("img", { name: `${name} collection banner` })).toBeVisible();

    // The store shows the collection with A before B.
    const store = await page.context().newPage();
    await store.goto(`/collections/${slug}`);
    await expect(store.getByRole("heading", { level: 1, name })).toBeVisible();
    const cards = store.getByRole("link", { name: new RegExp(`${nameOf(a.id)}|${nameOf(b.id)}`) });
    await expect(cards.first()).toHaveAccessibleName(nameOf(a.id));

    // Inventory: sell A out from the stock page; it moves to the end in the store.
    await page.goto(`/admin/inventory?q=${encodeURIComponent(skuOf(a.id))}`);
    const row = main.getByRole("listitem", { name: `${nameOf(a.id)}, M · Black` });
    await row.getByRole("textbox", { name: "On hand" }).fill("0");
    await row.getByRole("button", { name: `Save stock for ${nameOf(a.id)}, M · Black` }).click();
    await expect(row.getByRole("status")).toHaveText("Saved");
    await expect(row).toContainText("Sold out");
    await page.goto(`/admin/inventory?stock=out&q=${encodeURIComponent(skuOf(a.id))}`);
    await expect(main.getByRole("listitem", { name: `${nameOf(a.id)}, M · Black` })).toBeVisible();
    const { data: inv } = await admin!.from("inventory").select("on_hand").eq("variant_id", a.variants.M).single();
    expect(inv?.on_hand).toBe(0);

    await store.reload();
    await expect(cards.first()).toHaveAccessibleName(nameOf(b.id));
    await store.close();

    // Hide the collection: its page goes.
    await page.goto("/admin/collections");
    await main.getByRole("link", { name }).click();
    await main.getByRole("checkbox", { name: "Visible in the store" }).uncheck();
    await main.getByRole("button", { name: "Save collection" }).click();
    await expect(main.getByText("Collection saved.")).toBeVisible();
    const hidden = await page.context().newPage();
    await hidden.goto(`/collections/${slug}`);
    await expect(hidden.getByRole("heading", { level: 1, name })).toHaveCount(0);
    await hidden.close();

    // Delete it; its banner file goes too.
    const { data: col } = await admin!.from("collections").select("banner_path").eq("slug", slug).single();
    await main.getByRole("button", { name: "Delete collection…" }).click();
    await main.getByRole("button", { name: "Delete collection" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\?deleted=1$/);
    const folder = await admin!.storage.from("product-media").list("campaigns", { search: col!.banner_path!.split("/")[1] });
    expect(folder.data ?? []).toHaveLength(0);
  } finally {
    await a.remove();
    await b.remove();
  }
});

test("admins create coupons; staff can only read them", async ({ page, browser }) => {
  const code = `E2E-${Date.now().toString(36).toUpperCase()}`;
  await signInAsStaff(page, admin!, "admin", "/admin/coupons/new");
  const main = page.locator("#admin-main");
  await main.getByRole("textbox", { name: "Code" }).fill(code.toLowerCase());
  await main.getByRole("textbox", { name: "Percent off" }).fill("15");
  await main.getByRole("textbox", { name: "Most it can take off (₹)" }).fill("300");
  await expect(main.getByText("Customers get 15% off (up to ₹300).")).toBeVisible();
  await main.getByRole("textbox", { name: "Minimum order (₹)" }).fill("abc");
  await main.getByRole("button", { name: "Create coupon" }).click();
  await expect(main.getByText("Enter the minimum order in rupees, like 500 or 499.50.")).toBeVisible();
  await main.getByRole("textbox", { name: "Minimum order (₹)" }).fill("1999");
  await main.getByRole("button", { name: "Create coupon" }).click();
  await expect(main.getByRole("status")).toHaveText(`Coupon ${code} created.`);
  const item = main.getByRole("listitem", { name: code });
  await expect(item).toContainText("15% off (up to ₹300)");
  await expect(item).toContainText("Orders from ₹1,999");
  await expect(item).toContainText("Live");

  // Switch it off.
  await item.getByRole("link", { name: code }).click();
  await main.getByRole("checkbox", { name: "On: customers can use this code" }).uncheck();
  await main.getByRole("button", { name: "Save coupon" }).click();
  await expect(main.getByText("Coupon saved.")).toBeVisible();
  const { data: row } = await admin!.from("coupons").select("id, is_active, value").eq("code", code).single();
  expect(row).toMatchObject({ is_active: false, value: 1500 });

  // Staff see the list without edit links, and cannot open the editor.
  const context = await browser.newContext();
  const staffPage = await context.newPage();
  await asNewVisitor(staffPage);
  await signInAsStaff(staffPage, admin!, "staff", "/admin/coupons");
  const staffMain = staffPage.locator("#admin-main");
  await expect(staffMain.getByRole("listitem", { name: code })).toContainText("Switched off");
  await expect(staffMain.getByRole("link", { name: "New coupon" })).toHaveCount(0);
  await expect(staffMain.getByRole("link", { name: code })).toHaveCount(0);
  await staffPage.goto(`/admin/coupons/${row!.id}`);
  await expect(staffPage.locator("#admin-main").getByRole("heading", { name: code })).toHaveCount(0);
  await context.close();

  // An unused coupon can be deleted.
  await main.getByRole("button", { name: "Delete coupon…" }).click();
  await main.getByRole("button", { name: "Delete coupon" }).click();
  await expect(page).toHaveURL(/\/admin\/coupons\?deleted=1$/);
});
