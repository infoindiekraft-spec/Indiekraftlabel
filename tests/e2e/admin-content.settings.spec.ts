import path from "node:path";
import { expect, test } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { signInAsStaff, STAFF_PASSWORD } from "./helpers/staff";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { asNewVisitor } from "./helpers/visitor";
import type { Database } from "@/types/database";

/*
 * P5.7: admins edit site content (published at once, with photos), policy pages, store
 * settings and the team; everything shows in the audit log. Content and settings are
 * store-wide, so this runs with the settings tests, alone, and puts everything back.
 */
const admin = testAdmin();
const fixture = (name: string) => path.join(__dirname, "fixtures", name);
type ContentRow = Database["public"]["Tables"]["site_content"]["Row"];
let savedContent: ContentRow[] = [];
let savedSettings: Database["public"]["Tables"]["store_settings"]["Row"] | null = null;
let campaignFiles = new Set<string>();

async function listCampaigns() {
  const { data } = await admin!.storage.from("product-media").list("campaigns", { limit: 1000 });
  return new Set((data ?? []).map((f) => `campaigns/${f.name}`));
}

test.describe.configure({ mode: "serial" });
test.beforeAll(async () => {
  if (!admin) return;
  savedContent = (await admin.from("site_content").select("*")).data ?? [];
  savedSettings = (await admin.from("store_settings").select("*").single()).data;
  campaignFiles = await listCampaigns();
});
test.afterAll(async () => {
  if (!admin) return;
  await admin.from("site_content").delete().neq("key", "");
  if (savedContent.length) await admin.from("site_content").insert(savedContent.map((r) => ({ key: r.key, data: r.data, is_published: r.is_published, updated_by: r.updated_by })));
  if (savedSettings) {
    const values: Partial<typeof savedSettings> = { ...savedSettings };
    delete values.id;
    delete values.updated_at;
    await admin.from("store_settings").update(values).eq("id", true);
  }
  const added = [...(await listCampaigns())].filter((p) => !campaignFiles.has(p));
  if (added.length) await admin.storage.from("product-media").remove(added);
});
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Content management needs the local Supabase stack");
  await asNewVisitor(page);
});

test("an admin edits the announcement, hero and brand story, and the store shows them at once", async ({ page }) => {
  await signInAsStaff(page, admin!, "admin", "/admin/content");
  await page.getByRole("link", { name: "Announcement bar" }).click();
  await page.getByRole("textbox", { name: "Announcement" }).fill("E2E winter edit is live");
  await page.getByRole("textbox", { name: "Link (optional)" }).fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByText("Use a page on this site starting with / or a full https:// link.")).toBeVisible();
  await page.getByRole("textbox", { name: "Link (optional)" }).fill("/collections/all");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("status")).toHaveText("Announcement bar saved. The store shows it now.");

  await page.goto("/admin/content/hero");
  await page.getByRole("textbox", { name: "Headline" }).fill("E2E line one\nE2E line two");
  await page.getByRole("textbox", { name: "Second button text" }).fill("");
  await page.getByRole("textbox", { name: "Second button link" }).fill("");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("status")).toHaveText("Hero saved. The store shows it now.");

  await page.goto("/admin/content/brand_story");
  const photo = page.getByRole("group", { name: "Photo", exact: true });
  await photo.locator("input[type=file]").setInputFiles(fixture("not-a-photo.jpg"));
  await expect(photo.getByRole("alert")).toBeVisible();
  await photo.locator("input[type=file]").setInputFiles(fixture("photo-portrait.jpg"));
  await expect(photo.locator("img")).toHaveAttribute("src", /campaigns/); // upload finished
  await photo.getByRole("textbox", { name: "Photo description" }).fill("E2E brand story photo");
  await page.getByRole("textbox", { name: "Story" }).fill("E2E first paragraph.\n\nE2E second paragraph.");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("status")).toHaveText("Brand story saved. The store shows it now.");

  await page.goto("/");
  await expect(page.getByRole("link", { name: "E2E winter edit is live" })).toHaveAttribute("href", "/collections/all");
  const hero = page.getByRole("region", { name: "Featured campaign" });
  await expect(hero.getByRole("heading", { level: 1 })).toContainText("E2E line one");
  await expect(hero.getByRole("link", { name: "Discover more" })).toHaveCount(0);
  await expect(page.getByText("E2E second paragraph.")).toBeVisible();
  await expect(page.getByRole("img", { name: "E2E brand story photo" })).toHaveAttribute("src", /campaigns/);

  // The change is in the audit log, old and new.
  await page.goto("/admin/audit?kind=content&q=announcement");
  await expect(page.getByRole("list", { name: "Audit entries" })).toContainText("E2E winter edit is live");

  // Back to the placeholder: the announcement returns to its default.
  await page.goto("/admin/content/announcement");
  await page.getByRole("button", { name: "Go back to the placeholder…" }).click();
  await page.getByRole("button", { name: "Use the placeholder" }).click();
  await expect(page.getByText("Showing the placeholder.", { exact: false })).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("E2E winter edit is live")).toHaveCount(0);
});

test("a policy page is edited and, once marked reviewed, loses its draft notice", async ({ page }) => {
  await signInAsStaff(page, admin!, "admin", "/admin/content/page_returns");
  await page.getByRole("textbox", { name: "Heading" }).first().fill("E2E return window");
  await page.getByRole("button", { name: "Add a section" }).click();
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("alert").or(page.getByText("Check the highlighted fields."))).toBeVisible();
  await page.getByRole("button", { name: /^Remove section/ }).last().click();
  await page.getByRole("checkbox", { name: /Reviewed/ }).check();
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByRole("status")).toHaveText("Return policy saved. The store shows it now.");

  await page.goto("/return-policy");
  await expect(page.getByRole("heading", { name: "E2E return window" })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: "Draft" })).toHaveCount(0);
  await page.goto("/privacy-policy");
  await expect(page.getByRole("note").filter({ hasText: "Draft — owner/legal review required" })).toBeVisible();
});

test("an admin changes settings and the team; staff can't open admin-only sections", async ({ page }) => {
  const { email: adminEmail } = await signInAsStaff(page, admin!, "admin", "/admin/settings");
  await page.getByRole("textbox", { name: "Shipping fee (₹)" }).fill("99");
  await page.getByRole("textbox", { name: "Return window (days after delivery)" }).fill("400");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Enter a number of days from 1 to 365", { exact: false })).toBeVisible();
  await page.getByRole("textbox", { name: "Return window (days after delivery)" }).fill("10");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status")).toContainText("Settings saved.");
  const { data: settings } = await admin!.from("store_settings").select("shipping_fee_paise, return_window_days").single();
  expect(settings).toEqual({ shipping_fee_paise: 9900, return_window_days: 10 });

  // Team: unknown email refused; a signed-up person is made staff.
  const team = page.getByRole("region", { name: "Team" });
  await expect(team.getByRole("list", { name: "Team" })).toContainText(`admin (you)`);
  await team.getByRole("textbox", { name: "Email of their account" }).fill(uniqueEmail("e2e-nobody"));
  await team.getByRole("button", { name: "Add to team" }).click();
  await expect(team.getByText("No account uses that email.", { exact: false })).toBeVisible();
  const staffEmail = uniqueEmail("e2e-newstaff");
  await createConfirmedUser(admin!, staffEmail, STAFF_PASSWORD);
  await team.getByRole("textbox", { name: "Email of their account" }).fill(staffEmail);
  await team.getByRole("button", { name: "Add to team" }).click();
  await expect(team.getByRole("status")).toHaveText(`${staffEmail} is now staff. It applies at once.`);

  await page.goto("/admin/audit?kind=settings");
  await expect(page.getByRole("list", { name: "Audit entries" }).getByRole("listitem").first()).toContainText("shipping fee paise: 0 → 9900");
  await expect(page.getByRole("list", { name: "Audit entries" }).getByRole("listitem").first()).toContainText(adminEmail);
  await page.goto(`/admin/audit?kind=user&q=${encodeURIComponent(staffEmail)}`);
  await expect(page.getByRole("list", { name: "Audit entries" })).toContainText("role.grant");

  // The new staff member gets the admin, without the admin-only sections.
  await page.context().clearCookies();
  await signInViaUi(page, staffEmail, STAFF_PASSWORD, "/admin");
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Orders" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Content" })).toHaveCount(0);
  // The role check runs inside the streamed page (see admin-access.spec.ts): staff get the
  // not-found page and none of the section's content.
  for (const [path, title] of [["/admin/content", "Content"], ["/admin/settings", "Settings"], ["/admin/audit", "Audit log"]]) {
    await page.goto(path);
    await expect(page.getByText("This page could not be found.").first(), path).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true }), path).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(0);
});
