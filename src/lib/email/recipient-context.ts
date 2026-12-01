import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/** Shared lookups for personalised lifecycle mails (service role). */

export function firstNameFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): string | null {
  const raw =
    typeof metadata?.name === "string"
      ? metadata.name
      : typeof metadata?.full_name === "string"
        ? metadata.full_name
        : null;
  const first = raw?.trim().split(/\s+/)[0]?.trim();
  return first || null;
}

export async function resolveUserFirstName(userId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  return firstNameFromMetadata(data.user.user_metadata);
}

export type PrimaryVehicleScope = {
  vehicleId: string;
  /** Active tag on that vehicle, if any. */
  tagUuid: string | null;
};

/**
 * Oldest vehicle that has an active tag; otherwise the oldest vehicle.
 * Null when the user has no vehicle yet.
 */
export async function findPrimaryVehicleScope(
  userId: string,
): Promise<PrimaryVehicleScope | null> {
  const admin = createAdminClient();
  const { data: vehicles, error: vehicleError } = await admin
    .from("vehicles")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(5);

  if (vehicleError) {
    console.error("[recipient-context] vehicle lookup failed", vehicleError.message);
    return null;
  }

  let firstVehicleId: string | null = null;
  for (const vehicle of vehicles ?? []) {
    const vehicleId = typeof vehicle.id === "string" ? vehicle.id : null;
    if (!vehicleId) continue;
    firstVehicleId ??= vehicleId;
    const { data: tag, error: tagError } = await admin
      .from("tags")
      .select("uuid")
      .eq("vehicle_id", vehicleId)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (tagError) continue;
    if (typeof tag?.uuid === "string") return { vehicleId, tagUuid: tag.uuid };
  }
  return firstVehicleId ? { vehicleId: firstVehicleId, tagUuid: null } : null;
}

export async function findPrimaryTagUuidForUser(userId: string): Promise<string | null> {
  return (await findPrimaryVehicleScope(userId))?.tagUuid ?? null;
}
