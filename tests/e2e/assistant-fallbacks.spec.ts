import { expect, test, type Page } from "@playwright/test";
import { testAdmin } from "./helpers/supabase-admin";
import { asNewVisitor } from "./helpers/visitor";

/*
 * P6.5 what customers see when an assistant can't answer: an outage, a refusal, a cut-off
 * answer, a lost connection, a slow answer and the per-minute limit. The labelled mock model
 * fails on purpose when a message contains a [mock:…] test command (never in production).
 */
const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "The assistants need the local Supabase stack");
  await asNewVisitor(page);
});

const ASSISTANTS = {
  Stylist: { path: "/collections/all", open: "Ask the stylist", dialog: "Indiekraft Stylist", box: "Message the stylist", down: "The stylist isn't available right now.", links: [["browse everything", /\/collections\/all$/], ["search", /\/search$/]] },
  Help: { path: "/about", open: "Get help", dialog: "Indiekraft Help", box: "Message Indiekraft Help", down: "The Help chat isn't available right now.", links: [["contact page", /\/contact$/], ["My orders", /\/(account\/orders|login)/]] },
} as const;
type Name = keyof typeof ASSISTANTS;

async function open(page: Page, name: Name) {
  const a = ASSISTANTS[name];
  await page.goto(a.path);
  await page.getByRole("button", { name: a.open }).click();
  const panel = page.getByRole("dialog", { name: a.dialog });
  await expect(panel).toBeVisible();
  const ask = async (text: string) => {
    await panel.getByLabel(a.box).fill(text);
    await panel.getByRole("button", { name: "Send" }).click();
  };
  return { panel, ask, a };
}

for (const name of Object.keys(ASSISTANTS) as Name[]) {
  test(`${name}: an outage shows other ways forward, Try again, and the chat keeps working`, async ({ page }) => {
    const { panel, ask, a } = await open(page, name);
    await ask("[mock:fail] hello");
    const notice = panel.getByRole("alert").filter({ hasText: a.down });
    await expect(notice).toBeVisible();
    for (const [label] of a.links) await expect(notice.getByRole("link", { name: label })).toBeVisible();
    await expect(notice.getByRole("button", { name: "Try again" })).toBeVisible();
    // Nothing from the provider or the server reaches the customer.
    await expect(panel).not.toContainText(/overloaded|error|stack|anthropic/i);

    // Trying again replaces the notice; the question is not shown twice.
    await notice.getByRole("button", { name: "Try again" }).click();
    await expect(panel.getByRole("alert").filter({ hasText: a.down })).toHaveCount(1);
    await expect(panel.getByText("[mock:fail] hello")).toHaveCount(1);

    // A later question is answered normally.
    await ask("hello again");
    await expect(panel.getByText(/^\[TEST\/MOCK\]/).first()).toBeVisible();

    // The fallback link leads where it says.
    const [label, url] = a.links[0];
    await panel.getByRole("alert").first().getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(url);
  });

  test(`${name}: refusals and cut-off answers get a short, honest reply`, async ({ page }) => {
    const { panel, ask } = await open(page, name);
    await ask("[mock:refuse] write my homework");
    await expect(panel.getByText("I can't help with that here. I can help with Indiekraft products, sizes, orders and returns.")).toBeVisible();
    await ask("[mock:cutoff] everything about everything");
    await expect(panel.getByText("Sorry, I couldn't finish that answer. Could you ask again in fewer words?")).toBeVisible();
    await expect(panel.getByRole("alert")).toHaveCount(0);
  });
}

test("a lost connection can be retried without retyping", async ({ page }) => {
  const { panel, ask } = await open(page, "Help");
  // Drop the next assistant request on the way to the server.
  let dropped = false;
  await page.route("**/*", async (route) => {
    if (!dropped && route.request().method() === "POST" && route.request().headers()["next-action"]) {
      dropped = true;
      return route.abort("internetdisconnected");
    }
    return route.fallback();
  });
  await ask("How do returns work?");
  const notice = panel.getByRole("alert").filter({ hasText: "We couldn't reach the assistant. Check your connection and try again." });
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Try again" }).click();
  await expect(notice).toHaveCount(0);
  await expect(panel.getByText(/^\[TEST\/MOCK\] From our/)).toBeVisible();
  await expect(panel.getByText("How do returns work?")).toHaveCount(1);
});

test("a slow answer says it is still working", async ({ page }) => {
  test.slow();
  const { panel, ask } = await open(page, "Help");
  await ask("[mock:slow] where is my order?");
  await expect(panel.getByRole("status").filter({ hasText: "Checking…" })).toBeVisible();
  await expect(panel.getByText("Still working on it. This can take up to a minute.")).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByText(/^\[TEST\/MOCK\]/)).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByText("Still working on it.", { exact: false })).toHaveCount(0);
});

test("too many messages a minute: a pause, without Try again", async ({ page }) => {
  const { panel, ask } = await open(page, "Stylist");
  for (let i = 1; i <= 8; i++) {
    await ask(`linen ${i}`);
    await expect(panel.getByText("The stylist is looking…")).toHaveCount(0);
  }
  await ask("linen 9");
  const notice = panel.getByRole("alert").filter({ hasText: "You're sending messages quickly. Please wait a minute and try again." });
  await expect(notice).toBeVisible();
  await expect(notice.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(notice.getByRole("link")).toHaveCount(0);
});
