-- Make trial registration payment-free at creation time.
create or replace function public.submit_registration(
  p_class_id uuid,
  p_child_id uuid,
  p_consents jsonb,
  p_registration_type text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  c public.classes%rowtype;
  ch public.children%rowtype;
  v_email_confirmed timestamptz;
  v_age integer;
  v_status public.registration_status;
  v_registration_id uuid;
  consent_item jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Sign in is required.';
  end if;
  if p_registration_type is null or p_registration_type not in ('regular', 'trial') then
    raise exception using errcode = '22023', message = 'Registration type must be regular or trial.';
  end if;

  select email_confirmed_at into v_email_confirmed from auth.users where id = v_user_id;
  if v_email_confirmed is null then
    raise exception using errcode = '42501', message = 'Verify your email before registering.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and nullif(pg_catalog.btrim(p.phone), '') is not null
  ) then
    raise exception using errcode = '22023', message = 'WhatsApp number is required in your profile.';
  end if;

  select * into ch
  from public.children
  where id = p_child_id and owner_user_id = v_user_id and archived_at is null;
  if not found then
    raise exception using errcode = '42501', message = 'Child profile not found or unavailable.';
  end if;

  select * into c from public.classes where id = p_class_id for update;
  if not found or not c.is_active or not c.registration_open then
    raise exception using errcode = '23514', message = 'Class registration is closed.';
  end if;
  if ch.birth_date > current_date then
    raise exception using errcode = '23514', message = 'Child birth date cannot be in the future.';
  end if;
  if not exists (
    select 1 from public.communities co
    where co.id = c.community_id
      and co.public_registration_enabled and co.approved_at is not null
      and co.status <> 'suspended'::public.community_status and co.archived_at is null
      and (co.status = 'active'::public.community_status
        or (co.status = 'trial'::public.community_status and co.trial_ends_at > pg_catalog.now()))
  ) then
    raise exception using errcode = '23514', message = 'Community registration is not available.';
  end if;

  v_age := pg_catalog.date_part('year', pg_catalog.age(current_date, ch.birth_date))::integer;
  if (c.min_age is not null and v_age < c.min_age)
    or (c.max_age is not null and v_age > c.max_age) then
    raise exception using errcode = '23514', message = 'Child age is outside the class range.';
  end if;
  if p_consents is null
    or pg_catalog.jsonb_typeof(p_consents) is distinct from 'array'
    or pg_catalog.jsonb_array_length(p_consents) <> 3
    or (select count(distinct item->>'consent_type')
        from pg_catalog.jsonb_array_elements(p_consents) as e(item)) <> 3
    or exists (
      select 1 from pg_catalog.jsonb_array_elements(p_consents) as e(item)
      where item->>'consent_type' is null
        or item->>'consent_type' not in ('activity', 'injury_risk', 'media')
        or item->>'accepted' is distinct from 'true'
        or nullif(pg_catalog.btrim(item->>'terms_version'), '') is null
        or nullif(pg_catalog.btrim(item->>'terms_text'), '') is null
    ) then
    raise exception using errcode = '22023', message = 'All three explicit consents and their terms snapshots are required.';
  end if;

  if c.capacity is null or private.class_occupied_seats(c.id) < c.capacity then
    if p_registration_type = 'trial' then
      v_status := 'pending_verification'::public.registration_status;
    elsif c.registration_fee > 0 then
      v_status := 'pending_payment'::public.registration_status;
    else
      v_status := 'active'::public.registration_status;
    end if;
  else
    v_status := 'waitlisted'::public.registration_status;
  end if;

  insert into public.registrations (
    community_id, class_id, child_id, registered_by, status, payment_note, registration_type
  )
  values (c.community_id, c.id, ch.id, v_user_id, v_status, null, p_registration_type)
  returning id into v_registration_id;

  for consent_item in select value from pg_catalog.jsonb_array_elements(p_consents)
  loop
    insert into public.consents (
      community_id, child_id, registration_id, user_id, consent_type, terms_version, terms_text
    )
    values (
      c.community_id, ch.id, v_registration_id, v_user_id,
      consent_item->>'consent_type', consent_item->>'terms_version', consent_item->>'terms_text'
    );
  end loop;

  if v_status = 'active'::public.registration_status then
    perform private.activate_registration(v_registration_id, null);
  end if;
  return v_registration_id;
end;
$$;

revoke all on function public.submit_registration(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.submit_registration(uuid, uuid, jsonb, text) to authenticated;
comment on function public.submit_registration(uuid, uuid, jsonb, text) is
  'Creates regular or trial registration atomically; trial registrations do not request class payment.';

-- Keep older clients safe when they mark a newly created registration as trial.
create or replace function public.set_registration_trial(p_registration_id uuid, p_is_trial boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_class_id uuid;
  v_registration_fee numeric;
  v_reg public.registrations%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Sign in is required.';
  end if;

  select class_id into v_class_id
  from public.registrations
  where id = p_registration_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Registration not found.';
  end if;
  perform 1 from public.classes where id = v_class_id for update;

  select * into v_reg
  from public.registrations
  where id = p_registration_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Registration not found.';
  end if;
  if v_reg.registered_by <> v_user_id
    and not private.registration_admin(v_reg.community_id) then
    raise exception using errcode = '42501', message = 'Not allowed to update this registration.';
  end if;
  if v_reg.status not in (
    'pending_payment'::public.registration_status,
    'pending_verification'::public.registration_status,
    'waitlisted'::public.registration_status,
    'active'::public.registration_status
  ) then
    raise exception using errcode = '23514', message = 'Closed registrations cannot change type.';
  end if;

  if p_is_trial then
    -- Older clients may have activated a free class before marking it as trial.
    if v_reg.status = 'active'::public.registration_status and v_reg.student_id is not null then
      delete from public.enrollments
      where community_id = v_reg.community_id
        and class_id = v_reg.class_id
        and student_id = v_reg.student_id;
    end if;
    update public.registrations
    set registration_type = 'trial',
        status = case
          when status in ('pending_payment'::public.registration_status, 'active'::public.registration_status)
            then 'pending_verification'::public.registration_status
          else status
        end
    where id = p_registration_id;
  else
    select registration_fee into v_registration_fee
    from public.classes where id = v_reg.class_id;
    update public.registrations
    set registration_type = 'regular',
        status = case
          when registration_type = 'trial'
            and status = 'pending_verification'::public.registration_status
            and v_registration_fee > 0
            then 'pending_payment'::public.registration_status
          when registration_type = 'trial'
            and status = 'pending_verification'::public.registration_status
            then 'active'::public.registration_status
          else status
        end,
        payment_proof_path = case
          when registration_type = 'trial'
            and status = 'pending_verification'::public.registration_status
            then null
          else payment_proof_path
        end
    where id = p_registration_id;
    if v_reg.registration_type = 'trial'
      and v_reg.status = 'pending_verification'::public.registration_status
      and v_registration_fee = 0 then
      perform private.activate_registration(p_registration_id, null);
    end if;
  end if;
end;
$$;

revoke all on function public.set_registration_trial(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_registration_trial(uuid, boolean) to authenticated;

create or replace function public.promote_from_waitlist(p_registration_id uuid)
returns public.registration_status
language plpgsql security definer set search_path = ''
as $$
declare
  r public.registrations%rowtype;
  c public.classes%rowtype;
  v_status public.registration_status;
begin
  select * into r from public.registrations where id = p_registration_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Registration not found.';
  end if;
  select * into c from public.classes where id = r.class_id for update;
  select * into r from public.registrations where id = p_registration_id for update;
  if not private.registration_admin(r.community_id)
    or not private.community_writable(r.community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can promote the waitlist.';
  end if;
  if r.status <> 'waitlisted'::public.registration_status
    or exists (
      select 1 from public.registrations earlier
      where earlier.class_id = r.class_id
        and earlier.status = 'waitlisted'::public.registration_status
        and (earlier.created_at, earlier.id) < (r.created_at, r.id)
    )
    or (c.capacity is not null
      and private.class_occupied_seats(c.id, r.child_id, null, r.id) >= c.capacity) then
    raise exception using errcode = '23514', message = 'Waitlist position or class capacity does not allow promotion.';
  end if;

  if r.registration_type = 'trial' then
    v_status := 'pending_verification'::public.registration_status;
    update public.registrations set status = v_status where id = r.id;
  elsif c.registration_fee > 0 then
    v_status := 'pending_payment'::public.registration_status;
    update public.registrations set status = v_status where id = r.id;
  else
    v_status := 'active'::public.registration_status;
    update public.registrations set status = v_status where id = r.id;
    perform private.activate_registration(r.id, null);
  end if;
  return v_status;
end;
$$;

revoke all on function public.promote_from_waitlist(uuid) from public, anon, authenticated;
grant execute on function public.promote_from_waitlist(uuid) to authenticated;

-- Public landing reads only active plan fields from the database.
create or replace function public.get_public_subscription_plans()
returns table (
  code text,
  name text,
  description text,
  max_riders integer,
  max_coaches integer,
  monthly_price_idr integer,
  regular_monthly_price_idr integer
)
language sql stable security definer set search_path = ''
as $$
  select p.code, p.name, p.description, p.max_riders, p.max_coaches,
    p.monthly_price_idr, p.regular_monthly_price_idr
  from public.subscription_plans p
  where p.active
  order by p.sort_order;
$$;

revoke all on function public.get_public_subscription_plans() from public, anon, authenticated;
grant execute on function public.get_public_subscription_plans() to anon, authenticated;
comment on function public.get_public_subscription_plans() is
  'Publicly returns active subscription plan display fields and current prices.';
