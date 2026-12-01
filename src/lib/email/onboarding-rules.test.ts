import { describe, expect, it } from "vitest";

import {
  evaluateOnboardingEligibility,
  type OnboardingUserState,
} from "./onboarding-rules";

function state(overrides: Partial<OnboardingUserState> = {}): OnboardingUserState {
  return {
    emailConfirmed: true,
    optedOut: false,
    pendingDeletion: false,
    hoursSinceSignup: 0,
    scanCount: 0,
    isPro: false,
    ...overrides,
  };
}

describe("evaluateOnboardingEligibility", () => {
  it("blocks every template for opted-out, unconfirmed or deleting users", () => {
    expect(evaluateOnboardingEligibility("welcome_day_0", state({ optedOut: true }))).toBe("opted_out");
    expect(evaluateOnboardingEligibility("welcome_day_0", state({ emailConfirmed: false }))).toBe("not_confirmed");
    expect(evaluateOnboardingEligibility("welcome_day_0", state({ pendingDeletion: true }))).toBe("pending_deletion");
  });

  it("welcome only within 48h of signup", () => {
    expect(evaluateOnboardingEligibility("welcome_day_0", state({ hoursSinceSignup: 1 }))).toBeNull();
    expect(evaluateOnboardingEligibility("welcome_day_0", state({ hoursSinceSignup: 49 }))).toBe("outside_window");
  });

  it("no-scan nudge only after 24h and only without any scan", () => {
    expect(evaluateOnboardingEligibility("nudge_no_scan_24h", state({ hoursSinceSignup: 23 }))).toBe("outside_window");
    expect(evaluateOnboardingEligibility("nudge_no_scan_24h", state({ hoursSinceSignup: 25 }))).toBeNull();
    expect(
      evaluateOnboardingEligibility("nudge_no_scan_24h", state({ hoursSinceSignup: 25, scanCount: 1 })),
    ).toBe("already_scanned");
  });

  it("first-scan offer requires a scan and a non-Pro user", () => {
    expect(evaluateOnboardingEligibility("post_first_scan_offer", state({ scanCount: 0 }))).toBe("no_scan_yet");
    expect(evaluateOnboardingEligibility("post_first_scan_offer", state({ scanCount: 1 }))).toBeNull();
    expect(
      evaluateOnboardingEligibility("post_first_scan_offer", state({ scanCount: 1, isPro: true })),
    ).toBe("is_pro");
    expect(evaluateOnboardingEligibility("post_first_scan_offer", state({ scanCount: 12 }))).toBe(
      "not_first_scans",
    );
  });

  it("day-4 resale mail skips Pro users and respects the window", () => {
    expect(evaluateOnboardingEligibility("resale_value_day_4", state({ hoursSinceSignup: 95 }))).toBe("outside_window");
    expect(evaluateOnboardingEligibility("resale_value_day_4", state({ hoursSinceSignup: 97 }))).toBeNull();
    expect(
      evaluateOnboardingEligibility("resale_value_day_4", state({ hoursSinceSignup: 97, isPro: true })),
    ).toBe("is_pro");
  });
});
