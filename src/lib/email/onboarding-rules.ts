import type { OnboardingTemplateKey } from "@/lib/email/templates/onboarding";

/**
 * Pure send rules for the onboarding sequence. Every mail is re-checked right
 * before sending, so a user who reached the goal (scanned, upgraded, opted out)
 * never receives an obsolete reminder.
 */

export type OnboardingUserState = {
  emailConfirmed: boolean;
  optedOut: boolean;
  pendingDeletion: boolean;
  hoursSinceSignup: number;
  /** Documents (Belege) stored for this user. */
  scanCount: number;
  /** Resolved lazily — only templates with `requiresProCheck` need it. */
  isPro?: boolean;
};

export type OnboardingSkipReason =
  | "not_confirmed"
  | "opted_out"
  | "pending_deletion"
  | "outside_window"
  | "already_scanned"
  | "no_scan_yet"
  | "not_first_scans"
  | "is_pro";

type OnboardingRule = {
  /** Signup age window in hours (inclusive) in which the mail may go out. */
  minHours: number;
  maxHours: number;
  requiresProCheck: boolean;
  check?: (state: OnboardingUserState) => OnboardingSkipReason | null;
};

const HOURS_PER_DAY = 24;

/**
 * "First scan" tolerance: uploads in quick succession can land before the
 * deferred trigger runs, so up to 3 documents still count as "just started".
 * Beyond that (e.g. accounts from before this sequence) the offer is stale.
 */
export const FIRST_SCAN_MAX_DOCUMENTS = 3;

export const ONBOARDING_RULES: Record<OnboardingTemplateKey, OnboardingRule> = {
  welcome_day_0: {
    minHours: 0,
    maxHours: 2 * HOURS_PER_DAY,
    requiresProCheck: false,
  },
  nudge_no_scan_24h: {
    minHours: HOURS_PER_DAY,
    maxHours: 3 * HOURS_PER_DAY,
    requiresProCheck: false,
    check: (s) => (s.scanCount > 0 ? "already_scanned" : null),
  },
  post_first_scan_offer: {
    minHours: 0,
    maxHours: 30 * HOURS_PER_DAY,
    requiresProCheck: true,
    check: (s) => {
      if (s.scanCount < 1) return "no_scan_yet";
      if (s.scanCount > FIRST_SCAN_MAX_DOCUMENTS) return "not_first_scans";
      return s.isPro ? "is_pro" : null;
    },
  },
  resale_value_day_4: {
    minHours: 4 * HOURS_PER_DAY,
    maxHours: 6 * HOURS_PER_DAY,
    requiresProCheck: true,
    check: (s) => (s.isPro ? "is_pro" : null),
  },
};

export function evaluateOnboardingEligibility(
  key: OnboardingTemplateKey,
  state: OnboardingUserState,
): OnboardingSkipReason | null {
  if (!state.emailConfirmed) return "not_confirmed";
  if (state.optedOut) return "opted_out";
  if (state.pendingDeletion) return "pending_deletion";

  const rule = ONBOARDING_RULES[key];
  if (
    state.hoursSinceSignup < rule.minHours ||
    state.hoursSinceSignup > rule.maxHours
  ) {
    return "outside_window";
  }
  return rule.check?.(state) ?? null;
}
