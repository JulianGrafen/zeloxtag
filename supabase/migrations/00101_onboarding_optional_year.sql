-- =============================================================================
-- Zelox Tag · Onboarding skip flow — Baujahr optional
-- Migration: 00101_onboarding_optional_year
--
-- public.vehicles.year has been nullable since 00001 (check allows NULL), but
-- both onboarding RPCs rejected p_year IS NULL. The onboarding wizard now lets
-- owners defer the Baujahr („später ergänzen“), so NULL must be accepted.
-- Range check (1900–2100) still applies when a year is provided.
--
-- Bodies are otherwise identical to the latest definitions:
--   • claim_unclaimed_tag    → 00051
--   • create_garage_vehicle  → 00075 (beta cap; disabled via 00076)
-- Signatures are unchanged, so existing grants/comments are kept.
-- =============================================================================

create or replace function public.claim_unclaimed_tag(
  p_uuid text,
  p_make text,
  p_model text,
  p_year integer,
  p_vin text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_tag public.tags%rowtype;
  v_vehicle_id uuid;
  v_updated integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  if p_uuid is null or btrim(p_uuid) = ''
     or p_make is null or btrim(p_make) = ''
     or p_model is null or btrim(p_model) = '' then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  if p_year is not null and (p_year < 1900 or p_year > 2100) then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  select *
    into v_tag
  from public.tags
  where uuid = btrim(p_uuid)
  for update;

  if not found
     or v_tag.status is distinct from 'unclaimed'
     or v_tag.vehicle_id is not null then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  insert into public.vehicles (user_id, make, model, year, vin)
  values (
    v_uid,
    btrim(p_make),
    btrim(p_model),
    p_year,
    nullif(btrim(coalesce(p_vin, '')), '')
  )
  returning id into v_vehicle_id;

  update public.tags
  set
    status = 'active',
    vehicle_id = v_vehicle_id
  where id = v_tag.id
    and status = 'unclaimed'
    and vehicle_id is null;

  get diagnostics v_updated = row_count;

  if v_updated <> 1 then
    delete from public.vehicles where id = v_vehicle_id;
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  return jsonb_build_object(
    'ok', true,
    'tag_uuid', v_tag.uuid,
    'vehicle_id', v_vehicle_id
  );
exception
  when others then
    if v_vehicle_id is not null then
      delete from public.vehicles where id = v_vehicle_id;
    end if;
    return jsonb_build_object('ok', false, 'error', 'unavailable');
end;
$$;

create or replace function public.create_garage_vehicle(
  p_make text,
  p_model text,
  p_year integer,
  p_vin text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_vehicle_id uuid;
  v_max integer;
  v_used integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  select value_int
    into v_max
  from public.platform_config
  where key = 'digital_garage_beta_max';

  if v_max is not null and v_max >= 0 then
    if not exists (
      select 1
      from public.digital_garage_beta_enrollments e
      where e.user_id = v_uid
    ) then
      perform pg_advisory_xact_lock(915_074_001);

      select count(*)::integer
        into v_used
      from public.digital_garage_beta_enrollments;

      if v_used >= v_max then
        return jsonb_build_object('ok', false, 'error', 'beta_full');
      end if;
    end if;
  end if;

  if p_make is null or btrim(p_make) = ''
     or p_model is null or btrim(p_model) = '' then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  if p_year is not null and (p_year < 1900 or p_year > 2100) then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  insert into public.vehicles (user_id, make, model, year, vin)
  values (
    v_uid,
    btrim(p_make),
    btrim(p_model),
    p_year,
    nullif(btrim(coalesce(p_vin, '')), '')
  )
  returning id into v_vehicle_id;

  if v_max is not null and v_max >= 0 then
    insert into public.digital_garage_beta_enrollments (user_id)
    values (v_uid)
    on conflict (user_id) do nothing;
  end if;

  return jsonb_build_object(
    'ok', true,
    'vehicle_id', v_vehicle_id
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
end;
$$;

notify pgrst, 'reload schema';
