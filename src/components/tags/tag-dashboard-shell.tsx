"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { InvoiceUploader } from "@/components/dashboard/InvoiceUploader";
import { ProPaywallModal } from "@/components/billing/pro-paywall-modal";
import { VehicleSilhouetteUpload } from "@/components/onboarding/VehicleSilhouetteUpload";
import type { SilhouetteUploadResult } from "@/components/onboarding/VehicleSilhouetteUpload";
import { ScanTypePicker } from "@/components/documents/scan-type-picker";
import { canStartAiScan } from "@/lib/billing/ai-scan-access";
import {
  parseScanType,
  isComplimentaryAbeScanType,
  isInvoiceFamilyScanType,
  SCHRAUBER_SCAN_TYPES,
  type ScanType,
} from "@/lib/documents/scan-types";
import { prefetchSilhouetteImage } from "@/lib/vehicles/prefetch-silhouette-image";
import { isDemoActiveTag } from "@/lib/tags/demo-showcase";
import { LiveScanDashboardCard } from "@/components/tags/live-scan-dashboard-card";
import {
  FEATURE,
  type FeatureFlag,
  type PaywallVariant,
} from "@/lib/permissions/feature-access";
import {
  formatPaywallVehicleLabel,
  paywallGoalOverrideForDashboardTile,
  paywallGoalOverrideForScanType,
  type PaywallTriggerContext,
} from "@/lib/billing/paywall-personalization";
import { setScanSurfaceActive } from "@/lib/ui/scan-surface-state";
import {
  clearSilhouettePreviewFromSession,
  readSilhouettePreviewFromSession,
  writeSilhouettePreviewToSession,
} from "@/lib/vehicles/silhouette-preview-session";
import {
  cacheBustFromSilhouetteUrl,
  silhouetteDisplayUrl,
} from "@/lib/vehicles/silhouette-display-url";
import { SILHOUETTE_DASHBOARD_THUMB_MAX_EDGE } from "@/lib/vehicles/silhouette-constants";
import {
  readSilhouetteFromSession,
  readSilhouetteVersionFromSession,
  writeSilhouetteToSession,
} from "@/lib/vehicles/silhouette-session";
import {
  resetDashboardPromptOrchestrator,
  setDashboardPromptPhase,
} from "@/lib/ui/dashboard-prompt-orchestrator";
import type { OperatingCostDashboardHint } from "@/lib/vehicles/operating-costs/types";
import { ShowcaseWeeklyRankDashboardNotice } from "@/components/showcase-swipe/showcase-weekly-rank-dashboard-notice";
import { ShowcaseWeeklyRankDashboardMockToast } from "@/components/showcase-swipe/showcase-weekly-rank-dashboard-mock-toast";
import type { ShowcaseWeeklyRankAward } from "@/lib/showcase/weekly-rank-award-types";
import { mockWeeklyRankAward } from "@/lib/showcase/weekly-rank-share-mock-data";
import type { TopThreeWeeklyRank } from "@/lib/showcase/vehicle-weekly-showcase-rank-helpers";
import { vehicleSurfaceHref } from "@/lib/vehicle-surface/paths";
import type { VehicleSurfaceScope } from "@/lib/vehicle-surface/types";
import type { TimelineEvent } from "@/lib/validations/timelineSchema";
import type { Document, Vehicle } from "@/types/database";

import {
  readPrimaryGoal,
  type ZeloxPrimaryGoal,
} from "@/lib/onboarding/primary-goal";
import {
  clearOnboardingVehiclePhotoSkipped,
  readOnboardingVehiclePhotoSkipped,
} from "@/lib/onboarding/pending-onboarding-vehicle-photo";
import { flushPendingOnboardingVehiclePhoto } from "@/lib/onboarding/flush-pending-onboarding-vehicle-photo";
import { flushPendingOnboardingEngineSound } from "@/lib/onboarding/pending-onboarding-engine-sound";
import { resolveVehicleHeroDisplay } from "@/lib/vehicles/resolve-vehicle-hero-display";

import { DashboardShowcaseSharePrompt } from "@/components/onboarding/dashboard-showcase-share-prompt";
import {
  hasDismissedShowcaseSharePrompt,
  markShowcaseSharePromptDismissed,
} from "@/lib/onboarding/showcase-share-prompt";

import { DashboardOnboardingTour } from "./dashboard-onboarding-tour";
import { TagDashboardView } from "./tag-dashboard-view";
import { AccountDeletionBanner } from "@/components/account/account-deletion-banner";

function silhouetteSkipKey(vehicleId: string): string {
  return `zlx-silhouette-skip:${vehicleId}`;
}

function readSilhouetteSkipped(vehicleId: string): boolean {
  try {
    return window.localStorage.getItem(silhouetteSkipKey(vehicleId)) === "1";
  } catch {
    return false;
  }
}

function persistSilhouetteSkipped(vehicleId: string): void {
  try {
    window.localStorage.setItem(silhouetteSkipKey(vehicleId), "1");
  } catch {
    /* ignore quota / private mode */
  }
}

const SILHOUETTE_PROMPT_DELAY_MS = 700;
const SHOWCASE_SHARE_PROMPT_DELAY_MS = 1_200;
const PWA_AFTER_SILHOUETTE_MS = 900;
const PWA_ALONE_DELAY_MS = 1_600;

function initialSilhouetteStorageUrl(vehicle: Vehicle): string | null {
  const fromServer = vehicle.silhouette_image_url?.trim();
  if (fromServer) return fromServer;
  return readSilhouetteFromSession(vehicle.id);
}

function resolveSilhouetteCacheBust(
  vehicleId: string,
  storageUrl: string | null | undefined,
  serverUpdatedAt?: string | null,
): string {
  const fromUrl = storageUrl ? cacheBustFromSilhouetteUrl(storageUrl) : null;
  if (fromUrl) return fromUrl;
  const fromSession = readSilhouetteVersionFromSession(vehicleId);
  if (fromSession) return fromSession;
  const fromServer = serverUpdatedAt?.trim();
  if (fromServer) return fromServer;
  return Date.now().toString();
}

function proxyUrlForStorage(
  vehicleId: string,
  storageUrl: string | null | undefined,
  serverUpdatedAt?: string | null,
): string | null {
  if (!storageUrl?.trim()) return null;
  const bust = resolveSilhouetteCacheBust(
    vehicleId,
    storageUrl,
    serverUpdatedAt,
  );
  return silhouetteDisplayUrl(vehicleId, bust, {
    maxEdge: SILHOUETTE_DASHBOARD_THUMB_MAX_EDGE,
  });
}

function initialVehicleImageOverride(
  vehicleId: string,
  storageUrl: string | null | undefined,
  serverUpdatedAt?: string | null,
): string | null {
  const preview = readSilhouettePreviewFromSession(vehicleId);
  if (preview) return preview;
  return proxyUrlForStorage(vehicleId, storageUrl, serverUpdatedAt);
}

function silhouetteProxyCacheBust(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed?.startsWith("/api/vehicle/silhouette/")) return null;
  return cacheBustFromSilhouetteUrl(trimmed);
}

type DashboardMode = "dashboard" | "pick-scan" | "scanner";
type ScanBackTarget = "dashboard" | "pick-scan";

function shouldPaywallTakeoverOnEntry(input: {
  showFreeScanWelcome: boolean;
  forceScanPaywall: boolean;
  canWrite: boolean;
  canAiScan: boolean;
  initialMode: DashboardMode;
}): boolean {
  if (input.showFreeScanWelcome || input.forceScanPaywall) return true;
  if (
    input.canWrite &&
    !input.canAiScan &&
    (input.initialMode === "pick-scan" || input.initialMode === "scanner")
  ) {
    return true;
  }
  return false;
}

interface TagDashboardShellProps {
  vehicle: Vehicle;
  documents: Document[];
  tagUuid: string;
  vehicleSurfaceScope?: VehicleSurfaceScope;
  ownerName?: string | null;
  isOwner?: boolean;
  isContributor?: boolean;
  sessionEmail?: string | null;
  initialMode?: DashboardMode;
  initialScanType?: string | null;
  /** Post-claim first registration (`?tour=1`) — run the guided tour. */
  startTour?: boolean;
  /** Vehicle owner's ZeloxTag Pro is active. */
  membershipActive?: boolean;
  /** Remaining complimentary KI invoice scans for the vehicle owner. */
  freeInvoiceScanRemaining?: number;
  /** Remaining complimentary KI ABE scans for the vehicle owner. */
  freeAbeScanRemaining?: number;
  /** Remaining complimentary KI fuel receipt scans for the vehicle owner. */
  freeFuelScanRemaining?: number;
  /** Post-save upsell after the one free scan (`?freeScanWelcome=1`). */
  showFreeScanWelcome?: boolean;
  /** `?scan=1` deep link blocked — show paywall immediately (no picker/uploader). */
  forceScanPaywall?: boolean;
  /** Inventory minter tile for configured superuser. */
  showOperatorMinter?: boolean;
  /** When set, owner account is in deletion grace (read-only). */
  accountDeletionGraceEndsAt?: string | null;
  showcaseSwipeUnreadLikes?: number;
  showcaseSwipeTotalLikes?: number;
  showcaseSwipeWeeklyLikes?: number;
  weeklyRankAward?: ShowcaseWeeklyRankAward | null;
  weeklyRankAwardEntdeckenHref?: string | null;
  /** Dev-only: `?mockWeeklyRank=` dashboard preview. */
  weeklyRankMockRank?: TopThreeWeeklyRank | null;
  operatingCostHint?: OperatingCostDashboardHint | null;
  buildPlannerHint?: { subtitle: string } | null;
  showTagShopPromo?: boolean;
  tagShopUserId?: string;
  tagShopUserEmail?: string | null;
  timelineEvents?: TimelineEvent[];
}

/**
 * Active-tag surface for owners and invited Schrauber.
 * Silhouette: Supabase Storage URL in DB → same-origin proxy for display.
 */
export function TagDashboardShell({
  vehicle,
  documents,
  tagUuid,
  vehicleSurfaceScope,
  ownerName,
  isOwner = false,
  isContributor = false,
  initialMode = "dashboard",
  initialScanType,
  startTour = false,
  membershipActive = false,
  freeInvoiceScanRemaining = 0,
  freeAbeScanRemaining = 0,
  freeFuelScanRemaining = 0,
  showFreeScanWelcome: showFreeScanWelcomeParam = false,
  forceScanPaywall = false,
  showOperatorMinter = false,
  accountDeletionGraceEndsAt = null,
  showcaseSwipeUnreadLikes = 0,
  showcaseSwipeTotalLikes = 0,
  showcaseSwipeWeeklyLikes = 0,
  weeklyRankAward = null,
  weeklyRankAwardEntdeckenHref = null,
  weeklyRankMockRank = null,
  operatingCostHint = null,
  buildPlannerHint = null,
  showTagShopPromo = false,
  tagShopUserId,
  tagShopUserEmail = null,
  timelineEvents,
}: TagDashboardShellProps) {
  /**
   * Post-save upsell (`?freeScanWelcome=1`) only once every complimentary
   * invoice + ABE scan is used — otherwise users with scans left hit a paywall.
   */
  const showFreeScanWelcome =
    showFreeScanWelcomeParam &&
    !membershipActive &&
    freeInvoiceScanRemaining <= 0 &&
    freeAbeScanRemaining <= 0;
  const canWrite = isOwner || isContributor;
  const role = isOwner ? "owner" : "contributor";
  const demoShowcase = isDemoActiveTag(tagUuid);
  const dashboardBase = vehicleSurfaceScope
    ? vehicleSurfaceHref(vehicleSurfaceScope)
    : `/v/${tagUuid}`;
  const defaultEntdeckenHref = vehicleSurfaceScope
    ? vehicleSurfaceHref(vehicleSurfaceScope, "entdecken")
    : `/v/${tagUuid}/entdecken`;
  const displayWeeklyRankAward =
    weeklyRankMockRank != null
      ? mockWeeklyRankAward(weeklyRankMockRank)
      : weeklyRankAward;
  const displayWeeklyRankEntdeckenHref =
    weeklyRankMockRank != null
      ? defaultEntdeckenHref
      : weeklyRankAwardEntdeckenHref;
  const canAiScan = canStartAiScan(
    membershipActive,
    freeInvoiceScanRemaining,
    freeAbeScanRemaining,
    null,
    freeFuelScanRemaining,
  );
  const paywallVehicleLabelForInit = formatPaywallVehicleLabel(
    vehicle.make,
    vehicle.model,
    vehicle.year,
  );
  const parsedInitial = parseScanType(initialScanType ?? undefined);
  const allowedInitial =
    parsedInitial &&
    (isOwner ||
      (SCHRAUBER_SCAN_TYPES as readonly string[]).includes(parsedInitial))
      ? parsedInitial
      : null;
  const openScannerDirectly =
    Boolean(allowedInitial) &&
    canWrite &&
    canStartAiScan(
      membershipActive,
      freeInvoiceScanRemaining,
      freeAbeScanRemaining,
      allowedInitial,
      freeFuelScanRemaining,
    ) &&
    (initialMode === "pick-scan" || initialMode === "scanner");

  const [mode, setMode] = useState<DashboardMode>(() => {
    if (!canWrite || !canAiScan) return "dashboard";
    if (openScannerDirectly) return "scanner";
    if (initialMode === "pick-scan" || initialMode === "scanner") {
      return "pick-scan";
    }
    return "dashboard";
  });
  const [paywallFeature, setPaywallFeature] = useState<FeatureFlag | null>(
    () => {
      if (showFreeScanWelcome) {
        return FEATURE.SCAN_AI_RECEIPT;
      }
      if (forceScanPaywall) {
        return FEATURE.SCAN_AI_RECEIPT;
      }
      if (
        canWrite &&
        !canAiScan &&
        (initialMode === "pick-scan" || initialMode === "scanner")
      ) {
        return FEATURE.SCAN_AI_RECEIPT;
      }
      return null;
    },
  );
  const [paywallTriggerContext, setPaywallTriggerContext] = useState<
    PaywallTriggerContext | undefined
  >(() => {
    if (showFreeScanWelcome) {
      return {
        goalOverride: "werterhalt",
        vehicleLabel: paywallVehicleLabelForInit,
      };
    }
    if (forceScanPaywall) {
      const goalOverride = allowedInitial
        ? paywallGoalOverrideForScanType(allowedInitial)
        : undefined;
      return {
        vehicleLabel: paywallVehicleLabelForInit,
        ...(goalOverride ? { goalOverride } : {}),
      };
    }
    if (allowedInitial === "invoice") {
      return {
        goalOverride: "werterhalt",
        vehicleLabel: paywallVehicleLabelForInit,
      };
    }
    return paywallVehicleLabelForInit
      ? { vehicleLabel: paywallVehicleLabelForInit }
      : undefined;
  });
  const [paywallTakeoverActive, setPaywallTakeoverActive] = useState(() =>
    shouldPaywallTakeoverOnEntry({
      showFreeScanWelcome,
      forceScanPaywall,
      canWrite,
      canAiScan,
      initialMode,
    }),
  );
  const [paywallVariant, setPaywallVariant] = useState<PaywallVariant>(() => {
    if (showFreeScanWelcome || forceScanPaywall) {
      return "free_scan_exhausted";
    }
    if (
      freeInvoiceScanRemaining === 0 &&
      freeAbeScanRemaining === 0 &&
      freeFuelScanRemaining === 0 &&
      !membershipActive
    ) {
      return "free_scan_exhausted";
    }
    return "default";
  });
  const [localFreeInvoiceScanRemaining, setLocalFreeInvoiceScanRemaining] =
    useState(freeInvoiceScanRemaining);
  const [localFreeAbeScanRemaining, setLocalFreeAbeScanRemaining] = useState(
    freeAbeScanRemaining,
  );
  const [localFreeFuelScanRemaining, setLocalFreeFuelScanRemaining] =
    useState(freeFuelScanRemaining);
  const [scanType, setScanType] = useState<ScanType | null>(() =>
    openScannerDirectly && allowedInitial ? allowedInitial : null,
  );
  const [scanBackTarget, setScanBackTarget] = useState<ScanBackTarget>(() =>
    openScannerDirectly ? "dashboard" : "pick-scan",
  );
  const [silhouettePromptVisible, setSilhouettePromptVisible] = useState(false);
  const [showcaseSharePromptVisible, setShowcaseSharePromptVisible] =
    useState(false);
  const [showSilhouetteEditor, setShowSilhouetteEditor] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const promptTimersRef = useRef<number[]>([]);
  const postTourSequenceHandledRef = useRef(false);
  const tourSettledHandledRef = useRef(false);
  const firstRegistrationRef = useRef(startTour);
  const [deferSilhouetteForTour, setDeferSilhouetteForTour] = useState(
    Boolean(startTour),
  );
  const [forceTour, setForceTour] = useState(startTour);
  const [primaryGoal, setPrimaryGoal] = useState<ZeloxPrimaryGoal | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const onboardingActive = forceTour || deferSilhouetteForTour;

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const immersive = mode === "pick-scan" || mode === "scanner";
    setScanSurfaceActive(immersive);
    return () => setScanSurfaceActive(false);
  }, [mode]);

  useEffect(() => {
    if (!isOwner || demoShowcase) return;
    let cancelled = false;

    void (async () => {
      if (readOnboardingVehiclePhotoSkipped()) {
        persistSilhouetteSkipped(vehicle.id);
        clearOnboardingVehiclePhotoSkipped();
      }

      const uploaded = await flushPendingOnboardingVehiclePhoto({
        vehicleId: vehicle.id,
        tagUuid: tagUuid?.trim() || undefined,
        isCancelled: () => cancelled,
      });
      if (uploaded && !cancelled) {
        handleSilhouetteUploaded(uploaded);
      }

      // Soundcheck picked during onboarding (e.g. OAuth/e-mail confirm detour).
      if (!cancelled) {
        await flushPendingOnboardingEngineSound({
          vehicleId: vehicle.id,
          tagUuid: tagUuid?.trim() || undefined,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per vehicle mount
  }, [vehicle.id, isOwner, demoShowcase, tagUuid]);

  useEffect(() => {
    setPrimaryGoal(readPrimaryGoal());
  }, []);

  useEffect(() => {
    if (startTour) {
      setForceTour(true);
      setDeferSilhouetteForTour(true);
    }
  }, [startTour]);

  useEffect(() => {
    setLocalFreeInvoiceScanRemaining(freeInvoiceScanRemaining);
  }, [freeInvoiceScanRemaining]);

  useEffect(() => {
    setLocalFreeAbeScanRemaining(freeAbeScanRemaining);
  }, [freeAbeScanRemaining]);

  useEffect(() => {
    setLocalFreeFuelScanRemaining(freeFuelScanRemaining);
  }, [freeFuelScanRemaining]);

  function clearFreeScanWelcomeParam() {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("freeScanWelcome")) return;
    url.searchParams.delete("freeScanWelcome");
    window.history.replaceState({}, "", url.pathname + url.search);
  }

  function closePaywall() {
    setPaywallFeature(null);
    setPaywallTriggerContext(undefined);
    setPaywallTakeoverActive(false);
    clearFreeScanWelcomeParam();
  }

  function paywallContextForScanType(
    type: ScanType,
  ): PaywallTriggerContext | undefined {
    const override = paywallGoalOverrideForScanType(type);
    return override ? { goalOverride: override } : undefined;
  }

  function openPaywall(
    feature: FeatureFlag,
    variant: PaywallVariant = "default",
    context?: PaywallTriggerContext,
  ) {
    setPaywallFeature(feature);
    setPaywallVariant(variant);
    const hero = resolveVehicleHeroDisplay({
      vehicle: displayVehicle,
      tagUuid,
      vehicleImageOverride,
      previewFallbackUrl,
      demoMode: demoShowcase,
    });
    setPaywallTriggerContext({
      vehicleLabel: paywallVehicleLabel,
      vehicleImage: hero.vehicleImage,
      vehicleImageFallback: hero.vehicleImageFallback,
      vehicleImagePreviewFallback: hero.vehicleImagePreviewFallback,
      vehicleImageFrameless: hero.vehicleImageFrameless,
      vehicleImageAlt: hero.vehicleImageAlt,
      ...context,
    });
  }

  function handleScanTypeSelect(type: ScanType) {
    if (!membershipActive) {
      if (isInvoiceFamilyScanType(type)) {
        if (localFreeInvoiceScanRemaining <= 0) {
          openPaywall(
            FEATURE.SCAN_AI_RECEIPT,
            "free_scan_exhausted",
            paywallContextForScanType(type),
          );
          return;
        }
      } else if (isComplimentaryAbeScanType(type)) {
        if (localFreeAbeScanRemaining <= 0) {
          openPaywall(FEATURE.SCAN_AI_RECEIPT, "free_scan_exhausted");
          return;
        }
      } else {
        openPaywall(
          FEATURE.SCAN_AI_RECEIPT,
          "default",
          paywallContextForScanType(type),
        );
        return;
      }
    }
    setScanType(type);
    setMode("scanner");
  }

  function handleOpenScanner() {
    setScanBackTarget("dashboard");
    handleScanTypeSelect("invoice");
  }

  function handleOpenFuelScanner() {
    if (!membershipActive && localFreeFuelScanRemaining <= 0) {
      openPaywall(FEATURE.SCAN_AI_RECEIPT, "free_scan_exhausted");
      return;
    }
    window.location.assign(`${dashboardBase}/tanken/erfassen`);
  }

  const [silhouetteStorageUrl, setSilhouetteStorageUrl] = useState(
    () => initialSilhouetteStorageUrl(vehicle),
  );
  const [vehicleImageOverride, setVehicleImageOverride] = useState<string | null>(
    () =>
      initialVehicleImageOverride(
        vehicle.id,
        initialSilhouetteStorageUrl(vehicle),
        vehicle.updated_at,
      ),
  );
  const [previewFallbackUrl, setPreviewFallbackUrl] = useState<string | null>(
    () => readSilhouettePreviewFromSession(vehicle.id),
  );
  const previewBlobRef = useRef<string | null>(null);

  const vehicleLabel = `${vehicle.make} ${vehicle.model}`;
  const paywallVehicleLabel = formatPaywallVehicleLabel(
    vehicle.make,
    vehicle.model,
    vehicle.year,
  );
  const displayVehicle = {
    ...vehicle,
    silhouette_image_url: silhouetteStorageUrl,
  };
  const paywallVehicleHero = useMemo(
    () =>
      resolveVehicleHeroDisplay({
        vehicle: displayVehicle,
        tagUuid,
        vehicleImageOverride,
        previewFallbackUrl,
        demoMode: demoShowcase,
      }),
    [
      displayVehicle,
      tagUuid,
      vehicleImageOverride,
      previewFallbackUrl,
      demoShowcase,
    ],
  );
  const paywallModal = (
    <ProPaywallModal
      open={Boolean(paywallFeature)}
      feature={paywallFeature}
      variant={paywallVariant}
      triggerContext={paywallTriggerContext}
      vehicleHero={paywallVehicleHero}
      tagUuid={tagUuid}
      isOwner={isOwner}
      onClose={closePaywall}
    />
  );
  const hasSilhouette = Boolean(silhouetteStorageUrl?.trim());
  const wantsSilhouettePrompt =
    isOwner &&
    !hasSilhouette &&
    !demoShowcase &&
    !readSilhouetteSkipped(vehicle.id);

  function clearPromptTimers() {
    promptTimersRef.current.forEach((id) => window.clearTimeout(id));
    promptTimersRef.current = [];
  }

  function schedulePrompt(task: () => void, delayMs: number) {
    const id = window.setTimeout(task, delayMs);
    promptTimersRef.current.push(id);
  }

  function schedulePwaPrompt(delayMs = PWA_ALONE_DELAY_MS) {
    schedulePrompt(() => {
      setSilhouettePromptVisible(false);
      setDashboardPromptPhase("pwa");
    }, delayMs);
  }

  function scheduleSilhouettePrompt(delayMs = SILHOUETTE_PROMPT_DELAY_MS) {
    schedulePrompt(() => {
      setDashboardPromptPhase("silhouette");
      setSilhouettePromptVisible(true);
    }, delayMs);
  }

  function dismissSilhouettePrompt(persistSkip = false) {
    if (persistSkip) {
      persistSilhouetteSkipped(vehicle.id);
    }
    setSilhouettePromptVisible(false);
    if (firstRegistrationRef.current) {
      setDashboardPromptPhase("idle");
      return;
    }
    schedulePwaPrompt(PWA_AFTER_SILHOUETTE_MS);
  }

  function continuePostOnboardingPrompts() {
    if (wantsSilhouettePrompt) {
      scheduleSilhouettePrompt(SILHOUETTE_PROMPT_DELAY_MS);
      return;
    }
    if (!firstRegistrationRef.current) {
      schedulePwaPrompt(PWA_ALONE_DELAY_MS);
    }
  }

  function openShowcaseSharePromptIfEligible(): boolean {
    if (
      !isOwner ||
      demoShowcase ||
      hasDismissedShowcaseSharePrompt(vehicle.id)
    ) {
      return false;
    }
    setShowcaseSharePromptVisible(true);
    setDashboardPromptPhase("showcaseShare");
    return true;
  }

  function dismissShowcaseSharePrompt() {
    markShowcaseSharePromptDismissed(vehicle.id);
    setShowcaseSharePromptVisible(false);
    setDashboardPromptPhase("idle");
    continuePostOnboardingPrompts();
  }

  function closeSilhouetteEditor() {
    setShowSilhouetteEditor(false);
    setDashboardPromptPhase("idle");
  }

  function handleTourOpenChange(open: boolean) {
    setTourOpen(open);
    if (!open) {
      if (
        !silhouettePromptVisible &&
        !showcaseSharePromptVisible &&
        !showSilhouetteEditor
      ) {
        setDashboardPromptPhase("idle");
      }
      return;
    }
    clearPromptTimers();
    setDashboardPromptPhase("tour");
    setSilhouettePromptVisible(false);
    setShowcaseSharePromptVisible(false);
  }

  function handleTourSettled() {
    if (tourSettledHandledRef.current) return;
    tourSettledHandledRef.current = true;
    setDeferSilhouetteForTour(false);
    setForceTour(false);
    postTourSequenceHandledRef.current = true;
    clearPromptTimers();
    setDashboardPromptPhase("idle");

    if (!openShowcaseSharePromptIfEligible()) {
      continuePostOnboardingPrompts();
    }
  }

  /**
   * Sync storage path + proxy bust from server (e.g. re-upload on Profil page).
   * Path stays `{id}/silhouette.png` — use updated_at / session v for cache bust.
   */
  useEffect(() => {
    const serverUrl = vehicle.silhouette_image_url?.trim();
    if (!serverUrl) return;

    const bust = resolveSilhouetteCacheBust(
      vehicle.id,
      serverUrl,
      vehicle.updated_at,
    );
    writeSilhouetteToSession(vehicle.id, serverUrl, bust);
    const proxy = silhouetteDisplayUrl(vehicle.id, bust, {
      maxEdge: SILHOUETTE_DASHBOARD_THUMB_MAX_EDGE,
    });

    setSilhouetteStorageUrl((current) =>
      current === serverUrl ? current : serverUrl,
    );

    setVehicleImageOverride((current) => {
      if (current?.startsWith("blob:") || current?.startsWith("data:image/")) {
        return current;
      }
      const currentBust = silhouetteProxyCacheBust(current);
      if (currentBust === bust) return current;
      return proxy;
    });
  }, [vehicle.id, vehicle.silhouette_image_url, vehicle.updated_at]);

  useEffect(() => {
    return () => {
      if (previewBlobRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(previewBlobRef.current);
      }
    };
  }, []);

  function revokePreviewBlob() {
    if (previewBlobRef.current?.startsWith("blob:")) {
      URL.revokeObjectURL(previewBlobRef.current);
      previewBlobRef.current = null;
    }
  }

  function handleSilhouetteUploaded(result: SilhouetteUploadResult) {
    const displayBust =
      cacheBustFromSilhouetteUrl(result.displayUrl) ?? Date.now().toString();

    setSilhouetteStorageUrl(result.storageUrl);
    writeSilhouetteToSession(vehicle.id, result.storageUrl, displayBust);

    const previewDataUrl = result.previewDataUrl?.trim();
    if (previewDataUrl?.startsWith("data:image/")) {
      writeSilhouettePreviewToSession(vehicle.id, previewDataUrl);
      setPreviewFallbackUrl(previewDataUrl);
    }

    revokePreviewBlob();
    const preview = result.previewUrl?.trim();
    const immediateSrc =
      previewDataUrl?.startsWith("data:image/")
        ? previewDataUrl
        : preview?.startsWith("blob:")
          ? preview
          : result.displayUrl;

    if (preview?.startsWith("blob:")) {
      previewBlobRef.current = preview;
    }

    setVehicleImageOverride(immediateSrc);

    void prefetchSilhouetteImage(result.displayUrl).then((ready) => {
      if (!ready) return;
      setVehicleImageOverride((current) => {
        if (current !== immediateSrc && current !== preview) return current;
        return result.displayUrl;
      });
      clearSilhouettePreviewFromSession(vehicle.id);
      setPreviewFallbackUrl(null);
    });
  }

  function handleSilhouetteProxyLoad() {
    revokePreviewBlob();
    clearSilhouettePreviewFromSession(vehicle.id);
    setPreviewFallbackUrl(null);
  }

  useEffect(() => {
    const storage = silhouetteStorageUrl?.trim();
    if (!storage) return;
    const proxy = proxyUrlForStorage(
      vehicle.id,
      storage,
      vehicle.updated_at,
    );
    if (!proxy) return;

    void prefetchSilhouetteImage(proxy).then((ready) => {
      if (!ready) return;
      setVehicleImageOverride((value) => {
        if (value?.startsWith("blob:") || value?.startsWith("data:image/")) {
          return value;
        }
        const nextBust = silhouetteProxyCacheBust(proxy);
        const currentBust = silhouetteProxyCacheBust(value);
        if (nextBust && currentBust && currentBust === nextBust) return value;
        return proxy;
      });
    });
  }, [vehicle.id, silhouetteStorageUrl, vehicle.updated_at]);

  useEffect(() => {
    postTourSequenceHandledRef.current = false;
    tourSettledHandledRef.current = false;
  }, [vehicle.id]);

  useEffect(() => {
    if (startTour) {
      firstRegistrationRef.current = true;
    }
  }, [startTour]);

  useEffect(() => {
    if (
      paywallTakeoverActive ||
      Boolean(paywallFeature) ||
      mode !== "dashboard" ||
      !canWrite
    ) {
      clearPromptTimers();
      resetDashboardPromptOrchestrator();
      setSilhouettePromptVisible(false);
      return;
    }

    if (forceTour || deferSilhouetteForTour) {
      if (tourOpen) {
        setDashboardPromptPhase("tour");
      }
      return () => {
        clearPromptTimers();
      };
    }

    if (postTourSequenceHandledRef.current) {
      return undefined;
    }

    clearPromptTimers();
    schedulePrompt(() => {
      if (openShowcaseSharePromptIfEligible()) {
        return;
      }
      if (wantsSilhouettePrompt) {
        scheduleSilhouettePrompt(0);
        return;
      }
      if (!firstRegistrationRef.current) {
        schedulePwaPrompt(PWA_ALONE_DELAY_MS);
      }
    }, SHOWCASE_SHARE_PROMPT_DELAY_MS);

    return () => {
      clearPromptTimers();
      resetDashboardPromptOrchestrator();
    };
  }, [
    paywallTakeoverActive,
    Boolean(paywallFeature),
    mode,
    canWrite,
    forceTour,
    deferSilhouetteForTour,
    tourOpen,
    wantsSilhouettePrompt,
    vehicle.id,
    isOwner,
    demoShowcase,
  ]);

  useEffect(() => {
    if (
      paywallTakeoverActive ||
      !isOwner ||
      hasSilhouette ||
      demoShowcase ||
      deferSilhouetteForTour ||
      forceTour
    ) {
      setSilhouettePromptVisible(false);
    }
  }, [
    paywallTakeoverActive,
    isOwner,
    hasSilhouette,
    demoShowcase,
    deferSilhouetteForTour,
    forceTour,
  ]);

  if (!canWrite) {
    return null;
  }

  if (mode === "pick-scan" || (mode === "scanner" && !scanType)) {
    return (
      <>
        <ScanTypePicker
          vehicleLabel={vehicleLabel}
          backHref={dashboardBase}
          role={role}
          suggestedType={allowedInitial}
          freeInvoiceScanRemaining={
            membershipActive ? 0 : localFreeInvoiceScanRemaining
          }
          freeAbeScanRemaining={
            membershipActive ? 0 : localFreeAbeScanRemaining
          }
          onBack={() => {
            setScanType(null);
            setMode("dashboard");
          }}
          onSelect={handleScanTypeSelect}
        />
        {paywallModal}
      </>
    );
  }

  if (mode === "scanner" && scanType) {
    return (
      <>
        <InvoiceUploader
          vehicleId={vehicle.id}
          tagUuid={tagUuid}
          vehicleLabel={vehicleLabel}
          vehicleMake={vehicle.make}
          vehicleModel={vehicle.model}
          vehicleVin={vehicle.vin}
          existingDocuments={documents}
          backHref={dashboardBase}
          dashboardHomeHref={dashboardBase}
          vehicleSurfaceScope={vehicleSurfaceScope}
          backLabel="Dashboard"
          onBack={() => {
            setScanType(null);
            if (scanBackTarget === "dashboard") {
              setMode("dashboard");
              return;
            }
            setMode("pick-scan");
          }}
          scanType={scanType}
          dashboardQuickScan={scanBackTarget === "dashboard"}
          useFreeScanSaveRedirect={
            !membershipActive &&
            ((scanType != null &&
              isInvoiceFamilyScanType(scanType) &&
              localFreeInvoiceScanRemaining > 0) ||
              (scanType != null &&
                isComplimentaryAbeScanType(scanType) &&
                localFreeAbeScanRemaining > 0))
          }
        />
        {paywallModal}
      </>
    );
  }

  if (paywallTakeoverActive && paywallFeature) {
    return (
      <div className="min-h-dvh bg-[color:var(--vd-surface)]">{paywallModal}</div>
    );
  }

  return (
    <>
      {isOwner && accountDeletionGraceEndsAt ? (
        <AccountDeletionBanner graceEndsAt={accountDeletionGraceEndsAt} />
      ) : null}
      {weeklyRankMockRank != null && displayWeeklyRankAward ? (
        <ShowcaseWeeklyRankDashboardMockToast
          award={displayWeeklyRankAward}
          entdeckenHref={defaultEntdeckenHref}
        />
      ) : null}
      {isOwner && displayWeeklyRankAward && displayWeeklyRankEntdeckenHref ? (
        <div className="px-4 pt-2 sm:px-5">
          <ShowcaseWeeklyRankDashboardNotice
            award={displayWeeklyRankAward}
            entdeckenHref={displayWeeklyRankEntdeckenHref}
          />
        </div>
      ) : null}
      {isOwner && !demoShowcase ? (
        <LiveScanDashboardCard
          vehicleId={vehicle.id}
          upgradeHref={`${dashboardBase}/abo`}
        />
      ) : null}
      <TagDashboardView
        vehicle={displayVehicle}
        documents={documents}
        tagUuid={tagUuid}
        vehicleSurfaceScope={vehicleSurfaceScope}
        ownerName={ownerName}
        canScan={canWrite}
        isOwner={isOwner}
        isContributor={isContributor}
        showOperatorMinter={showOperatorMinter}
        cloudUnlocked={membershipActive}
        freeInvoiceScanRemaining={
          membershipActive ? 0 : localFreeInvoiceScanRemaining
        }
        freeAbeScanRemaining={
          membershipActive ? 0 : localFreeAbeScanRemaining
        }
        freeFuelScanRemaining={
          membershipActive ? 0 : localFreeFuelScanRemaining
        }
        onOpenScanner={handleOpenScanner}
        onOpenFuelScanner={handleOpenFuelScanner}
        hideScanFab={showSilhouetteEditor || Boolean(paywallFeature)}
        onLockedFeature={(feature, tileId) => {
          const goalOverride = tileId
            ? paywallGoalOverrideForDashboardTile(tileId)
            : undefined;
          openPaywall(
            feature,
            !membershipActive &&
              localFreeInvoiceScanRemaining <= 0 &&
              localFreeAbeScanRemaining <= 0
              ? "free_scan_exhausted"
              : "default",
            goalOverride ? { goalOverride } : undefined,
          );
        }}
        vehicleImageOverride={vehicleImageOverride}
        previewFallbackUrl={previewFallbackUrl}
        onSilhouetteProxyLoad={handleSilhouetteProxyLoad}
        showcaseSwipeUnreadLikes={showcaseSwipeUnreadLikes}
        showcaseSwipeTotalLikes={showcaseSwipeTotalLikes}
        showcaseSwipeWeeklyLikes={showcaseSwipeWeeklyLikes}
        operatingCostHint={operatingCostHint}
        buildPlannerHint={buildPlannerHint}
        showTagShopPromo={showTagShopPromo}
        tagShopUserId={tagShopUserId}
        tagShopUserEmail={tagShopUserEmail}
        timelineEvents={timelineEvents}
        productFeaturesBannerActive={
          mode === "dashboard" &&
          !showSilhouetteEditor &&
          !silhouettePromptVisible &&
          !showcaseSharePromptVisible &&
          !onboardingActive &&
          !tourOpen &&
          !Boolean(paywallFeature)
        }
      />
      {portalReady &&
      silhouettePromptVisible &&
      mode === "dashboard" &&
      !showSilhouetteEditor &&
      !showcaseSharePromptVisible
        ? createPortal(
            <div
              className="fixed inset-x-0 z-[60] mx-auto max-w-lg px-4 pt-2"
              style={{
                bottom: "max(1rem, env(safe-area-inset-bottom))",
              }}
            >
              <VehicleSilhouetteUpload
                className="shadow-[var(--vd-shadow-modal)]"
                vehicleId={vehicle.id}
                tagUuid={tagUuid}
                title="Bilder hinzufügen"
                description="Lade ein Foto deines Autos hoch. Es erscheint oben im Dashboard."
                onUploaded={(result) => {
                  handleSilhouetteUploaded(result);
                  dismissSilhouettePrompt(true);
                }}
                onSkip={() => dismissSilhouettePrompt(true)}
                onDismiss={() => dismissSilhouettePrompt(true)}
              />
            </div>,
            document.body,
          )
        : null}
      {portalReady && showcaseSharePromptVisible && mode === "dashboard"
        ? createPortal(
            <DashboardShowcaseSharePrompt
              open
              vehicle={vehicle}
              documents={documents}
              tagUuid={tagUuid}
              onDismiss={dismissShowcaseSharePrompt}
            />,
            document.body,
          )
        : null}
      {portalReady && showSilhouetteEditor
        ? createPortal(
            <div className="onboarding-scrim fixed inset-0 z-[60] flex items-end justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center">
              <button
                type="button"
                aria-label="Schließen"
                className="absolute inset-0 cursor-default"
                onClick={() => closeSilhouetteEditor()}
              />
              <div className="relative z-10 w-full max-w-lg">
                <VehicleSilhouetteUpload
                  vehicleId={vehicle.id}
                  tagUuid={tagUuid}
                  title="Fahrzeugfoto ändern"
                  description="Neues Foto aus Galerie oder Kamera. Es erscheint oben rechts in deinem Dashboard."
                  skipLabel="Schließen"
                  onDismiss={closeSilhouetteEditor}
                  onUploaded={(result) => {
                    handleSilhouetteUploaded(result);
                    closeSilhouetteEditor();
                  }}
                  onSkip={closeSilhouetteEditor}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
      <DashboardOnboardingTour
        enabled={
          mode === "dashboard" &&
          !showSilhouetteEditor &&
          !showcaseSharePromptVisible &&
          onboardingActive
        }
        role={isOwner ? "owner" : "contributor"}
        force={forceTour}
        primaryGoal={primaryGoal}
        onOpenChange={handleTourOpenChange}
        onSettled={handleTourSettled}
      />
      {paywallModal}
    </>
  );
}
