-- =============================================================================
-- Zelox Tag · Onboarding & activation email sequence
-- Migration: 00100_onboarding_email_sequence
--
--   • email_events            — idempotent send log (one row per user + template)
--   • user_email_preferences  — marketing opt-out (signed one-click unsubscribe)
--   • onboarding_email_candidates() — cron candidate query over auth.users
-- =============================================================================

create table if not exists public.email_events (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users (id) on delete cascade,
  template_key text not null,
  sent_at timestamptz not null default timezone('utc', now()),
  constraint email_events_user_template_unique unique (user_id, template_key),
  constraint email_events_template_key_check check (
    template_key in (
      'welcome_day_0',
      'nudge_no_scan_24h',
      'post_first_scan_offer',
      'resale_value_day_4'
    )
  )
);

comment on table public.email_events is
  'Sequence emails sent per user. Unique (user_id, template_key) guarantees no duplicate sends (service role only).';

alter table public.email_events enable row level security;
alter table public.email_events force row level security;
revoke all on table public.email_events from anon, authenticated;

create table if not exists public.user_email_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  marketing_emails_opt_out boolean not null default false,
  opted_out_at timestamptz null,
  updated_at timestamptz not null default timezone('utc', now())
);

comment on column public.user_email_preferences.marketing_emails_opt_out is
  'Set via signed one-click unsubscribe (/api/email/unsubscribe). Suppresses all onboarding/marketing sequence mails.';

alter table public.user_email_preferences enable row level security;
alter table public.user_email_preferences force row level security;
revoke all on table public.user_email_preferences from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Cron candidates: confirmed users whose signup falls into [now - max, now - min],
-- who have not received p_template_key yet, did not opt out and are not in the
-- account-deletion grace period. Business rules (Pro, scan count) stay in TS.
-- -----------------------------------------------------------------------------
create or replace function public.onboarding_email_candidates(
  p_template_key text,
  p_min_age interval,
  p_max_age interval,
  p_limit integer default 100
)
returns table (
  user_id uuid,
  email text,
  signed_up_at timestamptz,
  document_count integer
)
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    u.id as user_id,
    u.email::text as email,
    u.created_at as signed_up_at,
    (
      select count(*)::integer
      from public.documents d
      where d.user_id = u.id
    ) as document_count
  from auth.users u
  where u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and u.created_at <= timezone('utc', now()) - p_min_age
    and u.created_at >= timezone('utc', now()) - p_max_age
    and not exists (
      select 1 from public.email_events e
      where e.user_id = u.id and e.template_key = p_template_key
    )
    and not exists (
      select 1 from public.user_email_preferences p
      where p.user_id = u.id and p.marketing_emails_opt_out
    )
    and not exists (
      select 1 from public.account_deletion_requests r
      where r.user_id = u.id and r.status = 'grace'
    )
  order by u.created_at asc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

revoke all on function public.onboarding_email_candidates(text, interval, interval, integer)
  from public, anon, authenticated;
grant execute on function public.onboarding_email_candidates(text, interval, interval, integer)
  to service_role;
