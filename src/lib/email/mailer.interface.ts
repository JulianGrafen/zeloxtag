/**
 * Provider-agnostic email contract. Business logic (sequences, reminders)
 * depends only on this interface — swap Resend for Postmark/SES/SMTP by adding
 * an adapter in `src/lib/email/providers/` and wiring it in `mailer.ts`.
 */

export type EmailAddress = {
  email: string;
  name?: string;
};

export type EmailPayload = {
  from: EmailAddress;
  to: string;
  subject: string;
  /** Plain-text part — always required for deliverability. */
  text: string;
  html?: string;
  replyTo?: string;
  /** Extra MIME headers, e.g. List-Unsubscribe (RFC 8058). */
  headers?: Record<string, string>;
};

export type EmailSendResult =
  | { ok: true; providerMessageId?: string }
  | { ok: false; message: string };

export interface EmailProvider {
  /** Stable identifier for logs (e.g. "resend", "console"). */
  readonly name: string;
  sendEmail(payload: EmailPayload): Promise<EmailSendResult>;
}

/** RFC 5322 display form: `Julian von Zelox Tag <julian@example.com>`. */
export function formatEmailAddress(address: EmailAddress): string {
  const name = address.name?.replace(/["<>\r\n]/g, "").trim();
  return name ? `${name} <${address.email}>` : address.email;
}
