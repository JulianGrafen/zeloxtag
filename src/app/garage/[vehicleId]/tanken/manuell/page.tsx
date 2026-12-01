import { vehicleSurfaceHref } from "@/lib/vehicle-surface/paths";
import type { Metadata } from "next";

import { FuelManualEntryView } from "@/components/operating-costs/fuel-manual-entry-view";
import { requireVehicleSurfaceOwner } from "@/lib/auth/require-vehicle-access";
import { formatVehicleTitle } from "@/lib/vehicles/vehicle-display";

interface FuelManualEntryPageProps {
  params: Promise<{ vehicleId: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Tankvorgang eintragen · ZeloxTag",
    description: "Tankvorgang manuell ohne Beleg-Scan erfassen.",
  };
}

export default async function VehicleFuelManualEntryPage({
  params,
}: FuelManualEntryPageProps) {
  const { vehicleId } = await params;
  const { scope, result, isDemoShowcase } = await requireVehicleSurfaceOwner({ vehicleId }, {
    loginNext: `/garage/${vehicleId}/tanken/manuell`,
  });

  if (isDemoShowcase) {
    const { redirect } = await import("next/navigation");
    redirect(`${vehicleSurfaceHref(scope, `tanken`)}`);
  }

  const vehicle = result.vehicle!;
  const vehicleLabel = formatVehicleTitle(vehicle, { separator: " · " });

  return (
    <FuelManualEntryView
      tagUuid={scope.linkedTagUuid ?? vehicleId}
      vehicleId={vehicle.id}
      vehicleLabel={vehicleLabel}
      backHref={`${vehicleSurfaceHref(scope, `tanken`)}`}
      scanHref={vehicleSurfaceHref(scope, "tanken/erfassen")}
    />
  );
}
