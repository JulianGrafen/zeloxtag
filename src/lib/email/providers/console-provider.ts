import {
  formatEmailAddress,
  type EmailPayload,
  type EmailProvider,
  type EmailSendResult,
} from "@/lib/email/mailer.interface";

/**
 * Local development fallback: prints the mail to the server console instead of
 * sending it. Never selected in production (see `getEmailProvider`).
 */
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = "console";

  async sendEmail(payload: EmailPayload): Promise<EmailSendResult> {
    console.info(
      [
        "──────── [email:console] ────────",
        `From:    ${formatEmailAddress(payload.from)}`,
        `To:      ${payload.to}`,
        payload.replyTo ? `ReplyTo: ${payload.replyTo}` : null,
        `Subject: ${payload.subject}`,
        "",
        payload.text,
        "─────────────────────────────────",
      ]
        .filter((line) => line !== null)
        .join("\n"),
    );
    return { ok: true, providerMessageId: `console-${Date.now()}` };
  }
}
