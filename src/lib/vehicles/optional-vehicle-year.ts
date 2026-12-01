export const VEHICLE_YEAR_MIN = 1900;
export const VEHICLE_YEAR_MAX = 2100;

export const VEHICLE_YEAR_RANGE_ERROR = `Baujahr muss zwischen ${VEHICLE_YEAR_MIN} und ${VEHICLE_YEAR_MAX} liegen.`;

/**
 * Baujahr is optional in onboarding („später ergänzen“).
 * Empty input → `null`; anything else must be a year in range.
 * Throws with a user-facing German message on invalid input.
 */
export function parseOptionalVehicleYear(
  raw: string | number | null | undefined,
): number | null {
  if (raw == null) return null;
  const text = String(raw).trim();
  if (!text) return null;
  const year = Number.parseInt(text, 10);
  if (
    !Number.isFinite(year) ||
    year < VEHICLE_YEAR_MIN ||
    year > VEHICLE_YEAR_MAX
  ) {
    throw new Error(VEHICLE_YEAR_RANGE_ERROR);
  }
  return year;
}

/** Type guard for persisted pending payloads (cookie / user metadata). */
export function isOptionalVehicleYear(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}
