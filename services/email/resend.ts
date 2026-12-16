import "server-only";
import { EmailError, type EmailProvider, type OutgoingEmail, type SentEmail } from "./types";

export const RESEND_API = "https://api.resend.com";

type Fetch = typeof fetch;

/**
 * Resend's send-email endpoint (POST /emails, Bearer API key). Checked against the official
 * `resend` SDK 6.45: body fields from, to, subject, html, text, reply_to, headers; the
 * Idempotency-Key header makes a repeated request return the first email instead of sending
 * again. Errors carry only the HTTP status and Resend's error name.
 */
export class ResendProvider implements EmailProvider {
  readonly name = "resend" as const;
  readonly isMock = false;

  constructor(
    private readonly config: { apiKey: string; from: string },
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async send(email: OutgoingEmail): Promise<SentEmail> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${RESEND_API}/emails`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": email.idempotencyKey,
        },
        body: JSON.stringify({
          from: this.config.from,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
          ...(email.replyTo ? { reply_to: email.replyTo } : {}),
          ...(email.headers ? { headers: email.headers } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new EmailError("unavailable", "Resend could not be reached");
    }
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { id?: unknown } | null;
      if (typeof body?.id !== "string") throw new EmailError("unavailable", "Resend sent no email id");
      return { id: body.id };
    }
    const name = await res
      .json()
      .then((b: { name?: unknown }) => (typeof b?.name === "string" ? b.name : "unknown"))
      .catch(() => "unknown");
    throw new EmailError(resendFailure(res.status, name), `Resend refused the email (${res.status} ${name})`);
  }
}

export function resendFailure(status: number, name: string): EmailError["reason"] {
  if (status === 401 || status === 403) {
    // A sender on a domain that is not verified is a setup problem, not a bad key.
    return name === "invalid_from_address" || name === "validation_error" ? "not_configured" : "auth";
  }
  if (status === 429) return "rate_limited";
  if (status === 409 && name === "concurrent_idempotent_requests") return "rate_limited";
  if (status >= 500) return "unavailable";
  if (name === "invalid_from_address") return "not_configured";
  return "rejected";
}
