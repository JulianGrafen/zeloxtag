"use client";

import { useState, useTransition } from "react";

import { claimTag } from "@/actions/claim-tag";
import { createDigitalGarageVehicle } from "@/actions/create-digital-garage-vehicle";
import { stageDigitalGarageForOAuth } from "@/actions/stage-digital-garage-oauth";
import {
  OAuthDivider,
  OAuthProviderButtons,
} from "@/components/auth/oauth-provider-buttons";
import { ClaimProgressBar } from "@/components/tags/claim-progress-bar";
import {
  ClaimField,
  ClaimSelectField,
  ClaimSlideActions,
  ClaimYearPickerField,
} from "@/components/tags/claim/claim-form-fields";
import type { ClaimTransitionDirection } from "@/components/tags/claim/claim-motion";
import { ClaimIntroHero } from "@/components/tags/claim/ClaimIntroHero";
import { ClaimShell } from "@/components/tags/claim/ClaimShell";
import { ClaimStepTransition } from "@/components/tags/claim/ClaimStepTransition";
import { BuildPainPointOptionList } from "@/components/onboarding/build-pain-point-option-list";
import { PrimaryGoalOptionList } from "@/components/onboarding/primary-goal-option-list";
import {
  BUILD_PAIN_POINT_EMPATHY_LINE,
  writeBuildPainPoint,
  type ZeloxBuildPainPoint,
} from "@/lib/onboarding/build-pain-point";
import {
  writePrimaryGoal,
  type ZeloxPrimaryGoal,
} from "@/lib/onboarding/primary-goal";
import { AuthLegalConsentNotice } from "@/components/legal/auth-legal-consent-notice";
import { GarageDataTrustBanner } from "@/components/trust/garage-data-trust-banner";
import { ClaimTwinPreviewCard } from "@/components/tags/claim/ClaimTwinPreviewCard";
import { BuildPersonalityChipPicker } from "@/components/tags/claim/BuildPersonalityChipPicker";
import {
  ClaimEngineSoundPicker,
  type ClaimEngineSoundSelection,
} from "@/components/tags/claim/ClaimEngineSoundPicker";
import { ClaimVehiclePhotoPicker } from "@/components/tags/claim/ClaimVehiclePhotoPicker";
import {
  flushPendingOnboardingEngineSound,
  storePendingOnboardingEngineSound,
} from "@/lib/onboarding/pending-onboarding-engine-sound";
import { ClaimWizardPanel } from "@/components/tags/claim/ClaimWizardPanel";
import { OnboardingStepFooter } from "@/components/onboarding/onboarding-step-footer";
import {
  getOnboardingStep,
  onboardingFieldLabel,
} from "@/config/onboarding-steps.config";
import {
  clearOnboardingVehiclePhotoSkipped,
  clearPendingOnboardingVehiclePhoto,
  markOnboardingVehiclePhotoSkipped,
  storePendingOnboardingVehiclePhoto,
} from "@/lib/onboarding/pending-onboarding-vehicle-photo";
import { writeSilhouettePreviewToSession } from "@/lib/vehicles/silhouette-preview-session";
import { uploadVehiclePhotoClient } from "@/lib/vehicles/upload-vehicle-photo-client";
import type { BuildPersonalityChipId } from "@/lib/vehicles/build-personality-chips";
import { DEFAULT_OIL_INTERVAL_KM, DEFAULT_OIL_INTERVAL_MONTHS } from "@/lib/documents/oil-changes";
import {
  claimWizardPreviousStep,
  claimWizardStepIndex,
  claimWizardTotalSteps,
  type ClaimWizardFlowOptions,
  type ClaimWizardStep,
} from "@/lib/tags/claim-flow-steps";
import {
  VEHICLE_DRIVETRAIN_TYPES,
  VEHICLE_FUEL_TYPES,
  isAccelSecondsInputDraft,
} from "@/lib/vehicles/tech-specs";

interface ClaimFlowProps {
  variant?: "tag" | "digital";
  tagUuid?: string;
  isAuthenticated?: boolean;
  userEmail?: string | null;
  /** When set, the profile-name step is skipped (dashboard greeting uses this). */
  initialDisplayName?: string | null;
}

export function ClaimFlow({
  variant = "tag",
  tagUuid,
  isAuthenticated = false,
  userEmail = null,
  initialDisplayName = null,
}: ClaimFlowProps) {
  const isDigital = variant === "digital";
  const [step, setStep] = useState<ClaimWizardStep>("intro");
  const [transitionDirection, setTransitionDirection] =
    useState<ClaimTransitionDirection>("forward");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  /** Baujahr explicitly deferred („später ergänzen“) → submitted as null. */
  const [yearSkipped, setYearSkipped] = useState(false);
  const [vin, setVin] = useState("");
  const [powerPs, setPowerPs] = useState("");
  const [torqueNm, setTorqueNm] = useState("");
  const [displacementCc, setDisplacementCc] = useState("");
  const [accel0To100Sec, setAccel0To100Sec] = useState("");
  const [accel100To200Sec, setAccel100To200Sec] = useState("");
  const [vmaxKmh, setVmaxKmh] = useState("");
  const [drivetrain, setDrivetrain] = useState("");
  const [fuelType, setFuelType] = useState("");
  // Defaults only — the interval is no longer asked in onboarding.
  const oilChangeIntervalKm = String(DEFAULT_OIL_INTERVAL_KM);
  const oilChangeIntervalMonths = String(DEFAULT_OIL_INTERVAL_MONTHS);
  const [name, setName] = useState(() => initialDisplayName?.trim() ?? "");
  const [email, setEmail] = useState(userEmail ?? "");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [buildPainPoint, setBuildPainPoint] =
    useState<ZeloxBuildPainPoint | null>(null);
  const [painPointAcknowledged, setPainPointAcknowledged] = useState(false);
  const [primaryGoal, setPrimaryGoal] = useState<ZeloxPrimaryGoal | null>(
    null,
  );
  const [buildPersonalityTags, setBuildPersonalityTags] = useState<
    BuildPersonalityChipId[]
  >([]);
  const [vehiclePhotoFile, setVehiclePhotoFile] = useState<File | null>(null);
  const [vehiclePhotoPreview, setVehiclePhotoPreview] = useState<string | null>(
    null,
  );
  const [vehiclePhotoSkipped, setVehiclePhotoSkipped] = useState(false);
  const [engineSound, setEngineSound] =
    useState<ClaimEngineSoundSelection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const needsAccount = !isAuthenticated;
  /** Digital garage / register: always collect display name for dashboard greeting. */
  const includeProfileName = isDigital
    ? true
    : !initialDisplayName?.trim();
  const flowOptions: ClaimWizardFlowOptions = {
    needsAccount,
    includeProfileName,
  };

  function stepKicker(currentStep: ClaimWizardStep): string {
    const index = claimWizardStepIndex(currentStep, flowOptions);
    const total = claimWizardTotalSteps(flowOptions);
    return `Schritt ${index} von ${total}`;
  }

  function continueAfterPreferences() {
    if (includeProfileName) {
      advance("profileName");
      return;
    }
    if (needsAccount) {
      advance("account");
      return;
    }
    submitClaim();
  }

  function continueAfterProfileName() {
    if (needsAccount) {
      advance("account");
      return;
    }
    submitClaim();
  }

  function advance(next: ClaimWizardStep) {
    setTransitionDirection("forward");
    setError(null);
    setInfo(null);
    setStep(next);
  }

  function goBack() {
    setTransitionDirection("back");
    setError(null);
    setInfo(null);
    const previous = claimWizardPreviousStep(step, flowOptions);
    if (previous === "painPoint") {
      setPainPointAcknowledged(false);
    }
    setStep(previous);
  }

  function skipPainPoint() {
    setBuildPainPoint(null);
    advance("makeModel");
  }

  function skipVehiclePhoto() {
    setVehiclePhotoFile(null);
    setVehiclePhotoPreview(null);
    setEngineSound(null);
    setVehiclePhotoSkipped(true);
    advance("power");
  }

  function skipPower() {
    setPowerPs("");
    setTorqueNm("");
    setDisplacementCc("");
    setAccel0To100Sec("");
    setAccel100To200Sec("");
    setVmaxKmh("");
    setDrivetrain("");
    setFuelType("");
    advance("buildPersonality");
  }

  function skipBuildPersonality() {
    setBuildPersonalityTags([]);
    advance("preferences");
  }

  function skipPreferences() {
    setPrimaryGoal(null);
    setError(null);
    continueAfterPreferences();
  }

  function selectBuildPainPoint(pain: ZeloxBuildPainPoint) {
    setBuildPainPoint(pain);
    writeBuildPainPoint(pain);
    setPainPointAcknowledged(true);
    setError(null);
  }

  function validateMakeModel(): string | null {
    if (!make.trim()) return "Marke ist erforderlich.";
    if (!model.trim()) return "Modell ist erforderlich.";
    return null;
  }

  function validateYear(): string | null {
    const parsedYear = Number.parseInt(year, 10);
    if (
      !yearSkipped &&
      (!Number.isFinite(parsedYear) || parsedYear < 1900 || parsedYear > 2100)
    ) {
      return "Baujahr muss zwischen 1900 und 2100 liegen.";
    }
    const trimmedVin = vin.trim();
    if (trimmedVin && (trimmedVin.length < 5 || trimmedVin.length > 32)) {
      return "VIN muss zwischen 5 und 32 Zeichen liegen.";
    }
    return null;
  }

  function validateVehicle(): string | null {
    return validateMakeModel() ?? validateYear();
  }

  function validateProfileName(): string | null {
    if (!includeProfileName) return null;
    if (!name.trim()) {
      return "Bitte deinen Namen eingeben.";
    }
    if (name.trim().length < 2) {
      return "Name muss mindestens 2 Zeichen haben.";
    }
    return null;
  }

  function validateAccount(): string | null {
    if (!email.trim() || !email.includes("@")) {
      return "Gültige E-Mail erforderlich.";
    }
    if (password.length < 10) {
      return "Passwort muss mindestens 10 Zeichen haben.";
    }
    if (password !== passwordConfirm) {
      return "Passwörter stimmen nicht überein.";
    }
    return null;
  }

  const techSpecsPayload = {
    powerPs: powerPs.trim() || undefined,
    torqueNm: torqueNm.trim() || undefined,
    displacementCc: displacementCc.trim() || undefined,
    accel0To100Sec: accel0To100Sec.trim() || undefined,
    accel100To200Sec: accel100To200Sec.trim() || undefined,
    vmaxKmh: vmaxKmh.trim() || undefined,
    drivetrain: drivetrain.trim() || undefined,
    fuelType: fuelType.trim() || undefined,
    oilChangeIntervalKm,
    oilChangeIntervalMonths,
    buildPersonalityTags:
      buildPersonalityTags.length > 0 ? buildPersonalityTags : undefined,
  };

  /** Empty string = skipped → server stores `null`. */
  const submittedYear = yearSkipped ? "" : year;

  const ownerNamePayload = name.trim()
    ? { name: name.trim() }
    : {};

  const accountPayload = needsAccount
    ? {
        email: email.trim(),
        password,
        ...ownerNamePayload,
      }
    : ownerNamePayload;

  async function applyOnboardingVehiclePhoto(
    vehicleId: string,
    linkedTagUuid?: string,
  ) {
    if (engineSound) {
      // Staged first so a failed upload is retried from the dashboard.
      await stageEngineSound();
      await flushPendingOnboardingEngineSound({
        vehicleId,
        tagUuid: linkedTagUuid,
      });
    }
    if (vehiclePhotoFile) {
      try {
        const uploaded = await uploadVehiclePhotoClient({
          vehicleId,
          tagUuid: linkedTagUuid,
          file: vehiclePhotoFile,
        });
        if (uploaded.previewDataUrl?.startsWith("data:image/")) {
          writeSilhouettePreviewToSession(vehicleId, uploaded.previewDataUrl);
        }
        clearPendingOnboardingVehiclePhoto();
        clearOnboardingVehiclePhotoSkipped();
      } catch {
        await storePendingOnboardingVehiclePhoto(vehiclePhotoFile);
      }
      return;
    }
    if (vehiclePhotoSkipped) {
      markOnboardingVehiclePhotoSkipped();
    }
  }

  async function persistPhotoForDeferredSignup() {
    await stageEngineSound();
    if (vehiclePhotoFile) {
      await storePendingOnboardingVehiclePhoto(vehiclePhotoFile);
      return;
    }
    if (vehiclePhotoSkipped) {
      markOnboardingVehiclePhotoSkipped();
    }
  }

  async function stageEngineSound() {
    if (!engineSound) return;
    await storePendingOnboardingEngineSound(
      engineSound.file,
      engineSound.durationSeconds,
    );
  }

  function garageVehicleStagePayload() {
    return {
      make,
      model,
      year: submittedYear,
      vin: vin.trim() || undefined,
      techSpecs: techSpecsPayload,
      name: name.trim() || undefined,
    };
  }

  async function prepareDigitalGarageOAuth(): Promise<boolean> {
    setError(null);
    setInfo(null);

    const vehicleError = validateVehicle();
    if (vehicleError) {
      setError(vehicleError);
      setStep("makeModel");
      return false;
    }

    const profileError = validateProfileName();
    if (profileError) {
      setError(profileError);
      if (includeProfileName) {
        setStep("profileName");
      }
      return false;
    }

    await persistPhotoForDeferredSignup();

    const staged = await stageDigitalGarageForOAuth(garageVehicleStagePayload());
    if (staged.status === "error") {
      setError(staged.message);
      return false;
    }
    return true;
  }

  function submitClaim() {
    setError(null);
    setInfo(null);

    const vehicleError = validateVehicle();
    if (vehicleError) {
      setError(vehicleError);
      setStep("makeModel");
      return;
    }

    const profileError = validateProfileName();
    if (profileError) {
      setError(profileError);
      if (includeProfileName) {
        setStep("profileName");
      }
      return;
    }

    if (needsAccount) {
      const accountError = validateAccount();
      if (accountError) {
        setError(accountError);
        setStep("account");
        return;
      }
    }

    if (!isDigital && !tagUuid?.trim()) {
      setError("Tag-UUID fehlt.");
      return;
    }

    startTransition(async () => {
      try {
        const vehicleInput = {
          make,
          model,
          year: submittedYear,
          vin: vin.trim() || undefined,
          techSpecs: techSpecsPayload,
          ...accountPayload,
        };

        const result = isDigital
          ? await createDigitalGarageVehicle(vehicleInput)
          : await claimTag({ tagUuid: tagUuid!, ...vehicleInput });

        if (result.status === "error") {
          setError(result.message);
          return;
        }

        if (result.status === "confirm_email") {
          await persistPhotoForDeferredSignup();
          setInfo(result.message);
          return;
        }

        if (result.status !== "continue" || !("href" in result) || !result.href) {
          setError("Weiterleitung fehlgeschlagen.");
          return;
        }

        const vehicleId =
          typeof result.vehicleId === "string" ? result.vehicleId : null;
        if (vehicleId) {
          await applyOnboardingVehiclePhoto(
            vehicleId,
            isDigital ? undefined : tagUuid,
          );
        }

        window.location.replace(result.href);
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Weiterleitung fehlgeschlagen.",
        );
      }
    });
  }

  const finishLabel = isDigital
    ? pending
      ? "Wird angelegt…"
      : "Zu deinem Build"
    : pending
      ? "Verknüpfen…"
      : "Tag aktivieren";

  const showPainPointEmpathy = step === "painPoint" && painPointAcknowledged;
  const showWizardChrome = step !== "intro" && !showPainPointEmpathy;

  return (
    <ClaimShell
      intro={step === "intro"}
      centered={showPainPointEmpathy}
    >
      {showWizardChrome ? (
        <ClaimProgressBar step={step} flowOptions={flowOptions} />
      ) : null}

      {showWizardChrome ? (
        <ClaimTwinPreviewCard
          make={make}
          model={model}
          year={year}
          powerPs={powerPs}
          torqueNm={torqueNm}
          displacementCc={displacementCc}
          accel0To100Sec={accel0To100Sec}
          accel100To200Sec={accel100To200Sec}
          vmaxKmh={vmaxKmh}
          drivetrain={drivetrain}
          fuelType={fuelType}
          personalityTags={buildPersonalityTags}
          photoPreviewUrl={vehiclePhotoPreview}
        />
      ) : null}

      <ClaimStepTransition step={step} direction={transitionDirection}>
        {step === "intro" ? (
          <ClaimIntroHero
            variant={variant}
            tagUuid={tagUuid}
            needsAccount={needsAccount}
            isAuthenticated={isAuthenticated}
            userEmail={userEmail}
            onStart={() => advance("painPoint")}
          />
        ) : null}

        {step === "painPoint" && painPointAcknowledged ? (
          <form
            className="claim-panel claim-panel-elevated grid w-full gap-5 p-5 sm:p-6"
            onSubmit={(event) => {
              event.preventDefault();
              advance("makeModel");
            }}
          >
            <p
              className="text-center text-[1.05rem] font-medium leading-relaxed text-[color:var(--vd-text)] sm:text-[1.1rem]"
              role="status"
            >
              {BUILD_PAIN_POINT_EMPATHY_LINE}
            </p>
            <ClaimSlideActions
              error={error}
              pending={pending}
              onBack={goBack}
              submitLabel="Weiter"
              submitIcon="next"
              showBack
            />
          </form>
        ) : null}

        {step === "painPoint" && !painPointAcknowledged ? (
          <ClaimWizardPanel
            kicker={stepKicker("painPoint")}
            title="Was nervt dich an deinem bisherigen Build am meisten?"
            copy=""
          >
            <div className="mt-6 grid w-full gap-4">
              <BuildPainPointOptionList
                selected={buildPainPoint}
                onSelect={selectBuildPainPoint}
              />
              <button
                type="button"
                className="claim-back w-full"
                onClick={goBack}
                disabled={pending}
              >
                Zurück
              </button>
              <button
                type="button"
                className="claim-skip"
                onClick={skipPainPoint}
                disabled={pending}
              >
                {getOnboardingStep("painPoint").skipLabel}
              </button>
            </div>
          </ClaimWizardPanel>
        ) : null}

        {step === "makeModel" ? (
          <ClaimWizardPanel
            kicker={stepKicker("makeModel")}
            title="Dein Fahrzeug"
            copy="Steht gleich auf deiner Quartett-Karte."
          >
            <form
              className="mt-6 grid w-full gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                const validationError = validateMakeModel() ?? validateYear();
                if (validationError) {
                  setError(validationError);
                  return;
                }
                advance("vehiclePhoto");
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <ClaimField
                  id="claim-make"
                  label="Marke"
                  value={make}
                  onChange={setMake}
                  placeholder="BMW"
                  required
                />
                <ClaimField
                  id="claim-model"
                  label="Modell"
                  value={model}
                  onChange={setModel}
                  placeholder="M3"
                  required
                />
              </div>
              {yearSkipped ? (
                <div className="grid gap-1.5">
                  <p className="claim-section-label">
                    {onboardingFieldLabel("year")}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Wird später ergänzt.{" "}
                    <button
                      type="button"
                      className="claim-skip inline p-0"
                      onClick={() => setYearSkipped(false)}
                    >
                      Doch angeben
                    </button>
                  </p>
                </div>
              ) : (
                <div className="grid gap-1">
                  <ClaimYearPickerField
                    id="claim-year"
                    label={onboardingFieldLabel("year")}
                    value={year}
                    onChange={setYear}
                  />
                  <button
                    type="button"
                    className="claim-skip"
                    onClick={() => setYearSkipped(true)}
                  >
                    Baujahr später ergänzen
                  </button>
                </div>
              )}
              <ClaimField
                id="claim-vin"
                label={onboardingFieldLabel("vin")}
                value={vin}
                onChange={setVin}
                placeholder="Fahrgestellnummer"
              />
              <OnboardingStepFooter
                stepId="makeModel"
                error={error}
                pending={pending}
                onBack={goBack}
              />
            </form>
          </ClaimWizardPanel>
        ) : null}

        {step === "vehiclePhoto" ? (
          <ClaimWizardPanel
            kicker={stepKicker("vehiclePhoto")}
            title="Look & Sound"
            copy="Foto und Motorsound für deinen Showcase."
          >
            <form
              className="mt-6 grid w-full gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                setVehiclePhotoSkipped(!vehiclePhotoFile);
                advance("power");
              }}
            >
              <div className="grid gap-2">
                <p className="claim-section-label">Fahrzeugfoto</p>
                <ClaimVehiclePhotoPicker
                  previewUrl={vehiclePhotoPreview}
                  onPreviewChange={setVehiclePhotoPreview}
                  onFileChange={(file) => {
                    setVehiclePhotoFile(file);
                    if (file) setVehiclePhotoSkipped(false);
                  }}
                  disabled={pending}
                />
              </div>
              <div className="grid gap-2">
                <p className="claim-section-label">Soundcheck</p>
                <ClaimEngineSoundPicker
                  value={engineSound}
                  onChange={setEngineSound}
                  disabled={pending}
                />
              </div>
              <OnboardingStepFooter
                stepId="vehiclePhoto"
                error={error}
                pending={pending}
                onBack={goBack}
                onSkip={skipVehiclePhoto}
              />
            </form>
          </ClaimWizardPanel>
        ) : null}

        {step === "power" ? (
          <ClaimWizardPanel
            kicker={stepKicker("power")}
            title="Leistung & Antrieb"
            copy="Die Karte oben füllt sich live."
          >
            <form
              className="mt-6 grid w-full gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                advance("buildPersonality");
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <ClaimField
                  id="claim-power-ps"
                  label="PS"
                  value={powerPs}
                  onChange={setPowerPs}
                  inputMode="numeric"
                  placeholder="431"
                />
                <ClaimField
                  id="claim-torque-nm"
                  label="Nm"
                  value={torqueNm}
                  onChange={setTorqueNm}
                  inputMode="numeric"
                  placeholder="550"
                />
                <ClaimField
                  id="claim-accel-0-100"
                  label="0–100 (s)"
                  value={accel0To100Sec}
                  onChange={(value) => {
                    if (isAccelSecondsInputDraft(value)) {
                      setAccel0To100Sec(value);
                    }
                  }}
                  inputMode="decimal"
                  placeholder="4,1"
                />
                <ClaimField
                  id="claim-vmax-kmh"
                  label="V-Max (km/h)"
                  value={vmaxKmh}
                  onChange={setVmaxKmh}
                  inputMode="numeric"
                  placeholder="250"
                />
                <ClaimSelectField
                  id="claim-drivetrain"
                  label="Antrieb"
                  value={drivetrain}
                  onChange={setDrivetrain}
                  options={VEHICLE_DRIVETRAIN_TYPES}
                />
                <ClaimSelectField
                  id="claim-fuel-type"
                  label="Kraftstoff"
                  value={fuelType}
                  onChange={setFuelType}
                  options={VEHICLE_FUEL_TYPES}
                />
              </div>
              <details className="claim-more">
                <summary>Mehr Werte (Hubraum, 100–200 km/h)</summary>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <ClaimField
                    id="claim-displacement"
                    label="Hubraum (ccm)"
                    value={displacementCc}
                    onChange={setDisplacementCc}
                    inputMode="numeric"
                    placeholder="2979"
                  />
                  <ClaimField
                    id="claim-accel-100-200"
                    label="100–200 (s)"
                    value={accel100To200Sec}
                    onChange={(value) => {
                      if (isAccelSecondsInputDraft(value)) {
                        setAccel100To200Sec(value);
                      }
                    }}
                    inputMode="decimal"
                    placeholder="12,4"
                  />
                </div>
              </details>
              <OnboardingStepFooter
                stepId="power"
                error={error}
                pending={pending}
                onBack={goBack}
                onSkip={skipPower}
              />
            </form>
          </ClaimWizardPanel>
        ) : null}

        {step === "buildPersonality" ? (
          <ClaimWizardPanel
            kicker={stepKicker("buildPersonality")}
            title="Wie würdest du deinen Build nennen?"
            copy="Bis zu fünf. Erscheinen im Showcase."
          >
            <form
              className="mt-6 grid w-full gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                advance("preferences");
              }}
            >
              <BuildPersonalityChipPicker
                selected={buildPersonalityTags}
                onChange={setBuildPersonalityTags}
              />
              <OnboardingStepFooter
                stepId="buildPersonality"
                error={error}
                pending={pending}
                onBack={goBack}
                onSkip={skipBuildPersonality}
              />
            </form>
          </ClaimWizardPanel>
        ) : null}

        {step === "preferences" ? (
          <ClaimWizardPanel
            kicker={stepKicker("preferences")}
            title="Was ist dir am wichtigsten?"
            copy="Danach richten wir dein Dashboard aus."
          >
            <form
              className="mt-6 grid w-full gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                if (!primaryGoal) {
                  setError("Bitte eine Option wählen.");
                  return;
                }
                writePrimaryGoal(primaryGoal);
                continueAfterPreferences();
              }}
            >
              <PrimaryGoalOptionList
                selected={primaryGoal}
                onSelect={setPrimaryGoal}
              />
              <OnboardingStepFooter
                stepId="preferences"
                error={error}
                pending={pending}
                onBack={goBack}
                onSkip={skipPreferences}
                submitLabel={
                  includeProfileName || needsAccount
                    ? "Weiter"
                    : finishLabel
                }
                submitIcon={
                  includeProfileName || needsAccount ? "next" : "check"
                }
              />
            </form>
          </ClaimWizardPanel>
        ) : null}

        {step === "profileName" ? (
          <ClaimWizardPanel
            kicker={stepKicker("profileName")}
            title="Wie sollen wir dich nennen?"
            copy="Dein Vorname erscheint im Dashboard — z. B. „Max' Supra“."
          >
            <form
              className="mt-6 grid w-full gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                const validationError = validateProfileName();
                if (validationError) {
                  setError(validationError);
                  return;
                }
                continueAfterProfileName();
              }}
            >
              <ClaimField
                id="claim-profile-name"
                label="Name"
                value={name}
                onChange={setName}
                placeholder="Max"
                required
                autoComplete="name"
              />
              <ClaimSlideActions
                error={error}
                pending={pending}
                onBack={goBack}
                submitLabel={needsAccount ? "Weiter zum Konto" : finishLabel}
                submitIcon={needsAccount ? "next" : "check"}
                showBack
              />
            </form>
          </ClaimWizardPanel>
        ) : null}

        {step === "account" ? (
          <ClaimWizardPanel
            kicker="Fast geschafft"
            title="Konto anlegen"
            copy="Du gehörst gleich zur Community von Zelox Tag. Damit bleiben Fahrzeug und Dokumente sicher mit dir verknüpft."
          >
            <form
              className="mt-6 grid w-full gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                submitClaim();
              }}
            >
              {isDigital ? <AuthLegalConsentNotice variant="claim" /> : null}

              <ClaimField
                id="claim-account-email"
                label="E-Mail"
                value={email}
                onChange={setEmail}
                type="email"
                inputMode="email"
                placeholder="du@beispiel.de"
                required
                autoComplete="email"
              />
              <ClaimField
                id="claim-account-password"
                label="Passwort"
                value={password}
                onChange={setPassword}
                type="password"
                placeholder="Mindestens 10 Zeichen"
                required
                autoComplete="new-password"
              />
              <ClaimField
                id="claim-account-password-confirm"
                label="Passwort bestätigen"
                value={passwordConfirm}
                onChange={setPasswordConfirm}
                type="password"
                placeholder="Passwort wiederholen"
                required
                autoComplete="new-password"
              />

              {error ? (
                <p role="alert" className="vd-alert-error">
                  {error}
                </p>
              ) : null}
              {info ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {info}
                </p>
              ) : null}

              {isDigital ? <GarageDataTrustBanner /> : null}

              <ClaimSlideActions
                error={null}
                pending={pending}
                onBack={goBack}
                submitLabel={
                  pending
                    ? "Konto wird angelegt…"
                    : isDigital
                      ? "Konto anlegen & zu deinem Build"
                      : "Konto anlegen & starten"
                }
                submitIcon="check"
                showBack
              />

              {isDigital ? (
                <>
                  <OAuthDivider className="mt-2" />
                  <OAuthProviderButtons
                    nextPath="/auth/continue"
                    disabled={pending}
                    beforeRedirect={prepareDigitalGarageOAuth}
                  />
                </>
              ) : null}
            </form>
          </ClaimWizardPanel>
        ) : null}
      </ClaimStepTransition>
    </ClaimShell>
  );
}
