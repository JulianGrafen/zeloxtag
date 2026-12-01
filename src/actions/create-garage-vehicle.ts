"use server";

import { headers } from "next/headers";

import { createGarageVehicleForOwner } from "@/lib/hardware/create-garage-vehicle";
import {
  authClientKeyFromHeaders,
  rateLimit,
  RATE_LIMITS,
} from "@/lib/security/rate-limit";
import { garageDashboardTourHref } from "@/lib/onboarding/dashboard-tour";
import { setPendingDashboardTour } from "@/lib/onboarding/pending-dashboard-tour";
import { parseOptionalVehicleYear } from "@/lib/vehicles/optional-vehicle-year";

export type CreateGarageVehicleResult =
  | { status: "error"; message: string }
  | { status: "created"; href: string; vehicleId: string };

export async function createGarageVehicleAction(input: {
  make: string;
  model: string;
  /** Empty string = Baujahr übersprungen → null. */
  year: string;
  vin?: string;
}): Promise<CreateGarageVehicleResult> {
  const headerStore = await headers();
  const clientKey = authClientKeyFromHeaders(headerStore);
  const cfg = RATE_LIMITS.auth;
  const limited = await rateLimit({
    key: `garage:create:${clientKey}`,
    limit: cfg.limit,
    windowMs: cfg.windowMs,
  });
  if (!limited.ok) {
    return {
      status: "error",
      message: `Zu viele Versuche. Bitte in ${limited.retryAfterSec}s erneut versuchen.`,
    };
  }

  let year: number | null;
  try {
    year = parseOptionalVehicleYear(input.year);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Ungültiges Baujahr.",
    };
  }

  const result = await createGarageVehicleForOwner({
    make: input.make,
    model: input.model,
    year,
    vin: input.vin,
  });

  if (result.status === "error") {
    return result;
  }

  await setPendingDashboardTour();

  return {
    status: "created",
    vehicleId: result.vehicleId,
    href: garageDashboardTourHref(result.vehicleId, true),
  };
}
