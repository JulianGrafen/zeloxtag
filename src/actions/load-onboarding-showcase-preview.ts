"use server";

import { loadPublicServiceRecords } from "@/lib/service/load-public-service-records";
import { logServerError } from "@/lib/security/public-error";
import { assertVehicleOwner } from "@/lib/vehicles/assert-owner";
import {
  enrichPublicShowcaseVehicle,
  loadPublicShowcaseDocuments,
  resolvePublicVehicleEntry,
} from "@/lib/vehicles/get-public-vehicle";
import {
  buildPublicShowcasePayload,
  type PublicShowcasePayload,
} from "@/lib/vehicles/public-showcase-data";

export type LoadOnboardingShowcasePreviewResult =
  | { status: "ok"; payload: PublicShowcasePayload }
  | { status: "error" };

/**
 * Owner-only: builds the same payload guests see on `/v/{slug}` so the
 * onboarding share modal can render a scaled-down live preview.
 * Skips Build-DNA refresh + Build-Story (below the fold in the preview).
 */
export async function loadOnboardingShowcasePreview(input: {
  vehicleId: string;
  publicSlug: string;
}): Promise<LoadOnboardingShowcasePreviewResult> {
  const vehicleId = input.vehicleId.trim();
  const publicSlug = input.publicSlug.trim();
  if (!vehicleId || !publicSlug) return { status: "error" };

  const ownership = await assertVehicleOwner(vehicleId);
  if (!ownership.ok) return { status: "error" };

  try {
    const entry = await resolvePublicVehicleEntry(publicSlug);
    if (entry?.kind !== "slug" || entry.vehicle.id !== vehicleId) {
      return { status: "error" };
    }

    const vehicle = await enrichPublicShowcaseVehicle(entry.vehicle);
    const [documents, serviceRecords] = await Promise.all([
      loadPublicShowcaseDocuments(vehicle.id),
      loadPublicServiceRecords(vehicle.id),
    ]);

    const payload = buildPublicShowcasePayload(vehicle, documents, serviceRecords);
    return {
      status: "ok",
      payload: { ...payload, buildStory: null, viewerIsOwner: true },
    };
  } catch (error) {
    logServerError("[onboarding-showcase-preview] load failed", error);
    return { status: "error" };
  }
}
