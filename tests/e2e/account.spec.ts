import { expect, test } from "@playwright/test";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { uniqueEmail } from "./helpers/mailpit";

const admin = testAdmin();
const PASSWORD = "account test 123";

test.beforeEach(() => {
  test.skip(!admin, "Local Supabase stack is not configured");
});

async function newCustomer() {
  const email = uniqueEmail("account");
  const id = await createConfirmedUser(admin!, email, PASSWORD);
  return { email, id };
}

test("account pages need sign-in and return to the requested page", async ({ page }) => {
  const { email } = await newCustomer();
  await page.goto("/account/addresses");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Faddresses$/);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  await expect(page.getByRole("heading", { name: "Addresses" })).toBeVisible();

  // Signed-in visitors skip the sign-in page.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/account$/);
});

test("header account icon leads to sign in, then the dashboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Account" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
});

test("profile: save name and mobile, reject an invalid number", async ({ page }) => {
  const { email } = await newCustomer();
  await signInViaUi(page, email, PASSWORD, "/account/profile");
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("textbox", { name: "Mobile number" }).fill("12345");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Enter a 10-digit Indian mobile number.")).toBeVisible();

  await page.getByRole("textbox", { name: "Full name" }).fill("Arjun Test");
  await page.getByRole("textbox", { name: "Mobile number" }).fill("98765 43210");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Profile saved.");

  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Hello, Arjun" })).toBeVisible();
  await page.goto("/account/profile");
  await expect(page.getByRole("textbox", { name: "Mobile number" })).toHaveValue("9876543210");
});

test("addresses: add, default handling, edit and remove", async ({ page }) => {
  const { email } = await newCustomer();
  await signInViaUi(page, email, PASSWORD, "/account/addresses");
  await expect(page.getByText("No saved addresses yet.")).toBeVisible();

  const fill = async (name: string, pincode: string) => {
    await page.getByRole("link", { name: "Add address" }).click();
    await page.getByRole("textbox", { name: "Full name" }).fill(name);
    await page.getByRole("textbox", { name: "Mobile number" }).fill("9876543210");
    await page.getByRole("textbox", { name: "House number, building, street" }).fill(`${name} House, MG Road`);
    await page.getByRole("textbox", { name: "PIN code" }).fill(pincode);
    await page.getByRole("textbox", { name: "City" }).fill("Pune");
    await page.getByRole("combobox", { name: "State" }).selectOption("Maharashtra");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page).toHaveURL(/\/account\/addresses\?saved=1$/);
  };

  // Validation.
  await page.getByRole("link", { name: "Add address" }).click();
  await page.getByRole("textbox", { name: "PIN code" }).fill("012");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Enter a 6-digit PIN code.")).toBeVisible();
  await expect(page.getByText("Choose a state.")).toBeVisible();
  await page.goto("/account/addresses");

  await fill("Asha", "411001");
  const cards = page.getByRole("list", { name: "Saved addresses" }).getByRole("listitem");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Default"); // first address becomes the default

  await fill("Ravi", "411002");
  await expect(cards).toHaveCount(2);
  const ravi = cards.filter({ hasText: "Ravi" });
  await ravi.getByRole("button", { name: "Set as default" }).click();
  await expect(cards.first()).toContainText("Ravi");
  await expect(cards.filter({ has: page.getByText("Default", { exact: true }) })).toHaveCount(1);

  await page.getByRole("link", { name: /Edit address for Asha/ }).click();
  await page.getByRole("textbox", { name: "City" }).fill("Mumbai");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(cards.filter({ hasText: "Asha" })).toContainText("Mumbai");

  // Removing the default promotes the remaining address.
  await page.getByRole("button", { name: /Remove address for Ravi/ }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Default");
});

test("orders: empty state, list, detail, and other customers' orders are hidden", async ({ page }) => {
  const alice = await newCustomer();
  const bob = await newCustomer();
  await signInViaUi(page, alice.email, PASSWORD, "/account/orders");
  await expect(page.getByText("You have not placed any orders yet.")).toBeVisible();

  const insertOrder = async (userId: string, email: string) => {
    const { data, error } = await admin!
      .from("orders")
      .insert({
        user_id: userId,
        email,
        phone: "+919876543210",
        shipping_address: { name: "Test", line1: "1 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001" },
        subtotal_paise: 249900,
        shipping_paise: 0,
        tax_paise: 11900,
        total_paise: 249900,
        tax_inclusive: true,
        gst_rate_bp: 500,
      })
      .select("id, order_number")
      .single();
    if (error) throw error;
    const { error: itemError } = await admin!.from("order_items").insert({
      order_id: data.id,
      product_name: "Test Shirt",
      sku: "TEST-SHIRT-M",
      size: "M",
      colour: "Black",
      unit_price_paise: 249900,
      quantity: 1,
      line_total_paise: 249900,
    });
    if (itemError) throw itemError;
    return data.order_number;
  };

  const aliceOrder = await insertOrder(alice.id, alice.email);
  const bobOrder = await insertOrder(bob.id, bob.email);

  await page.reload();
  const row = page.getByRole("link", { name: new RegExp(aliceOrder) });
  await expect(row).toContainText("Awaiting payment");
  await expect(row).toContainText("₹2,499");
  await expect(page.getByText(bobOrder)).toHaveCount(0);

  await row.click();
  await expect(page.getByRole("heading", { name: `Order ${aliceOrder}` })).toBeVisible();
  await expect(page.getByText("Test Shirt")).toBeVisible();
  await expect(page.getByText("GST (5%), included")).toBeVisible();
  await expect(page.getByText("Not shipped yet.")).toBeVisible();

  await page.goto(`/account/orders/${bobOrder}`);
  await expect(page.getByRole("heading", { name: `Order ${bobOrder}` })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
});

test("wishlist and returns pages show honest empty states", async ({ page }) => {
  const { email } = await newCustomer();
  await signInViaUi(page, email, PASSWORD, "/account/wishlist");
  await expect(page.getByText("Your wishlist is empty.")).toBeVisible();
  await page.goto("/account/returns");
  await expect(page.getByText("You have no return requests.")).toBeVisible();
});

test("change password and sign out", async ({ page }) => {
  const { email } = await newCustomer();
  await signInViaUi(page, email, PASSWORD, "/account/profile");
  await page.getByLabel("New password", { exact: true }).filter({ visible: true }).fill("brand new pass 9");
  await page.getByLabel("Confirm new password").filter({ visible: true }).fill("brand new pass 9");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Password updated.");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);

  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill("brand new pass 9");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test("account pages do not scroll sideways", async ({ page }) => {
  const { email } = await newCustomer();
  await signInViaUi(page, email, PASSWORD);
  for (const route of ["/account", "/account/orders", "/account/addresses", "/account/addresses/new", "/account/profile", "/account/wishlist", "/account/returns"]) {
    await page.goto(route);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(0);
  }
});
