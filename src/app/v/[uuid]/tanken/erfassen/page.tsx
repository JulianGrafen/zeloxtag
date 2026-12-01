import type { Metadata } from "next";

import { FuelReceiptUploader } from "@/components/operating-costs/fuel-receipt-uploader";
import { requireTagOwner } from "@/lib/auth/require-tag-access";
import { loadFuelScanSubscriptionForOwner } from "@/lib/billing/subscription-service";
import { formatVehicleTitle } from "@/lib/vehicles/vehicle-display";

interface FuelCapturePageProps {
  params: Promise<{ uuid: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Tankbeleg scannen · ZeloxTag",
    description: "Tankquittung per KI einlesen und Tankvorgang speichern.",
  };
}

export default async function VehicleFuelCapturePage({
  params,
}: FuelCapturePageProps) {
  const { uuid } = await params;
  const { result, isDemoShowcase } = await requireTagOwner(uuid, {
    loginNext: `/v/${uuid}/tanken/erfassen`,
  });

  if (isDemoShowcase) {
    const { redirect } = await import("next/navigation");
    redirect(`/v/${result.tag.uuid}/tanken`);
  }

  const vehicle = result.vehicle!;
  const vehicleLabel = formatVehicleTitle(vehicle, { separator: " · " });
  const fuelScanTier = await loadFuelScanSubscriptionForOwner(vehicle.user_id);

  return (
    <FuelReceiptUploader
      tagUuid={result.tag.uuid}
      vehicleId={vehicle.id}
      vehicleLabel={vehicleLabel}
      backHref={`/v/${result.tag.uuid}/tanken`}
      manualHref={`/v/${result.tag.uuid}/tanken/manuell`}
      fuelScanTier={fuelScanTier}
    />
  );
}
