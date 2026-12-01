import "server-only";

import { after } from "next/server";

import { userHasActiveMembership } from "@/lib/billing/membership-store";
import {
  getEmailProvider,
  resolvePersonalReplyTo,
  resolvePersonalSender,
} from "@/lib/email/mailer";
import {
  ONBOARDING_RULES,
  evaluateOnboardingEligibility,
  type OnboardingSkipReason,
  type OnboardingUserState,
} from "@/lib/email/onboarding-rules";
import {
  findPrimaryVehicleScope,
  firstNameFromMetadata,
  type PrimaryVehicleScope,
} from "@/lib/email/recipient-context";
import {
  renderOnboardingEmail,
  type OnboardingTemplateKey,
} from "@/lib/email/templates/onboarding";
import { buildUnsubscribeUrl, readUnsubscribeSecret } from "@/lib/email/unsubscribe-token";
import { resolvePublicSiteOrigin } from "@/lib/site-origin";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

const LOG = "[onboarding-email]";
const MS_PER_HOUR = 3_600_000;
const UNIQUE_VIOLATION = "23505";

export type OnboardingSendOutcome =
  | { sent: true }
  | {
      sent: false;
      reason:
        | OnboardingSkipReason
        | "not_configured"
        | "user_not_found"
        | "already_sent"
        | "send_failed";
    };

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

type RecipientProfile = {
  email: string;
  firstName: string | null;
  state: OnboardingUserState;
};

async function countUserDocuments(userId: string): Promise<number> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (error) throw new Error(`document count failed: ${error.message}`);
  return count ?? 0;
}

async function isMarketingOptedOut(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("user_email_preferences")
    .select("marketing_emails_opt_out")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`preference lookup failed: ${error.message}`);
  return data?.marketing_emails_opt_out === true;
}

async function hasPendingDeletion(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("account_deletion_requests")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "grace")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`deletion lookup failed: ${error.message}`);
  return Boolean(data);
}

async function loadRecipientProfile(userId: string): Promise<RecipientProfile | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const user = data?.user;
  if (error || !user?.email) return null;

  const [optedOut, pendingDeletion, scanCount] = await Promise.all([
    isMarketingOptedOut(userId),
    hasPendingDeletion(userId),
    countUserDocuments(userId),
  ]);

  const signedUpMs = Date.parse(user.created_at);
  const state: OnboardingUserState = {
    emailConfirmed: Boolean(user.email_confirmed_at),
    optedOut,
    pendingDeletion,
    hoursSinceSignup: Number.isFinite(signedUpMs)
      ? (Date.now() - signedUpMs) / MS_PER_HOUR
      : Number.POSITIVE_INFINITY,
    scanCount,
  };

  return {
    email: user.email.trim().toLowerCase(),
    firstName: firstNameFromMetadata(user.user_metadata),
    state,
  };
}

// ---------------------------------------------------------------------------
// Idempotency (email_events)
// ---------------------------------------------------------------------------

/** Claims the (user, template) slot. False when it was already sent/claimed. */
async function reserveEmailEvent(
  userId: string,
  key: OnboardingTemplateKey,
): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("email_events")
    .insert({ user_id: userId, template_key: key });
  if (!error) return true;
  if (error.code !== UNIQUE_VIOLATION) {
    console.error(LOG, "reserve failed", key, error.message);
  }
  return false;
}

async function releaseEmailEvent(userId: string, key: OnboardingTemplateKey) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("email_events")
    .delete()
    .eq("user_id", userId)
    .eq("template_key", key);
  if (error) console.error(LOG, "release failed", key, error.message);
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

function withTracking(path: string, key: OnboardingTemplateKey): string {
  const url = new URL(path, resolvePublicSiteOrigin());
  url.searchParams.set("utm_source", "email");
  url.searchParams.set("utm_medium", "lifecycle");
  url.searchParams.set("utm_campaign", "onboarding");
  url.searchParams.set("utm_content", key);
  return url.toString();
}

/** Deep link into the invoice scanner of the user's primary vehicle. */
function scannerPath(scope: PrimaryVehicleScope | null): string {
  if (scope?.tagUuid) return `/v/${encodeURIComponent(scope.tagUuid)}?scan=1&type=invoice`;
  if (scope) return `/garage/${encodeURIComponent(scope.vehicleId)}?scan=1&type=invoice`;
  // No vehicle yet → post-login resolver walks them through vehicle setup.
  return "/auth/continue";
}

function upgradePath(scope: PrimaryVehicleScope | null): string {
  return scope?.tagUuid ? `/v/${encodeURIComponent(scope.tagUuid)}/abo` : "/settings";
}

const CTA_PATH: Record<
  OnboardingTemplateKey,
  (scope: PrimaryVehicleScope | null) => string
> = {
  welcome_day_0: scannerPath,
  nudge_no_scan_24h: scannerPath,
  post_first_scan_offer: upgradePath,
  resale_value_day_4: scannerPath,
};

// ---------------------------------------------------------------------------
// Send
// ---------------------------------------------------------------------------

/**
 * Sends one sequence mail if (and only if) the user is still eligible.
 * Safe to call repeatedly — `email_events` guarantees at-most-once delivery.
 */
export async function sendOnboardingEmail(
  userId: string,
  key: OnboardingTemplateKey,
): Promise<OnboardingSendOutcome> {
  const provider = getEmailProvider();
  const unsubscribeSecret = readUnsubscribeSecret();
  if (!provider || !unsubscribeSecret || !isSupabaseAdminConfigured()) {
    return { sent: false, reason: "not_configured" };
  }

  const profile = await loadRecipientProfile(userId);
  if (!profile) return { sent: false, reason: "user_not_found" };

  if (ONBOARDING_RULES[key].requiresProCheck) {
    profile.state.isPro = await userHasActiveMembership(userId);
  }
  const skip = evaluateOnboardingEligibility(key, profile.state);
  if (skip) return { sent: false, reason: skip };

  if (!(await reserveEmailEvent(userId, key))) {
    return { sent: false, reason: "already_sent" };
  }

  try {
    const scope = await findPrimaryVehicleScope(userId);
    const origin = resolvePublicSiteOrigin();
    const unsubscribeUrl = buildUnsubscribeUrl(origin, userId, unsubscribeSecret);
    const mail = renderOnboardingEmail(key, {
      firstName: profile.firstName,
      ctaUrl: withTracking(CTA_PATH[key](scope), key),
      unsubscribeUrl,
    });

    const result = await provider.sendEmail({
      from: resolvePersonalSender(),
      replyTo: resolvePersonalReplyTo(),
      to: profile.email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: {
        // RFC 8058 one-click unsubscribe (Gmail/Yahoo bulk-sender requirement).
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });

    if (!result.ok) {
      console.error(LOG, "send failed", key, provider.name, result.message);
      await releaseEmailEvent(userId, key);
      return { sent: false, reason: "send_failed" };
    }
    return { sent: true };
  } catch (error) {
    console.error(LOG, "send crashed", key, error);
    await releaseEmailEvent(userId, key);
    return { sent: false, reason: "send_failed" };
  }
}

// ---------------------------------------------------------------------------
// Event triggers (non-blocking)
// ---------------------------------------------------------------------------

/**
 * Fire-and-forget: runs after the response is sent (Next.js `after`). Errors
 * are logged and swallowed so a mail problem never breaks the user flow.
 */
function scheduleOnboardingEmail(userId: string, key: OnboardingTemplateKey): void {
  const task = async () => {
    try {
      await sendOnboardingEmail(userId, key);
    } catch (error) {
      console.error(LOG, "event trigger crashed", key, error);
    }
  };

  try {
    after(task);
  } catch {
    // Outside a request scope (scripts/tests) — run detached instead.
    void task();
  }
}

/** Call after a confirmed signup (email confirmation / OAuth / instant session). */
export function triggerWelcomeEmail(userId: string | null | undefined): void {
  if (userId) scheduleOnboardingEmail(userId, "welcome_day_0");
}

/** Call after a successful AI scan was stored as a document. */
export function triggerFirstScanOfferEmail(userId: string | null | undefined): void {
  if (userId) scheduleOnboardingEmail(userId, "post_first_scan_offer");
}

// ---------------------------------------------------------------------------
// Cron
// ---------------------------------------------------------------------------

/**
 * Time-based templates the hourly cron checks. Welcome is included as a
 * safety net for signups whose event trigger was missed (min 15 min so the
 * event path wins in the normal case).
 */
const CRON_TEMPLATES: { key: OnboardingTemplateKey; minAge: string; maxAge: string }[] = [
  { key: "welcome_day_0", minAge: "15 minutes", maxAge: `${ONBOARDING_RULES.welcome_day_0.maxHours} hours` },
  {
    key: "nudge_no_scan_24h",
    minAge: `${ONBOARDING_RULES.nudge_no_scan_24h.minHours} hours`,
    maxAge: `${ONBOARDING_RULES.nudge_no_scan_24h.maxHours} hours`,
  },
  {
    key: "resale_value_day_4",
    minAge: `${ONBOARDING_RULES.resale_value_day_4.minHours} hours`,
    maxAge: `${ONBOARDING_RULES.resale_value_day_4.maxHours} hours`,
  },
];

export type OnboardingCronSummary = Record<
  OnboardingTemplateKey,
  { sent: number; skipped: number; failed: number }
>;

export async function processDueOnboardingEmails(
  limitPerTemplate = 100,
): Promise<OnboardingCronSummary> {
  const summary: OnboardingCronSummary = {
    welcome_day_0: { sent: 0, skipped: 0, failed: 0 },
    nudge_no_scan_24h: { sent: 0, skipped: 0, failed: 0 },
    post_first_scan_offer: { sent: 0, skipped: 0, failed: 0 },
    resale_value_day_4: { sent: 0, skipped: 0, failed: 0 },
  };
  if (!getEmailProvider() || !readUnsubscribeSecret() || !isSupabaseAdminConfigured()) {
    console.warn(LOG, "cron skipped: email provider, EMAIL_UNSUBSCRIBE_SECRET or Supabase admin missing");
    return summary;
  }

  const admin = createAdminClient();
  for (const { key, minAge, maxAge } of CRON_TEMPLATES) {
    const { data, error } = await admin.rpc("onboarding_email_candidates", {
      p_template_key: key,
      p_min_age: minAge,
      p_max_age: maxAge,
      p_limit: limitPerTemplate,
    });
    if (error) {
      console.error(LOG, "candidate query failed", key, error.message);
      continue;
    }

    for (const row of (data ?? []) as { user_id: string; document_count: number }[]) {
      // Cheap pre-filter from the candidate query; sendOnboardingEmail re-checks.
      if (key === "nudge_no_scan_24h" && row.document_count > 0) {
        summary[key].skipped += 1;
        continue;
      }
      try {
        const outcome = await sendOnboardingEmail(row.user_id, key);
        if (outcome.sent) summary[key].sent += 1;
        else if (outcome.reason === "send_failed") summary[key].failed += 1;
        else summary[key].skipped += 1;
      } catch (error) {
        console.error(LOG, "cron send crashed", key, error);
        summary[key].failed += 1;
      }
    }
  }
  return summary;
}
