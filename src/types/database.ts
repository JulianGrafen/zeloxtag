/**
 * ZeloxTag Supabase database typings.
 * Keep in sync with `supabase/migrations/`.
 *
 * Note: Interfaces use `type` aliases (not `interface`) so Row shapes remain
 * assignable to postgrest-js `Record<string, unknown>` constraints.
 */

import type { ApprovalFields } from "@/lib/documents/approval-fields";
import type { TimelineEventCategory } from "@/lib/validations/timelineSchema";
import type { ShowcaseBuildDna } from "@/lib/showcase/build-dna-schema";
import type { VehicleTechSpecs } from "@/lib/vehicles/tech-specs";

export type TagStatus = "unclaimed" | "active";

export type DocumentType = "abe" | "invoice" | "tuev" | "other";

export type { ApprovalFields };
export type { VehicleTechSpecs };
export type { TimelineEventCategory };

export type OperatingCostCategory = "fuel" | "insurance" | "tax" | "other";

export type OperatingCostBillingPeriod = "once" | "monthly" | "yearly";

export type PlannedModStatus = "draft" | "active" | "completed" | "archived";

export type PlannedModSourceKind = "link" | "image" | "text" | "manual";

export type BuildTodoStatus = "pending" | "done";

/** Smart build planner row (`00077_planned_mods_build_todos`). */
export type PlannedMod = {
  id: string;
  vehicle_id: string;
  user_id: string;
  status: PlannedModStatus;
  title: string;
  manufacturer: string | null;
  category: string | null;
  planned_price_eur: number | null;
  source_url: string | null;
  source_kind: PlannedModSourceKind;
  source_payload: Record<string, unknown> | null;
  ai_model: string | null;
  document_id: string | null;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type BuildTodo = {
  id: string;
  planned_mod_id: string;
  vehicle_id: string;
  user_id: string;
  title: string;
  status: BuildTodoStatus;
  is_ai_generated: boolean;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Owner-entered running costs (`00072_vehicle_operating_costs`). */
export type VehicleOperatingCost = {
  id: string;
  vehicle_id: string;
  user_id: string;
  category: OperatingCostCategory;
  amount_eur: number;
  occurred_on: string;
  billing_period: OperatingCostBillingPeriod;
  note: string | null;
  fuel_liters: number | null;
  odometer_km: number | null;
  created_at: string;
  updated_at: string;
};

/** Digital service book row (`00096_service_records`). */
export type ServiceRecordCategory =
  | "oil_change"
  | "brakes_front"
  | "brakes_rear"
  | "spark_plugs"
  | "transmission_fluid"
  | "brake_fluid"
  | "cabin_filter"
  | "air_filter"
  | "timing_belt"
  | "inspection"
  | "tuev"
  | "custom";

export type ServiceRecordRow = {
  id: string;
  vehicle_id: string;
  category: ServiceRecordCategory;
  title: string;
  service_date: string;
  mileage_km: number;
  performed_by: string | null;
  notes: string | null;
  invoice_document_id: string | null;
  next_interval_mileage_km: number | null;
  next_interval_date: string | null;
  show_on_public_showcase: boolean;
  created_at: string;
  updated_at: string;
};

/** Mileage-ordered Service Timeline row (`00029_vehicle_events`). */
export type VehicleEvent = {
  id: string;
  vehicle_id: string;
  mileage: number;
  date: string;
  category: TimelineEventCategory;
  title: string;
  description: string | null;
  cost: number | null;
  document_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Optional OCR classification (app-level; not a DB column in 00001). */
export type InvoiceCategory = "tuning" | "service" | "repair" | "inspection";

export type Vehicle = {
  id: string;
  user_id: string;
  make: string;
  model: string;
  year: number | null;
  vin: string | null;
  /** Antrieb / Fahrwerk — see migration 00024. */
  tech_specs: VehicleTechSpecs | Record<string, unknown> | null;
  /** Transparent side-profile PNG URL — see migration 00023. */
  silhouette_image_url: string | null;
  /** Optional public engine soundcheck — storage path, migration 00056. */
  sound_url: string | null;
  /** Spatial scene layer paths — migration 00060. */
  spatial_scene?: Record<string, unknown> | null;
  /** Public showcase at meets / share links — migration 00030. */
  is_public: boolean;
  /** Hide prices on public profile (default true). */
  hide_financials: boolean;
  /** Share token for `/v/{public_slug}`. */
  public_slug: string | null;
  /** Appear in authenticated build-swipe deck when public — migration 00067. */
  showcase_swipe_opt_in: boolean;
  /** Public Build Story timeline — migration 00079. */
  is_story_public: boolean;
  /** Unguessable token for `/expose/{token}` — migration 00037. */
  expose_token: string | null;
  /** When true, the token-gated sales exposé is publicly readable. */
  is_expose_active: boolean;
  /** Cached Build DNA for public showcase — migration 00063. */
  showcase_build_dna: ShowcaseBuildDna | Record<string, unknown> | null;
  showcase_build_dna_fingerprint: string | null;
  showcase_build_dna_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Tag = {
  id: string;
  uuid: string;
  vehicle_id: string | null;
  status: TagStatus;
  created_at: string;
  updated_at: string;
};

export type ShowcaseSwipeDecision = "like" | "pass";

export type ShowcaseSwipe = {
  id: string;
  swiper_user_id: string;
  vehicle_id: string;
  decision: ShowcaseSwipeDecision;
  calendar_week_start: string;
  created_at: string;
};

export type VehicleShowcaseLikeInbox = {
  user_id: string;
  vehicle_id: string;
  last_seen_at: string;
};

export type ShowcaseWeeklyRankAwardRow = {
  id: string;
  user_id: string;
  vehicle_id: string;
  week_key: string;
  rank: number;
  weekly_likes: number;
  created_at: string;
  seen_at: string | null;
};

export type MembershipStatus = "pending" | "active" | "past_due" | "canceled";

/** Paid Cloud Abo, synced from Stripe (`00038_memberships` + `00041_stripe_memberships`). */
export type Membership = {
  id: string;
  user_id: string | null;
  email: string;
  shopify_customer_id: string | null;
  shopify_order_id: string | null;
  shopify_order_name: string | null;
  shopify_order_number: string | null;
  shopify_order_token: string | null;
  shopify_product_id: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  /** Authoritative billing source — migration 00043, 00095. */
  billing_provider: "stripe" | "shopify" | "revenuecat" | null;
  revenuecat_app_user_id: string | null;
  revenuecat_product_id: string | null;
  status: MembershipStatus;
  current_period_end: string | null;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  paid_at: string | null;
  canceled_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DocumentLineItem = {
  label: string;
  amount: number;
  /** Owner opt-in for this position on the public showcase. */
  showOnPublicShowcase?: boolean;
};

/** ABE technical dimension / Maßangabe. */
export type DocumentTechnicalSpec = {
  label: string;
  value: string;
};

export type VehicleContributorRole = "schrauber";
export type VehicleContributorStatus = "invited" | "active" | "revoked";

export type VehicleContributor = {
  id: string;
  vehicle_id: string;
  user_id: string | null;
  role: VehicleContributorRole;
  status: VehicleContributorStatus;
  invite_token: string;
  label: string | null;
  invited_by: string;
  /** When false, Schrauber only sees own uploads (scan-only). */
  can_read_history: boolean;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  expires_at: string | null;
};

/** Hashed MFA recovery codes (service-role only; see migration 00020). */
export type MfaRecoveryCode = {
  id: string;
  user_id: string;
  code_hash: string;
  created_at: string;
  used_at: string | null;
};

/** Shared ABE Auflagen code dictionary (`00032_abe_auflagen_kuerzel`). */
export type AbeAuflagenKuerzel = {
  kuerzel: string;
  text: string;
  source: "seed" | "learned" | "manual";
  learned_by: string | null;
  image_path: string | null;
  created_at: string;
  updated_at: string;
};

/** Per-Auflage snippet stored on ABE documents (text + optional scan crop). */
export type AbeAuflagenSnippet = {
  code: string;
  text: string;
  imageUrl?: string | null;
};

export type Document = {
  id: string;
  vehicle_id: string;
  /** Owner; kept in sync with vehicles.user_id (see migration 00012). */
  user_id: string;
  /** Uploader (owner or Schrauber); see migration 00017. */
  created_by: string | null;
  title: string;
  type: DocumentType;
  file_url: string;
  /** Workshop name for invoices; optional Bauteil for ABE. */
  vendor: string | null;
  /** OCR category: service, repair, tuning, tuev, abe, other… */
  category: string | null;
  /** OCR line positions for invoices. */
  line_items: DocumentLineItem[] | null;
  /** ABE / Teilegutachten KBA or approval number. */
  kba_number: string | null;
  /** ABE vehicle fitment / Fahrzeugfreigaben. */
  vehicle_approvals: string[] | null;
  /** ABE issuing authority. */
  authority: string | null;
  /** ABE Auflagen. */
  conditions: string[] | null;
  /** ABE part family label (Aerodynamik, …). */
  part_category: string | null;
  /** Longer freigabe / notes text. */
  notes: string | null;
  /** PDF page count at upload. */
  page_count: number | null;
  /** ABE part manufacturer / brand. */
  manufacturer: string | null;
  /** Invoice / Beleg number (e.g. RE-2026-0312). */
  invoice_number: string | null;
  /** Odometer reading from invoice (km). */
  mileage_km: number | null;
  /** ABE technical dimensions (ET, Breite, Durchmesser, …). */
  technical_specs: DocumentTechnicalSpec[] | null;
  /**
   * Structured Gutachten / TÜV payload (`00016`).
   * Subtype discriminator — `type` stays abe|tuev.
   */
  approval_fields: ApprovalFields | null;
  amount: number | null;
  date: string | null;
  /** Owner opt-in: include mods/photos on public showcase (default false). */
  show_on_public_showcase?: boolean;
  /** Owner opt-in: include umbau photo on public Build Story — migration 00079. */
  show_on_build_story?: boolean;
  created_at: string;
};

/** Computed oil/brake due rows for cron (`00069`). */
export type VehicleMaintenanceSchedule = {
  vehicle_id: string;
  kind: "oil_change" | "brake_pads";
  last_document_id: string | null;
  last_service_date: string;
  last_mileage_km: number;
  next_due_km: number;
  next_due_date: string;
  part_number: string | null;
  km_per_day: number | null;
  updated_at: string;
};

/** DSR audit log for account deletion lifecycle (`00055`). */
export type AccountDataSubjectLog = {
  id: string;
  user_id: string;
  event_type:
    | "deletion_requested"
    | "deletion_canceled"
    | "export_downloaded"
    | "purge_completed";
  metadata: Record<string, unknown>;
  created_at: string;
};

/** Voluntary account deletion grace request (`00055`). */
export type AccountDeletionRequest = {
  id: string;
  user_id: string;
  status: "grace" | "canceled" | "completed";
  requested_at: string;
  grace_ends_at: string;
  canceled_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Joined payload returned when resolving a scanned tag. */
export type TagScanResult = {
  tag: Tag;
  vehicle: Vehicle | null;
  documents: Document[];
};

/**
 * Typed Database shape for `@supabase/supabase-js` / `@supabase/ssr` clients.
 * Relationships are required by postgrest-js generics.
 */
export type Database = {
  public: {
    Tables: {
      vehicles: {
        Row: Vehicle;
        Insert: {
          id?: string;
          user_id: string;
          make: string;
          model: string;
          year?: number | null;
          vin?: string | null;
          tech_specs?: VehicleTechSpecs | Record<string, unknown> | null;
          silhouette_image_url?: string | null;
          sound_url?: string | null;
          spatial_scene?: Record<string, unknown> | null;
          is_public?: boolean;
          hide_financials?: boolean;
          public_slug?: string | null;
          showcase_swipe_opt_in?: boolean;
          is_story_public?: boolean;
          expose_token?: string | null;
          is_expose_active?: boolean;
          showcase_build_dna?: ShowcaseBuildDna | Record<string, unknown> | null;
          showcase_build_dna_fingerprint?: string | null;
          showcase_build_dna_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          make?: string;
          model?: string;
          year?: number | null;
          vin?: string | null;
          tech_specs?: VehicleTechSpecs | Record<string, unknown> | null;
          silhouette_image_url?: string | null;
          sound_url?: string | null;
          spatial_scene?: Record<string, unknown> | null;
          is_public?: boolean;
          hide_financials?: boolean;
          public_slug?: string | null;
          showcase_swipe_opt_in?: boolean;
          is_story_public?: boolean;
          expose_token?: string | null;
          is_expose_active?: boolean;
          showcase_build_dna?: ShowcaseBuildDna | Record<string, unknown> | null;
          showcase_build_dna_fingerprint?: string | null;
          showcase_build_dna_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vehicles_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      tags: {
        Row: Tag;
        Insert: {
          id?: string;
          uuid: string;
          vehicle_id?: string | null;
          status?: TagStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          uuid?: string;
          vehicle_id?: string | null;
          status?: TagStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tags_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      vehicle_contributors: {
        Row: VehicleContributor;
        Insert: {
          id?: string;
          vehicle_id: string;
          user_id?: string | null;
          role?: VehicleContributorRole;
          status?: VehicleContributorStatus;
          invite_token: string;
          label?: string | null;
          invited_by: string;
          can_read_history?: boolean;
          created_at?: string;
          accepted_at?: string | null;
          revoked_at?: string | null;
          expires_at?: string | null;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          user_id?: string | null;
          role?: VehicleContributorRole;
          status?: VehicleContributorStatus;
          invite_token?: string;
          label?: string | null;
          invited_by?: string;
          can_read_history?: boolean;
          created_at?: string;
          accepted_at?: string | null;
          revoked_at?: string | null;
          expires_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "vehicle_contributors_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      mfa_recovery_codes: {
        Row: MfaRecoveryCode;
        Insert: {
          id?: string;
          user_id: string;
          code_hash: string;
          created_at?: string;
          used_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          code_hash?: string;
          created_at?: string;
          used_at?: string | null;
        };
        Relationships: [];
      };
      abe_auflagen_kuerzel: {
        Row: AbeAuflagenKuerzel;
        Insert: {
          kuerzel: string;
          text: string;
          source?: "seed" | "learned" | "manual";
          learned_by?: string | null;
          image_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          kuerzel?: string;
          text?: string;
          source?: "seed" | "learned" | "manual";
          learned_by?: string | null;
          image_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      account_deletion_requests: {
        Row: AccountDeletionRequest;
        Insert: {
          id?: string;
          user_id: string;
          status?: "grace" | "canceled" | "completed";
          requested_at?: string;
          grace_ends_at: string;
          canceled_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          status?: "grace" | "canceled" | "completed";
          requested_at?: string;
          grace_ends_at?: string;
          canceled_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      account_data_subject_log: {
        Row: AccountDataSubjectLog;
        Insert: {
          id?: string;
          user_id: string;
          event_type:
            | "deletion_requested"
            | "deletion_canceled"
            | "export_downloaded"
            | "purge_completed";
          metadata?: Record<string, unknown>;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          event_type?:
            | "deletion_requested"
            | "deletion_canceled"
            | "export_downloaded"
            | "purge_completed";
          metadata?: Record<string, unknown>;
          created_at?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: Document;
        Insert: {
          id?: string;
          vehicle_id: string;
          user_id?: string;
          created_by?: string | null;
          title: string;
          type?: DocumentType;
          file_url: string;
          vendor?: string | null;
          category?: string | null;
          line_items?: DocumentLineItem[] | null;
          kba_number?: string | null;
          vehicle_approvals?: string[] | null;
          authority?: string | null;
          conditions?: string[] | null;
          part_category?: string | null;
          notes?: string | null;
          page_count?: number | null;
          manufacturer?: string | null;
          invoice_number?: string | null;
          mileage_km?: number | null;
          technical_specs?: DocumentTechnicalSpec[] | null;
          approval_fields?: ApprovalFields | null;
          amount?: number | null;
          date?: string | null;
          show_on_public_showcase?: boolean;
          show_on_build_story?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          user_id?: string;
          created_by?: string | null;
          title?: string;
          type?: DocumentType;
          file_url?: string;
          vendor?: string | null;
          category?: string | null;
          line_items?: DocumentLineItem[] | null;
          kba_number?: string | null;
          vehicle_approvals?: string[] | null;
          authority?: string | null;
          conditions?: string[] | null;
          part_category?: string | null;
          notes?: string | null;
          page_count?: number | null;
          manufacturer?: string | null;
          invoice_number?: string | null;
          mileage_km?: number | null;
          technical_specs?: DocumentTechnicalSpec[] | null;
          approval_fields?: ApprovalFields | null;
          amount?: number | null;
          date?: string | null;
          show_on_public_showcase?: boolean;
          show_on_build_story?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      planned_mods: {
        Row: PlannedMod;
        Insert: {
          id?: string;
          vehicle_id: string;
          user_id: string;
          status?: PlannedModStatus;
          title: string;
          manufacturer?: string | null;
          category?: string | null;
          planned_price_eur?: number | null;
          source_url?: string | null;
          source_kind?: PlannedModSourceKind;
          source_payload?: Record<string, unknown> | null;
          ai_model?: string | null;
          document_id?: string | null;
          completed_at?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          user_id?: string;
          status?: PlannedModStatus;
          title?: string;
          manufacturer?: string | null;
          category?: string | null;
          planned_price_eur?: number | null;
          source_url?: string | null;
          source_kind?: PlannedModSourceKind;
          source_payload?: Record<string, unknown> | null;
          ai_model?: string | null;
          document_id?: string | null;
          completed_at?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "planned_mods_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      build_todos: {
        Row: BuildTodo;
        Insert: {
          id?: string;
          planned_mod_id: string;
          vehicle_id: string;
          user_id: string;
          title: string;
          status?: BuildTodoStatus;
          is_ai_generated?: boolean;
          sort_order?: number;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          planned_mod_id?: string;
          vehicle_id?: string;
          user_id?: string;
          title?: string;
          status?: BuildTodoStatus;
          is_ai_generated?: boolean;
          sort_order?: number;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "build_todos_planned_mod_id_fkey";
            columns: ["planned_mod_id"];
            referencedRelation: "planned_mods";
            referencedColumns: ["id"];
          },
        ];
      };
      tag_scan_events: {
        Row: {
          id: string;
          vehicle_id: string;
          tag_id: string | null;
          scanned_at: string;
          city: string | null;
          region: string | null;
          country: string | null;
          notified_at: string | null;
        };
        Insert: {
          id?: string;
          vehicle_id: string;
          tag_id?: string | null;
          scanned_at?: string;
          city?: string | null;
          region?: string | null;
          country?: string | null;
          notified_at?: string | null;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          tag_id?: string | null;
          scanned_at?: string;
          city?: string | null;
          region?: string | null;
          country?: string | null;
          notified_at?: string | null;
        };
        Relationships: [];
      };
      service_records: {
        Row: ServiceRecordRow;
        Insert: {
          id?: string;
          vehicle_id: string;
          category: ServiceRecordCategory;
          title: string;
          service_date: string;
          mileage_km?: number;
          performed_by?: string | null;
          notes?: string | null;
          invoice_document_id?: string | null;
          next_interval_mileage_km?: number | null;
          next_interval_date?: string | null;
          show_on_public_showcase?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          category?: ServiceRecordCategory;
          title?: string;
          service_date?: string;
          mileage_km?: number;
          performed_by?: string | null;
          notes?: string | null;
          invoice_document_id?: string | null;
          next_interval_mileage_km?: number | null;
          next_interval_date?: string | null;
          show_on_public_showcase?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_records_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_records_invoice_document_id_fkey";
            columns: ["invoice_document_id"];
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
        ];
      };
      vehicle_operating_costs: {
        Row: VehicleOperatingCost;
        Insert: {
          id?: string;
          vehicle_id: string;
          user_id: string;
          category: OperatingCostCategory;
          amount_eur: number;
          occurred_on: string;
          billing_period?: OperatingCostBillingPeriod;
          note?: string | null;
          fuel_liters?: number | null;
          odometer_km?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          user_id?: string;
          category?: OperatingCostCategory;
          amount_eur?: number;
          occurred_on?: string;
          billing_period?: OperatingCostBillingPeriod;
          note?: string | null;
          fuel_liters?: number | null;
          odometer_km?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vehicle_operating_costs_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      vehicle_events: {
        Row: VehicleEvent;
        Insert: {
          id?: string;
          vehicle_id: string;
          mileage: number;
          date: string;
          category: TimelineEventCategory;
          title: string;
          description?: string | null;
          cost?: number | null;
          document_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          vehicle_id?: string;
          mileage?: number;
          date?: string;
          category?: TimelineEventCategory;
          title?: string;
          description?: string | null;
          cost?: number | null;
          document_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vehicle_events_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vehicle_events_document_id_fkey";
            columns: ["document_id"];
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
        ];
      };
      showcase_swipes: {
        Row: ShowcaseSwipe;
        Insert: {
          id?: string;
          swiper_user_id: string;
          vehicle_id: string;
          decision: ShowcaseSwipeDecision;
          calendar_week_start?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          swiper_user_id?: string;
          vehicle_id?: string;
          decision?: ShowcaseSwipeDecision;
          calendar_week_start?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "showcase_swipes_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      vehicle_showcase_like_inbox: {
        Row: VehicleShowcaseLikeInbox;
        Insert: {
          user_id: string;
          vehicle_id: string;
          last_seen_at?: string;
        };
        Update: {
          user_id?: string;
          vehicle_id?: string;
          last_seen_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vehicle_showcase_like_inbox_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      showcase_weekly_rank_awards: {
        Row: ShowcaseWeeklyRankAwardRow;
        Insert: {
          id?: string;
          user_id: string;
          vehicle_id: string;
          week_key: string;
          rank: number;
          weekly_likes: number;
          created_at?: string;
          seen_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          vehicle_id?: string;
          week_key?: string;
          rank?: number;
          weekly_likes?: number;
          created_at?: string;
          seen_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "showcase_weekly_rank_awards_vehicle_id_fkey";
            columns: ["vehicle_id"];
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      resolve_tag_by_uuid: {
        Args: { p_uuid: string };
        Returns: Json;
      };
      resolve_public_vehicle_by_slug: {
        Args: { p_slug: string };
        Returns: Json;
      };
      resolve_public_expose_by_token: {
        Args: { p_token: string };
        Returns: Json;
      };
      resolve_contributor_vehicle: {
        Args: { p_vehicle_id: string };
        Returns: Json;
      };
      claim_unclaimed_tag: {
        Args: {
          p_uuid: string;
          p_make: string;
          p_model: string;
          p_year: number | null;
          p_vin?: string | null;
        };
        Returns: Json;
      };
      create_garage_vehicle: {
        Args: {
          p_make: string;
          p_model: string;
          p_year: number | null;
          p_vin?: string | null;
        };
        Returns: Json;
      };
      digital_garage_beta_status: {
        Args: Record<string, never>;
        Returns: Json;
      };
      link_unclaimed_tag_to_vehicle: {
        Args: {
          p_tag_uuid: string;
          p_vehicle_id: string;
        };
        Returns: Json;
      };
      list_showcase_swipe_candidates: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      get_showcase_swipe_inbox_summary: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_vehicle_weekly_showcase_rank: {
        Args: { p_vehicle_id: string };
        Returns: Json;
      };
      get_vehicle_showcase_swipe_daily_stats: {
        Args: { p_vehicle_id?: string | null };
        Returns: Json;
      };
      list_public_swipe_cards: {
        Args: {
          p_exclude_vehicle_ids?: string[];
          p_limit?: number;
          p_client_session_hash?: string;
        };
        Returns: Json;
      };
      showcase_swipe_calendar_week_date: {
        Args: { p_at?: string };
        Returns: string;
      };
      showcase_vote_total: {
        Args: { p_vehicle_id: string };
        Returns: number;
      };
      cast_showcase_vote: {
        Args: { p_vehicle_id: string; p_voter_hash: string; p_user_id?: string | null };
        Returns: Json;
      };
      register_anonymous_swipe: {
        Args: {
          p_vehicle_id: string;
          p_vote_type: string;
          p_client_session_hash: string;
        };
        Returns: Json;
      };
      get_weekly_top_builds: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      list_public_build_story: {
        Args: { p_slug: string; p_limit?: number; p_offset?: number };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

/** JSON value returned by PostgREST / RPC helpers. */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

/** Convenience row aliases */
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
