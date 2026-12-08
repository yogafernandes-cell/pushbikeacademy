-- Give invited external coaches access only to the Coaching Clinic(s) that
-- explicitly assign them. They are not community members and receive no
-- access to community data outside the narrow clinic RPCs below.

alter table public.coaching_clinic_guest_coaches
  add column email text,
  add column assigned_user_id uuid references public.profiles(id) on delete set null,
  add column access_activated_at timestamptz,
  add column access_revoked_at timestamptz,
  add constraint coaching_clinic_guest_coaches_email_check
    check (email is null or (char_length(email) <= 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));

create unique index coaching_clinic_guest_coaches_email_idx
  on public.coaching_clinic_guest_coaches (clinic_id, pg_catalog.lower(email))
  where email is not null;
create index coaching_clinic_guest_coaches_assignee_idx
  on public.coaching_clinic_guest_coaches (assigned_user_id, clinic_id)
  where assigned_user_id is not null and access_revoked_at is null;

create or replace function public.create_coaching_clinic(
  p_host_community_id uuid,
  p_title text,
  p_details text,
  p_location text,
  p_starts_at timestamptz,
  p_registration_deadline timestamptz,
  p_capacity integer,
  p_guest_coaches jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_clinic_id uuid;
  v_coach jsonb;
  v_order integer := 0;
  v_email text;
  v_user_id uuid;
begin
  if not private.can_manage_coaching_clinic(p_host_community_id)
    or not private.community_writable(p_host_community_id) then
    raise exception using errcode = '42501', message = 'Hanya admin komunitas aktif yang dapat membuat Coaching Clinic.';
  end if;
  if p_starts_at is null or p_starts_at <= pg_catalog.now()
    or (p_registration_deadline is not null and p_registration_deadline > p_starts_at)
    or (p_registration_deadline is not null and p_registration_deadline <= pg_catalog.now())
    or (p_capacity is not null and p_capacity not between 1 and 500)
    or pg_catalog.jsonb_typeof(coalesce(p_guest_coaches, '[]'::jsonb)) <> 'array'
    or pg_catalog.jsonb_array_length(coalesce(p_guest_coaches, '[]'::jsonb)) > 12 then
    raise exception using errcode = '22023', message = 'Periksa waktu pendaftaran, waktu acara, kapasitas, dan daftar coach tamu.';
  end if;

  insert into public.coaching_clinics (
    host_community_id, created_by, title, details, location, starts_at,
    registration_deadline, capacity
  ) values (
    p_host_community_id, (select auth.uid()), pg_catalog.btrim(p_title),
    coalesce(p_details, ''), pg_catalog.btrim(p_location), p_starts_at,
    p_registration_deadline, p_capacity
  ) returning id into v_clinic_id;

  for v_coach in
    select value from pg_catalog.jsonb_array_elements(coalesce(p_guest_coaches, '[]'::jsonb))
  loop
    v_order := v_order + 1;
    v_email := pg_catalog.lower(pg_catalog.btrim(v_coach->>'email'));
    if pg_catalog.jsonb_typeof(v_coach) is distinct from 'object'
      or pg_catalog.char_length(pg_catalog.btrim(coalesce(v_coach->>'full_name', ''))) not between 2 and 120
      or v_email is null
      or pg_catalog.char_length(v_email) > 254
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or pg_catalog.char_length(coalesce(v_coach->>'expertise', '')) > 160
      or pg_catalog.char_length(coalesce(v_coach->>'bio', '')) > 1000 then
      raise exception using errcode = '22023', message = 'Nama, email, keahlian, atau bio coach tamu tidak valid.';
    end if;

    select u.id into v_user_id
      from auth.users u
      where pg_catalog.lower(u.email) = v_email
        and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google')
      limit 1;
    if v_user_id is not null then
      insert into public.profiles (id) values (v_user_id) on conflict (id) do nothing;
    end if;
    insert into public.coaching_clinic_guest_coaches (
      clinic_id, host_community_id, full_name, expertise, bio, sort_order,
      email, assigned_user_id
    ) values (
      v_clinic_id, p_host_community_id, pg_catalog.btrim(v_coach->>'full_name'),
      coalesce(v_coach->>'expertise', ''), coalesce(v_coach->>'bio', ''), v_order,
      v_email, v_user_id
    );
    v_user_id := null;
  end loop;
  return v_clinic_id;
end;
$$;

create or replace function public.get_coaching_clinic_guest_invites(p_clinic_id uuid)
returns table (
  guest_coach_id uuid, full_name text, email text, assigned_user_id uuid,
  access_activated_at timestamptz, access_revoked_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host
    from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat mengelola akses coach tamu.';
  end if;
  return query
    select g.id, g.full_name, g.email, g.assigned_user_id,
      g.access_activated_at, g.access_revoked_at
    from public.coaching_clinic_guest_coaches g
    where g.clinic_id = p_clinic_id order by g.sort_order;
end;
$$;

create or replace function public.claim_my_coaching_clinic_guest_access()
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid := (select auth.uid()); v_email text;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Masuk dengan Google untuk mengaktifkan akses coach.';
  end if;
  select pg_catalog.lower(u.email) into v_email from auth.users u
    where u.id = v_user_id and u.email_confirmed_at is not null;
  if v_email is null or not exists (
    select 1 from auth.identities i where i.user_id = v_user_id and i.provider = 'google'
  ) then
    raise exception using errcode = '42501', message = 'Gunakan akun Google dengan email yang didaftarkan penyelenggara.';
  end if;

  insert into public.profiles (id) values (v_user_id) on conflict (id) do nothing;
  update public.coaching_clinic_guest_coaches g
    set assigned_user_id = v_user_id,
        access_activated_at = coalesce(g.access_activated_at, pg_catalog.now())
    from public.coaching_clinics c
    where c.id = g.clinic_id and pg_catalog.lower(g.email) = v_email
      and g.access_revoked_at is null
      and (g.assigned_user_id is null or g.assigned_user_id = v_user_id)
      and c.status <> 'cancelled'
      and private.coaching_clinic_host_readable(c.host_community_id);
end;
$$;

create or replace function public.activate_coaching_clinic_guest_access(
  p_clinic_id uuid, p_guest_coach_id uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host)
    or not private.community_writable(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat mengaktifkan akses coach.';
  end if;
  update public.coaching_clinic_guest_coaches
    set assigned_user_id = null, access_activated_at = null, access_revoked_at = null
    where id = p_guest_coach_id and clinic_id = p_clinic_id and email is not null;
  if not found then raise exception using errcode = 'P0002', message = 'Coach clinic tidak ditemukan.'; end if;
end;
$$;

create or replace function public.revoke_coaching_clinic_guest_access(
  p_clinic_id uuid, p_guest_coach_id uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host)
    or not private.community_writable(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat mencabut akses coach.';
  end if;
  update public.coaching_clinic_guest_coaches
    set access_revoked_at = pg_catalog.now()
    where id = p_guest_coach_id and clinic_id = p_clinic_id;
  if not found then raise exception using errcode = 'P0002', message = 'Coach klinik tidak ditemukan.'; end if;
end;
$$;

create or replace function private.coaching_clinic_host_readable(p_host_community_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.communities c
    where c.id = p_host_community_id and c.archived_at is null
      and c.status <> 'suspended'::public.community_status
  );
$$;
revoke all on function private.coaching_clinic_host_readable(uuid) from public, anon, authenticated;

create or replace function private.coaching_clinic_host_writable(p_host_community_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.communities c
    where c.id = p_host_community_id and c.archived_at is null
      and (
        (c.status = 'active'::public.community_status
          and (c.subscription_ends_at is null or c.subscription_ends_at > pg_catalog.now()))
        or (c.status = 'trial'::public.community_status and c.trial_ends_at > pg_catalog.now())
      )
  );
$$;
revoke all on function private.coaching_clinic_host_writable(uuid) from public, anon, authenticated;

create or replace function private.is_assigned_google_clinic_coach(p_clinic_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.coaching_clinic_guest_coaches g
    join public.coaching_clinics c on c.id = g.clinic_id
    join auth.users u on u.id = g.assigned_user_id
    where g.clinic_id = p_clinic_id and g.assigned_user_id = (select auth.uid())
      and g.access_activated_at is not null and g.access_revoked_at is null
      and pg_catalog.lower(u.email) = pg_catalog.lower(g.email)
      and u.email_confirmed_at is not null
      and c.status <> 'cancelled'
      and private.coaching_clinic_host_readable(c.host_community_id)
      and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google')
  );
$$;
revoke all on function private.is_assigned_google_clinic_coach(uuid) from public, anon, authenticated;

create or replace function public.get_my_assigned_coaching_clinics()
returns table (
  id uuid, title text, location text, starts_at timestamptz, status text,
  registered_count bigint, waitlisted_count bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Masuk untuk melihat clinic yang ditugaskan.';
  end if;
  return query
    select c.id, c.title, c.location, c.starts_at, c.status,
      (select pg_catalog.count(*) from public.coaching_clinic_registrations r
        where r.clinic_id = c.id and r.status = 'registered'),
      (select pg_catalog.count(*) from public.coaching_clinic_registrations r
        where r.clinic_id = c.id and r.status = 'waitlisted')
    from public.coaching_clinics c
    where exists (
      select 1 from public.coaching_clinic_guest_coaches g
      where g.clinic_id = c.id and private.is_assigned_google_clinic_coach(c.id)
    ) and private.coaching_clinic_host_readable(c.host_community_id)
    order by c.starts_at desc;
end;
$$;

create or replace function public.get_assigned_coaching_clinic_roster(p_clinic_id uuid)
returns table (
  registration_id uuid, child_name text, child_age integer,
  attendance_status text, summary text, strengths text,
  focus_areas text, home_practice text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_assigned_google_clinic_coach(p_clinic_id) or not exists (
    select 1 from public.coaching_clinics c
    where c.id = p_clinic_id and c.status <> 'cancelled'
      and private.coaching_clinic_host_readable(c.host_community_id)
  ) then
    raise exception using errcode = '42501', message = 'Anda tidak ditugaskan ke Coaching Clinic ini.';
  end if;
  return query
    select r.id, ch.full_name,
      case when ch.birth_date is null then null::integer
        else pg_catalog.date_part('year', age(current_date, ch.birth_date))::integer end,
      r.attendance_status, res.summary, res.strengths, res.focus_areas, res.home_practice
    from public.coaching_clinic_registrations r
    join public.coaching_clinics c on c.id = r.clinic_id
    join public.children ch on ch.id = r.child_id
    left join public.coaching_clinic_results res on res.registration_id = r.id
    where r.clinic_id = p_clinic_id and r.status = 'registered' and c.status <> 'cancelled'
    order by r.created_at, ch.full_name;
end;
$$;

create or replace function public.set_assigned_coaching_clinic_attendance(
  p_clinic_id uuid, p_registration_id uuid, p_attendance_status text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics
    where id = p_clinic_id and status <> 'cancelled';
  if not found or not private.coaching_clinic_host_writable(v_host)
    or not private.is_assigned_google_clinic_coach(p_clinic_id) then
    raise exception using errcode = '42501', message = 'Anda tidak memiliki akses aktif untuk mencatat kehadiran clinic ini.';
  end if;
  if p_attendance_status is null or p_attendance_status not in ('present', 'absent') then
    raise exception using errcode = '22023', message = 'Status kehadiran tidak valid.';
  end if;
  update public.coaching_clinic_registrations
    set attendance_status = p_attendance_status, updated_at = pg_catalog.now()
    where id = p_registration_id and clinic_id = p_clinic_id and status = 'registered';
  if not found then raise exception using errcode = 'P0002', message = 'Peserta clinic tidak ditemukan.'; end if;
end;
$$;

create or replace function public.save_assigned_coaching_clinic_result(
  p_clinic_id uuid, p_registration_id uuid,
  p_summary text, p_strengths text, p_focus_areas text, p_home_practice text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics
    where id = p_clinic_id and status <> 'cancelled';
  if not found or not private.coaching_clinic_host_writable(v_host)
    or not private.is_assigned_google_clinic_coach(p_clinic_id) then
    raise exception using errcode = '42501', message = 'Anda tidak memiliki akses aktif untuk mengisi laporan clinic ini.';
  end if;
  insert into public.coaching_clinic_results (
    registration_id, summary, strengths, focus_areas, home_practice, recorded_by
  ) select r.id, pg_catalog.btrim(p_summary), coalesce(p_strengths, ''),
      coalesce(p_focus_areas, ''), coalesce(p_home_practice, ''), (select auth.uid())
    from public.coaching_clinic_registrations r
    where r.id = p_registration_id and r.clinic_id = p_clinic_id and r.status = 'registered'
  on conflict (registration_id) do update set
    summary = excluded.summary, strengths = excluded.strengths,
    focus_areas = excluded.focus_areas, home_practice = excluded.home_practice,
    recorded_by = (select auth.uid()), updated_at = pg_catalog.now();
  if not found then raise exception using errcode = 'P0002', message = 'Peserta clinic tidak ditemukan.'; end if;
end;
$$;

revoke all on function public.get_coaching_clinic_guest_invites(uuid),
  public.claim_my_coaching_clinic_guest_access(),
  public.activate_coaching_clinic_guest_access(uuid, uuid),
  public.revoke_coaching_clinic_guest_access(uuid, uuid),
  public.get_my_assigned_coaching_clinics(),
  public.get_assigned_coaching_clinic_roster(uuid),
  public.set_assigned_coaching_clinic_attendance(uuid, uuid, text),
  public.save_assigned_coaching_clinic_result(uuid, uuid, text, text, text, text)
  from public, anon;
grant execute on function public.get_coaching_clinic_guest_invites(uuid),
  public.claim_my_coaching_clinic_guest_access(),
  public.activate_coaching_clinic_guest_access(uuid, uuid),
  public.revoke_coaching_clinic_guest_access(uuid, uuid),
  public.get_my_assigned_coaching_clinics(),
  public.get_assigned_coaching_clinic_roster(uuid),
  public.set_assigned_coaching_clinic_attendance(uuid, uuid, text),
  public.save_assigned_coaching_clinic_result(uuid, uuid, text, text, text, text)
  to authenticated;

comment on column public.coaching_clinic_guest_coaches.assigned_user_id is
  'Google-authenticated user matched to the invited email for this clinic only; this does not create a community membership.';
comment on column public.coaching_clinic_guest_coaches.access_activated_at is
  'Set when a Google-authenticated user with the exact invited email claims access to the clinic.';
comment on column public.coaching_clinic_guest_coaches.access_revoked_at is
  'When set, all guest coach RPC access to this clinic is immediately denied.';
