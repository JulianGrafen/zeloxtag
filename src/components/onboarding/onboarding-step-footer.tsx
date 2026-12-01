"use client";

import { ClaimSlideActions } from "@/components/tags/claim/claim-form-fields";
import {
  getOnboardingStep,
  isOnboardingStepSkippable,
  type OnboardingStepId,
} from "@/config/onboarding-steps.config";

type OnboardingStepFooterProps = {
  stepId: OnboardingStepId;
  error: string | null;
  pending: boolean;
  onBack: () => void;
  /** Called by the secondary button; only rendered for skippable steps. */
  onSkip?: () => void;
  submitLabel?: string;
  submitIcon?: "next" | "check";
  showBack?: boolean;
};

/**
 * Unified action bar for the Zelox Tag onboarding wizard.
 *
 * - Required steps: primary CTA only („Weiter“).
 * - Optional steps (`allowSkip` in onboarding-steps.config): additional subtle
 *   secondary button below that skips without running validation.
 */
export function OnboardingStepFooter({
  stepId,
  error,
  pending,
  onBack,
  onSkip,
  submitLabel = "Weiter",
  submitIcon = "next",
  showBack = true,
}: OnboardingStepFooterProps) {
  const step = getOnboardingStep(stepId);
  const canSkip = Boolean(onSkip) && isOnboardingStepSkippable(stepId);

  return (
    <div className="grid gap-2">
      <ClaimSlideActions
        error={error}
        pending={pending}
        onBack={onBack}
        submitLabel={submitLabel}
        submitIcon={submitIcon}
        showBack={showBack}
      />
      {canSkip ? (
        <button
          type="button"
          className="claim-skip"
          onClick={onSkip}
          disabled={pending}
        >
          {step.skipLabel ?? "Schritt überspringen"}
        </button>
      ) : null}
    </div>
  );
}
