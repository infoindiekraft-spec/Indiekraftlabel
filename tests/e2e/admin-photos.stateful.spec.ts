import path from "node:path";
import { expect, test } from "@playwright/test";
import { signInAsStaff } from "./helpers/staff";
import { testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

/*
 * Acceptance flow C (photos part): upload several photos at once (bad files refused with a
 * reason), reorder, choose the main photo, describe, replace and delete, and see the store
 * use them. Files are checked by their contents, not their names.
 */
const admin = testAdmin();
const fixture = (name: string) => path.join(__dirname, "fixtures", name);

test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Needs the local Supabase stack");
  await asNewVisitor(page);
});

async function storedFiles(productId: string) {
  const { data } = await admin!.storage.from("product-media").list(`products/${productId}`);
  return (data ?? []).map((f) => f.name);
}

async function photoRows(productId: string) {
  const { data } = await admin!.from("product_images").select("storage_path, alt, is_primary, width, height").eq("product_id", productId).order("sort_order");
  return data ?? [];
}

test("staff upload, arrange, describe, replace and delete product photos", async ({ page, isMobile }) => {
  const product = await createTestProduct(admin!, { price: 149900, stock: { M: 2 } });
  try {
    await signInAsStaff(page, admin!, "staff", `/admin/products/${product.id}`);
    const main = page.locator("#admin-main");
    const photos = main.getByRole("list", { name: "Photos, main photo first" });
    await expect(main.getByText("No photos yet.")).toBeVisible();

    // Four files at once: two real photos, one too small, one text file named .jpg.
    await main.getByLabel("Choose photos").setInputFiles([
      fixture("photo-portrait.jpg"),
      fixture("photo-landscape.png"),
      fixture("photo-too-small.png"),
      fixture("not-a-photo.jpg"),
    ]);
    await expect(main.getByRole("status").first()).toHaveText("2 photos added, 2 not added (see below).", { timeout: 30_000 });
    const uploads = main.getByRole("list", { name: "Uploads" });
    await expect(uploads.getByRole("listitem").filter({ hasText: "photo-too-small.png" })).toContainText("smaller than 400 px");
    await expect(uploads.getByRole("listitem").filter({ hasText: "not-a-photo.jpg" })).toContainText("isn't a JPG, PNG, WebP or AVIF image");
    await expect(photos.getByRole("listitem")).toHaveCount(2);
    await expect(photos.getByRole("listitem", { name: "Photo 1 of 2" })).toContainText("Main");
    expect(await storedFiles(product.id)).toHaveLength(2);
    const rows = await photoRows(product.id);
    expect(rows.map((r) => [r.width, r.height, r.is_primary])).toEqual([[800, 1000, true], [1200, 800, false]]);

    // The landscape photo is flagged as cropped; make it the main photo.
    const second = photos.getByRole("listitem", { name: "Photo 2 of 2" });
    await expect(second).toContainText("1200 × 800 px");
    await second.getByRole("button", { name: "Make photo 2 of 2 the main photo" }).click();
    await expect(main.getByRole("status").first()).toHaveText("Photo order saved.");
    await expect(photos.getByRole("listitem", { name: "Photo 1 of 2" })).toContainText("1200 × 800 px");
    const mainPhoto = async () => (await photoRows(product.id)).find((r) => r.is_primary)?.storage_path;
    await expect.poll(mainPhoto).toMatch(/\.png$/);

    // Dragging puts the portrait back first (pointer devices).
    if (!isMobile) {
      await photos.getByRole("listitem", { name: "Photo 2 of 2" }).locator("[draggable=true]").dragTo(photos.getByRole("listitem", { name: "Photo 1 of 2" }));
      await expect(photos.getByRole("listitem", { name: "Photo 1 of 2" })).not.toContainText("1200 × 800 px");
      await expect.poll(mainPhoto).toMatch(/\.jpg$/);
      // Back to the landscape as main for the rest of the test.
      await photos.getByRole("button", { name: "Move photo 2 of 2 earlier" }).click();
      await expect(photos.getByRole("listitem", { name: "Photo 1 of 2" })).toContainText("1200 × 800 px");
      await expect.poll(mainPhoto).toMatch(/\.png$/);
    }

    // Describe the main photo.
    const first = photos.getByRole("listitem", { name: "Photo 1 of 2" });
    await first.getByRole("textbox", { name: "Description" }).fill("Model wearing the shirt, front view");
    await first.getByRole("textbox", { name: "Colour shown" }).fill("Black");
    await first.getByRole("button", { name: "Save details" }).click();
    await expect(main.getByRole("status").first()).toHaveText("Photo details saved.");

    // The store shows the main photo first, with its description.
    const store = await page.context().newPage();
    await store.goto(`/products/${product.slug}`);
    await expect(store.getByRole("img", { name: "Model wearing the shirt, front view" }).first()).toBeVisible();
    await store.close();

    // Replace the second photo; the old file is removed.
    await photos.getByLabel("Replace photo 2 of 2").setInputFiles(fixture("photo-portrait-2.webp"));
    await expect(main.getByRole("status").first()).toHaveText("Photo replaced.", { timeout: 30_000 });
    const files = await storedFiles(product.id);
    expect(files).toHaveLength(2);
    expect(files.some((f) => f.endsWith(".webp"))).toBe(true);
    expect(files.some((f) => f.endsWith(".jpg"))).toBe(false);

    // A tampered upload (bytes swapped after the browser's check) is refused by the server and removed.
    await page.route("**/storage/v1/object/product-media/**", (route) =>
      route.request().method() === "POST"
        ? route.continue({ headers: { ...route.request().headers(), "content-type": "image/jpeg" }, postData: "not really a photo" })
        : route.continue(),
    );
    await main.getByLabel("Choose photos").setInputFiles(fixture("photo-portrait.jpg"));
    await expect(main.getByRole("list", { name: "Uploads" })).toContainText("Not added: This isn't a JPG, PNG, WebP or AVIF image.", { timeout: 30_000 });
    await page.unroute("**/storage/v1/object/product-media/**");
    await expect(photos.getByRole("listitem")).toHaveCount(2);
    expect(await storedFiles(product.id)).toHaveLength(2);

    // Delete it, after confirming.
    await photos.getByRole("button", { name: "Delete photo 2 of 2" }).click();
    await photos.getByRole("button", { name: "Yes, delete" }).click();
    await expect(main.getByRole("status").first()).toHaveText("Photo deleted.");
    await expect(photos.getByRole("listitem")).toHaveCount(1);
    expect(await storedFiles(product.id)).toHaveLength(1);

    // The preview switches between desktop and phone layouts.
    const preview = main.getByRole("region", { name: "Preview on the product page" });
    await preview.getByRole("button", { name: "mobile" }).click();
    await expect(preview.getByRole("button", { name: "mobile" })).toHaveAttribute("aria-pressed", "true");
  } finally {
    const files = await storedFiles(product.id);
    if (files.length) await admin!.storage.from("product-media").remove(files.map((f) => `products/${product.id}/${f}`));
    await product.remove();
  }
});
