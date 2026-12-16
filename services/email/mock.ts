import "server-only";
import { randomUUID } from "node:crypto";
import type { EmailProvider, OutgoingEmail, SentEmail } from "./types";

export const MOCK_SUBJECT_PREFIX = "[TEST/MOCK] ";
const MOCK_FROM = { Email: "test-mailer@indiekraft.invalid", Name: "Indiekraft (TEST/MOCK)" };

type Fetch = typeof fetch;

/**
 * Development stand-in. Emails go to the local Supabase stack's test inbox (Mailpit, through its
 * send API), never to a real mailbox; subjects start with [TEST/MOCK]. When the test inbox is not
 * running, the email is only noted in the server log (address and subject, no body).
 */
export class MockEmailProvider implements EmailProvider {
  readonly name = "mock" as const;
  readonly isMock = true;

  constructor(
    private readonly mailpitUrl = "http://127.0.0.1:54324",
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async send(email: OutgoingEmail): Promise<SentEmail> {
    const subject = MOCK_SUBJECT_PREFIX + email.subject;
    try {
      const res = await this.fetchImpl(`${this.mailpitUrl}/api/v1/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: MOCK_FROM,
          To: [{ Email: email.to }],
          ...(email.replyTo ? { ReplyTo: [{ Email: email.replyTo }] } : {}),
          Subject: subject,
          HTML: email.html,
          Text: email.text,
          Headers: { ...email.headers, "X-Indiekraft-Test": "mock" },
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { ID?: unknown } | null;
        return { id: `mock-${typeof body?.ID === "string" ? body.ID : randomUUID()}` };
      }
    } catch {
      // Test inbox not running: fall through to the log.
    }
    console.info(`[email:mock] not delivered anywhere (test inbox unavailable): "${subject}" to ${email.to}`);
    return { id: `mock-log-${randomUUID()}` };
  }
}
