import "server-only";

import { logServerError } from "@/lib/security/public-error";
import type { createClient } from "@/lib/supabase/server";
import { isPlausibleVin, normalizeVin } from "@/lib/validations/vin";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type VehicleScanEnrichmentInput = {
  supabase: SupabaseServerClient;
  vehicleId: string;
  ownerUserId: string;
  /** Only the owner's own scans may touch master data (not workshops/contributors). */
  isOwner: boolean;
  /** FIN/VIN read by the KI-Scan (raw; validated here). */
  scannedVin: string | null | undefined;
};

export type VehicleScanEnrichmentResult = {
  /** VIN written to `vehicles.vin`, or null if nothing changed. */
  vinFilled: string | null;
};

/**
 * Auto-Enrichment after a KI-Belegscan: fills master data the owner skipped in
 * onboarding. Never overwrites existing values.
 *
 * - VIN: written when `vehicles.vin` is NULL, the scanned value passes the
 *   ISO 3779 checksum, and no other vehicle of the same owner already carries
 *   it (protects against a receipt filed under the wrong car).
 * - Kilometerstand needs no write: the current odometer is derived from the
 *   highest `documents.mileage_km`, so a scanned higher value is picked up
 *   automatically once the document is stored.
 */
export async function enrichVehicleFromScan(
  input: VehicleScanEnrichmentInput,
): Promise<VehicleScanEnrichmentResult> {
  const none: VehicleScanEnrichmentResult = { vinFilled: null };
  if (!input.isOwner || !input.scannedVin) return none;

  const vin = normalizeVin(input.scannedVin);
  if (!isPlausibleVin(vin)) return none;

  try {
    const { data: vehicle } = await input.supabase
      .from("vehicles")
      .select("id, vin")
      .eq("id", input.vehicleId)
      .maybeSingle();
    if (!vehicle || vehicle.vin?.trim()) return none;

    const { data: clash } = await input.supabase
      .from("vehicles")
      .select("id")
      .eq("user_id", input.ownerUserId)
      .eq("vin", vin)
      .neq("id", input.vehicleId)
      .limit(1)
      .maybeSingle();
    if (clash) return none;

    const { data: updated, error } = await input.supabase
      .from("vehicles")
      .update({ vin })
      .eq("id", input.vehicleId)
      .is("vin", null)
      .select("id")
      .maybeSingle();
    if (error) {
      logServerError("[enrich-vehicle-from-scan] vin update failed", error);
      return none;
    }
    return { vinFilled: updated ? vin : null };
  } catch (error) {
    // Enrichment is best-effort — the document upload already succeeded.
    logServerError("[enrich-vehicle-from-scan] unexpected", error);
    return none;
  }
}
