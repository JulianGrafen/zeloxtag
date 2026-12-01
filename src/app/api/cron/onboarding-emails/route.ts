import { NextResponse, type NextRequest } from "next/server";

import { processDueOnboardingEmails } from "@/lib/email/onboarding-sequence";
import { isAuthorizedCronRequest } from "@/lib/security/cron-auth";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * GET /api/cron/onboarding-emails  (hourly, Authorization: Bearer CRON_SECRET)
 * Sends due time-based onboarding mails (24h no-scan nudge, day-4 resale value)
 * and catches up welcome mails whose event trigger was missed.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const summary = await processDueOnboardingEmails(100);
  return NextResponse.json({ ok: true, summary });
}
