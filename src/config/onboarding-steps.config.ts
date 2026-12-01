/**
 * Zelox Tag · Fahrzeug-Onboarding — single source of truth for wizard steps.
 *
 * Every step declares whether it is required and whether it can be skipped.
 * UI components read these flags (via `OnboardingStepFooter` and
 * `onboardingFieldLabel`) instead of branching on step ids.
 *
 * Skipping a step never raises validation errors: its fields are submitted as
 * `null` and the wizard continues to the next step.
 */

export type OnboardingStepId =
  | "painPoint"
  | "makeModel"
  | "vehiclePhoto"
  | "power"
  | "buildPersonality"
  | "preferences"
  | "profileName"
  | "account";

export type OnboardingFieldId =
  | "buildPainPoint"
  | "make"
  | "model"
  | "year"
  | "vin"
  | "vehiclePhoto"
  | "engineSound"
  | "powerPs"
  | "torqueNm"
  | "accel0To100Sec"
  | "vmaxKmh"
  | "drivetrain"
  | "fuelType"
  | "displacementCc"
  | "accel100To200Sec"
  | "buildPersonalityTags"
  | "primaryGoal"
  | "name"
  | "email"
  | "password";

export type OnboardingFieldConfig = {
  id: OnboardingFieldId;
  label: string;
  /** Required fields block "Weiter"; optional ones are submitted as `null` when empty. */
  isRequired: boolean;
};

export type OnboardingStepConfig = {
  id: OnboardingStepId;
  /** Required steps only render the primary CTA. */
  isRequired: boolean;
  /** Optional steps render a secondary skip button. */
  allowSkip: boolean;
  /** Secondary button label, e.g. „Schritt überspringen“ / „Später ergänzen“. */
  skipLabel: string | null;
  fields: readonly OnboardingFieldConfig[];
};

const field = (
  id: OnboardingFieldId,
  label: string,
  isRequired = false,
): OnboardingFieldConfig => ({ id, label, isRequired });

export const ONBOARDING_STEPS = [
  {
    id: "painPoint",
    isRequired: false,
    allowSkip: true,
    skipLabel: "Schritt überspringen",
    fields: [field("buildPainPoint", "Größter Pain Point")],
  },
  {
    id: "makeModel",
    isRequired: true,
    allowSkip: false,
    skipLabel: null,
    fields: [
      field("make", "Marke", true),
      field("model", "Modell", true),
      field("year", "Baujahr"),
      field("vin", "VIN"),
    ],
  },
  {
    id: "vehiclePhoto",
    isRequired: false,
    allowSkip: true,
    skipLabel: "Später ergänzen",
    fields: [
      field("vehiclePhoto", "Fahrzeugfoto"),
      field("engineSound", "Motorsound"),
    ],
  },
  {
    id: "power",
    isRequired: false,
    allowSkip: true,
    skipLabel: "Später ergänzen",
    fields: [
      field("powerPs", "PS"),
      field("torqueNm", "Nm"),
      field("accel0To100Sec", "0–100 (s)"),
      field("vmaxKmh", "V-Max (km/h)"),
      field("drivetrain", "Antrieb"),
      field("fuelType", "Kraftstoff"),
      field("displacementCc", "Hubraum (ccm)"),
      field("accel100To200Sec", "100–200 (s)"),
    ],
  },
  {
    id: "buildPersonality",
    isRequired: false,
    allowSkip: true,
    skipLabel: "Schritt überspringen",
    fields: [field("buildPersonalityTags", "Build-Tags")],
  },
  {
    id: "preferences",
    isRequired: false,
    allowSkip: true,
    skipLabel: "Schritt überspringen",
    fields: [field("primaryGoal", "Wichtigstes Ziel")],
  },
  {
    id: "profileName",
    isRequired: true,
    allowSkip: false,
    skipLabel: null,
    fields: [field("name", "Name", true)],
  },
  {
    id: "account",
    isRequired: true,
    allowSkip: false,
    skipLabel: null,
    fields: [field("email", "E-Mail", true), field("password", "Passwort", true)],
  },
] as const satisfies readonly OnboardingStepConfig[];

const STEPS_BY_ID: ReadonlyMap<OnboardingStepId, OnboardingStepConfig> = new Map(
  ONBOARDING_STEPS.map((step) => [step.id, step]),
);

export function getOnboardingStep(id: OnboardingStepId): OnboardingStepConfig {
  const step = STEPS_BY_ID.get(id);
  if (!step) throw new Error(`Unknown onboarding step: ${id}`);
  return step;
}

export function isOnboardingStepSkippable(id: OnboardingStepId): boolean {
  const step = getOnboardingStep(id);
  return step.allowSkip && !step.isRequired;
}

export function getOnboardingField(
  id: OnboardingFieldId,
): OnboardingFieldConfig {
  for (const step of ONBOARDING_STEPS) {
    const match = step.fields.find((entry) => entry.id === id);
    if (match) return match;
  }
  throw new Error(`Unknown onboarding field: ${id}`);
}

/**
 * Field label with a clear „(optional)“ suffix for optional fields inside
 * required steps. Fields of skippable steps stay unmarked — the whole step
 * is optional there and the skip button already says so.
 */
export function onboardingFieldLabel(id: OnboardingFieldId): string {
  const entry = getOnboardingField(id);
  if (entry.isRequired) return entry.label;
  const owner = ONBOARDING_STEPS.find((step) =>
    step.fields.some((candidate) => candidate.id === id),
  );
  return owner?.isRequired ? `${entry.label} (optional)` : entry.label;
}

/** Wizard order of the vehicle steps (account/profile are appended conditionally). */
export const ONBOARDING_VEHICLE_STEP_IDS: readonly OnboardingStepId[] =
  ONBOARDING_STEPS.map((step) => step.id).filter(
    (id) => id !== "profileName" && id !== "account",
  );
