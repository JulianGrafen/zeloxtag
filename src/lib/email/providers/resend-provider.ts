import "server-only";

import { Resend } from "resend";

import {
  formatEmailAddress,
  type EmailPayload,
  type EmailProvider,
  type EmailSendResult,
} from "@/lib/email/mailer.interface";

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";
  private readonly client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  async sendEmail(payload: EmailPayload): Promise<EmailSendResult> {
    try {
      const { data, error } = await this.client.emails.send({
        from: formatEmailAddress(payload.from),
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        replyTo: payload.replyTo,
        headers: payload.headers,
      });
      if (error) return { ok: false, message: error.message };
      return { ok: true, providerMessageId: data?.id };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "Resend send failed",
      };
    }
  }
}
