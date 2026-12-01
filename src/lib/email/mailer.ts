import "server-only";

import type { EmailAddress, EmailProvider } from "@/lib/email/mailer.interface";
import { ConsoleEmailProvider } from "@/lib/email/providers/console-provider";
import { ResendEmailProvider } from "@/lib/email/providers/resend-provider";

function envValue(name: string): string {
  const raw = process.env[name]?.trim() ?? "";
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

let cachedProvider: EmailProvider | null | undefined;

/**
 * Resolves the active email provider:
 *   1. Resend when RESEND_API_KEY is set
 *   2. Console logger outside production (local dev without credentials)
 *   3. null in production without credentials → callers skip sending
 */
export function getEmailProvider(): EmailProvider | null {
  if (cachedProvider !== undefined) return cachedProvider;

  const resendKey = envValue("RESEND_API_KEY");
  if (resendKey) {
    cachedProvider = new ResendEmailProvider(resendKey);
  } else if (process.env.NODE_ENV !== "production") {
    cachedProvider = new ConsoleEmailProvider();
  } else {
    cachedProvider = null;
  }
  return cachedProvider;
}

const EMAIL_IN_ANGLES = /<([^<>\s]+@[^<>\s]+)>/;
const BARE_EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function extractEmail(raw: string): string | null {
  if (!raw) return null;
  const angled = raw.match(EMAIL_IN_ANGLES)?.[1];
  if (angled) return angled;
  return BARE_EMAIL.test(raw) ? raw : null;
}

export const PERSONAL_SENDER_NAME = "Julian von Zelox Tag";

/**
 * Personal sender for lifecycle mails ("Julian von Zelox Tag").
 * ONBOARDING_FROM_EMAIL → RESEND_FROM_EMAIL → Resend sandbox address.
 */
export function resolvePersonalSender(): EmailAddress {
  const email =
    extractEmail(envValue("ONBOARDING_FROM_EMAIL")) ??
    extractEmail(envValue("RESEND_FROM_EMAIL")) ??
    "onboarding@resend.dev";
  return { email, name: PERSONAL_SENDER_NAME };
}

/**
 * Reply-To for lifecycle mails. The no-scan nudge explicitly asks users to
 * reply, so this must point to a monitored inbox (ONBOARDING_REPLY_TO_EMAIL).
 */
export function resolvePersonalReplyTo(): string | undefined {
  return extractEmail(envValue("ONBOARDING_REPLY_TO_EMAIL")) ?? undefined;
}
