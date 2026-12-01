/**
 * Null-safe vehicle labels. Optional onboarding fields (Baujahr, VIN, …) may be
 * `null` — never interpolate them directly (`${vehicle.year}` → „null“).
 */

type VehicleTitleInput = {
  make?: string | null;
  model?: string | null;
  year?: number | null;
};

/** Valid model year or null (guards against 0 / NaN from legacy rows). */
export function vehicleYearOrNull(year: number | null | undefined): number | null {
  return typeof year === "number" && Number.isFinite(year) && year > 0
    ? year
    : null;
}

/** „BMW M3 · 2019“ (separator) — or „BMW M3“ when the Baujahr was skipped. */
export function formatVehicleTitle(
  vehicle: VehicleTitleInput,
  options: { yearInParens?: boolean; separator?: string } = {},
): string {
  const name = [vehicle.make?.trim(), vehicle.model?.trim()]
    .filter(Boolean)
    .join(" ");
  const year = vehicleYearOrNull(vehicle.year);
  if (year === null) return name || "Fahrzeug";
  const yearLabel = options.yearInParens ? `(${year})` : String(year);
  return name ? `${name}${options.separator ?? " "}${yearLabel}` : yearLabel;
}

/**
 * Master data the owner may have skipped during onboarding and should
 * complete later (drives the „Ergänzen“ badge on the Fahrzeugdaten tile).
 */
export function hasMissingVehicleMasterData(vehicle: {
  year?: number | null;
  vin?: string | null;
}): boolean {
  return vehicleYearOrNull(vehicle.year) === null || !vehicle.vin?.trim();
}
