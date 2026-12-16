import { expect } from "@playwright/test";

/** Local Supabase stack's Mailpit (catches every auth email in development). */
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type Summary = { ID: string; Subject: string; To: { Address: string }[] };

export async function mailpitAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${MAILPIT}/api/v1/messages?limit=1`);
    return res.ok;
  } catch {
    return false;
  }
}

/** Waits for an email to `to` whose subject contains `subject`, and returns the first link in it. */
export async function latestLinkFor(to: string, subject: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
        const { messages } = (await res.json()) as { messages: Summary[] };
        const hit = messages.find((m) => m.Subject.includes(subject));
        if (!hit) return undefined;
        const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as { HTML: string };
        const href = /href="([^"]+)"/.exec(msg.HTML)?.[1];
        link = href?.replaceAll("&amp;", "&");
        return link;
      },
      { timeout: 15_000, message: `email "${subject}" to ${to}` },
    )
    .toBeTruthy();
  return link!;
}

export type MailpitMessage = { Subject: string; HTML: string; Text: string; From: { Address: string; Name: string }; ReplyTo: { Address: string }[] };

/** Waits for an email to `to` whose subject contains `subject`, and returns it. */
export async function messageFor(to: string, subject: string, timeout = 20_000): Promise<MailpitMessage> {
  let found: MailpitMessage | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
        const { messages } = (await res.json()) as { messages: Summary[] };
        const hit = messages.find((m) => m.Subject.includes(subject));
        if (!hit) return false;
        found = (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as MailpitMessage;
        return true;
      },
      { timeout, message: `email "${subject}" to ${to}` },
    )
    .toBe(true);
  return found!;
}

/** Every link in an email body, HTML entities decoded. */
export function linksIn(html: string): string[] {
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}
