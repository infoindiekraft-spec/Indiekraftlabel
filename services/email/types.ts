/** One email, ready to send. Bodies are built by features/email/templates. */
export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
  /** Same key, same email: the provider sends it once even if we ask twice. */
  idempotencyKey: string;
};

export type SentEmail = { id: string };

/**
 * Why a send failed, without the provider's message (which may echo the address or body).
 * - not_configured: no provider, or the sender address is not allowed
 * - auth: the API key was refused
 * - rejected: the provider refused this email (bad address, validation); retrying will not help
 * - rate_limited / unavailable: try again later
 */
export type EmailFailure = "not_configured" | "auth" | "rejected" | "rate_limited" | "unavailable";

export class EmailError extends Error {
  constructor(
    readonly reason: EmailFailure,
    message: string,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

export interface EmailProvider {
  readonly name: "resend" | "mock";
  /** True for the local test inbox: subjects carry [TEST/MOCK] and nothing reaches a real inbox. */
  readonly isMock: boolean;
  send(email: OutgoingEmail): Promise<SentEmail>;
}
