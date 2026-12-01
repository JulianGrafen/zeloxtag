import { describe, expect, it } from "vitest";

import {
  ONBOARDING_STEPS,
  ONBOARDING_VEHICLE_STEP_IDS,
  isOnboardingStepSkippable,
  onboardingFieldLabel,
} from "@/config/onboarding-steps.config";
import { sanitizeScannedVin } from "@/lib/ocr/text-parse-schema";
import { parseOptionalVehicleYear } from "@/lib/vehicles/optional-vehicle-year";
import {
  formatVehicleTitle,
  hasMissingVehicleMasterData,
} from "@/lib/vehicles/vehicle-display";

describe("onboarding-steps.config", () => {
  it("never allows skipping a required step", () => {
    for (const step of ONBOARDING_STEPS) {
      if (step.isRequired) expect(step.allowSkip).toBe(false);
      if (step.allowSkip) expect(step.skipLabel).toBeTruthy();
    }
  });

  it("marks the optional steps as skippable", () => {
    expect(
      ONBOARDING_STEPS.filter((step) => isOnboardingStepSkippable(step.id)).map(
        (step) => step.id,
      ),
    ).toEqual([
      "painPoint",
      "vehiclePhoto",
      "power",
      "buildPersonality",
      "preferences",
    ]);
  });

  it("labels optional fields inside required steps", () => {
    expect(onboardingFieldLabel("year")).toBe("Baujahr (optional)");
    expect(onboardingFieldLabel("vin")).toBe("VIN (optional)");
    expect(onboardingFieldLabel("make")).toBe("Marke");
    // Whole step is optional → no per-field suffix.
    expect(onboardingFieldLabel("powerPs")).toBe("PS");
  });

  it("keeps account/profile out of the vehicle step order", () => {
    expect(ONBOARDING_VEHICLE_STEP_IDS).not.toContain("account");
    expect(ONBOARDING_VEHICLE_STEP_IDS).not.toContain("profileName");
  });
});

describe("parseOptionalVehicleYear", () => {
  it("maps empty input to null", () => {
    expect(parseOptionalVehicleYear("")).toBeNull();
    expect(parseOptionalVehicleYear("  ")).toBeNull();
    expect(parseOptionalVehicleYear(undefined)).toBeNull();
  });

  it("accepts valid years and rejects out-of-range ones", () => {
    expect(parseOptionalVehicleYear("2019")).toBe(2019);
    expect(() => parseOptionalVehicleYear("1800")).toThrow(/Baujahr/);
    expect(() => parseOptionalVehicleYear("abc")).toThrow(/Baujahr/);
  });
});

describe("vehicle-display", () => {
  it("omits a skipped Baujahr instead of printing null", () => {
    expect(formatVehicleTitle({ make: "BMW", model: "M3", year: null })).toBe(
      "BMW M3",
    );
    expect(
      formatVehicleTitle(
        { make: "BMW", model: "M3", year: 2019 },
        { separator: " · " },
      ),
    ).toBe("BMW M3 · 2019");
    expect(
      formatVehicleTitle(
        { make: "BMW M3", year: 2019 },
        { yearInParens: true },
      ),
    ).toBe("BMW M3 (2019)");
  });

  it("flags skipped master data", () => {
    expect(hasMissingVehicleMasterData({ year: null, vin: "X" })).toBe(true);
    expect(hasMissingVehicleMasterData({ year: 2019, vin: null })).toBe(true);
    expect(hasMissingVehicleMasterData({ year: 2019, vin: "WBA" })).toBe(false);
  });
});

describe("sanitizeScannedVin", () => {
  it("keeps only checksum-valid VINs", () => {
    expect(sanitizeScannedVin("1M8GDM9AXKP042788")).toBe("1M8GDM9AXKP042788");
    expect(sanitizeScannedVin("1m8g dm9a xkp0 42788")).toBe("1M8GDM9AXKP042788");
    expect(sanitizeScannedVin("1M8GDM9A1KP042788")).toBeNull();
    expect(sanitizeScannedVin(null)).toBeNull();
  });
});
