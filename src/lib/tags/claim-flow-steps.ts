import {
  ONBOARDING_VEHICLE_STEP_IDS,
  type OnboardingStepId,
} from "@/config/onboarding-steps.config";

/**
 * Onboarding wizard steps. Kept short on purpose — every extra screen loses
 * owners. Oil interval uses defaults (editable later in Fahrzeugdaten).
 *
 * Step order, required/skip flags and field labels live in
 * `src/config/onboarding-steps.config.ts` (single source of truth).
 */
export type ClaimWizardStep = "intro" | OnboardingStepId;

export type ClaimWizardFlowOptions = {
  needsAccount: boolean;
  includeProfileName: boolean;
};

const VEHICLE_STEPS: readonly ClaimWizardStep[] = ONBOARDING_VEHICLE_STEP_IDS;

export function claimWizardOrderedSteps(
  options: ClaimWizardFlowOptions,
): ClaimWizardStep[] {
  const steps: ClaimWizardStep[] = [...VEHICLE_STEPS];
  if (options.includeProfileName) {
    steps.push("profileName");
  }
  return options.needsAccount ? [...steps, "account"] : steps;
}

export function claimWizardTotalSteps(options: ClaimWizardFlowOptions): number {
  return claimWizardOrderedSteps(options).length;
}

/** 1-based index among progress steps; 0 when intro or unknown. */
export function claimWizardStepIndex(
  step: ClaimWizardStep,
  options: ClaimWizardFlowOptions,
): number {
  if (step === "intro") return 0;
  const order = claimWizardOrderedSteps(options);
  const index = order.indexOf(step);
  return index >= 0 ? index + 1 : 0;
}

export function claimWizardProgressPercent(
  step: ClaimWizardStep,
  options: ClaimWizardFlowOptions,
): number {
  const index = claimWizardStepIndex(step, options);
  if (index <= 0) return 0;
  const total = claimWizardTotalSteps(options);
  return Math.round((index / total) * 100);
}

export function claimWizardPreviousStep(
  step: ClaimWizardStep,
  options: ClaimWizardFlowOptions,
): ClaimWizardStep {
  const order = claimWizardOrderedSteps(options);
  const index = order.indexOf(step);
  if (index <= 0) return "intro";
  return order[index - 1] ?? "intro";
}

export function claimWizardNextStep(
  step: ClaimWizardStep,
  options: ClaimWizardFlowOptions,
): ClaimWizardStep | null {
  const order = claimWizardOrderedSteps(options);
  const index = order.indexOf(step);
  if (index < 0 || index >= order.length - 1) return null;
  return order[index + 1] ?? null;
}
