import { NextResponse, type NextRequest } from "next/server";

import { escapeHtml } from "@/lib/email/transactional-email-layout";
import {
  readUnsubscribeSecret,
  verifyUnsubscribeToken,
} from "@/lib/email/unsubscribe-token";
import { enforceRateLimit } from "@/lib/security/api-guard";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Signed one-click unsubscribe for Zelox Tag lifecycle mails.
 *
 *   GET  → confirmation page with a single button (link scanners / previews
 *          prefetch GET URLs, so GET must never change state).
 *   POST → sets user_email_preferences.marketing_emails_opt_out.
 *          Used by the button and by RFC 8058 `List-Unsubscribe-Post`
 *          (Gmail/Apple Mail native "Abmelden"), which is cross-origin and
 *          session-less by design — the HMAC token is the authorization.
 */

function htmlPage(title: string, body: string, status = 200): NextResponse {
  const html = `<!DOCTYPE html>
<html lang="de">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)} · Zelox Tag</title></head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#fafafa;color:#1f1f1f;">
<main style="max-width:440px;margin:15vh auto;padding:24px;line-height:1.6;">
<h1 style="font-size:20px;margin:0 0 12px;">${escapeHtml(title)}</h1>
${body}
</main>
</body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function invalidLinkPage(): NextResponse {
  return htmlPage(
    "Link ungültig",
    `<p style="margin:0;">Dieser Abmelde-Link ist ungültig oder unvollständig. Antworte einfach auf eine unserer Mails, dann tragen wir dich manuell aus.</p>`,
    400,
  );
}

async function setMarketingOptOut(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { error } = await admin.from("user_email_preferences").upsert(
    {
      user_id: userId,
      marketing_emails_opt_out: true,
      opted_out_at: now,
      updated_at: now,
    },
    { onConflict: "user_id" },
  );
  if (error) {
    // FK violation → account already deleted; nothing left to mail.
    if (error.code === "23503") return true;
    console.error("[unsubscribe] upsert failed", error.message);
    return false;
  }
  return true;
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "apiDefault", "email-unsubscribe");
  if (limited) return limited;

  const secret = readUnsubscribeSecret();
  const token = request.nextUrl.searchParams.get("token");
  if (!secret || !verifyUnsubscribeToken(token, secret)) return invalidLinkPage();

  const action = `?token=${encodeURIComponent(token ?? "")}`;
  return htmlPage(
    "Keine Tipps mehr per Mail?",
    `<p style="margin:0 0 20px;">Mit einem Klick meldest du dich von allen Tipp- und Angebots-Mails von Zelox Tag ab. Wichtige Konto-Mails (z.&nbsp;B. Passwort zurücksetzen) bekommst du weiterhin.</p>
<form method="post" action="${escapeHtml(action)}">
<button type="submit" style="font:inherit;padding:10px 16px;border:1px solid #1f1f1f;border-radius:8px;background:#1f1f1f;color:#fff;cursor:pointer;">Abmelden</button>
</form>`,
  );
}

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "apiDefault", "email-unsubscribe");
  if (limited) return limited;

  const secret = readUnsubscribeSecret();
  if (!secret || !isSupabaseAdminConfigured()) {
    return htmlPage("Gerade nicht möglich", "<p>Bitte versuch es später noch einmal.</p>", 503);
  }

  const userId = verifyUnsubscribeToken(request.nextUrl.searchParams.get("token"), secret);
  if (!userId) return invalidLinkPage();

  if (!(await setMarketingOptOut(userId))) {
    return htmlPage("Gerade nicht möglich", "<p>Bitte versuch es später noch einmal.</p>", 500);
  }

  return htmlPage(
    "Du bist abgemeldet",
    `<p style="margin:0;">Du bekommst keine Tipp- und Angebots-Mails mehr von Zelox Tag. Dein Konto und deine Fahrzeugakte bleiben unverändert.</p>`,
  );
}
