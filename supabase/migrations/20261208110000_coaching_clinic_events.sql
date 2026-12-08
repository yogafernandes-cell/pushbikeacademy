-- Cross-community Coaching Clinics. Clinic records are separate from each
-- community's curriculum and assessment history. All sensitive reads/writes go
-- through narrow SECURITY DEFINER RPCs; direct client table access is denied.

create table public.coaching_clinics (
  id uuid primary key default gen_random_uuid(),
  host_community_id uuid not null references public.communities(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  details text not null default '' check (char_length(details) <= 5000),
  location text not null check (char_length(btrim(location)) between 2 and 240),
  starts_at timestamptz not null,
  registration_deadline timestamptz,
  capacity integer check (capacity is null or capacity between 1 and 500),
  status text not null default 'published'
    check (status in ('published', 'cancelled', 'completed')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique (id, host_community_id)
);
create index coaching_clinics_host_start_idx
  on public.coaching_clinics (host_community_id, starts_at desc);
create index coaching_clinics_public_start_idx
  on public.coaching_clinics (starts_at)
  where status = 'published';
alter table public.coaching_clinics enable row level security;

create table public.coaching_clinic_guest_coaches (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  host_community_id uuid not null,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  expertise text not null default '' check (char_length(expertise) <= 160),
  bio text not null default '' check (char_length(bio) <= 1000),
  sort_order integer not null default 0,
  foreign key (clinic_id, host_community_id)
    references public.coaching_clinics (id, host_community_id) on delete cascade
);
create index coaching_clinic_guest_coaches_clinic_idx
  on public.coaching_clinic_guest_coaches (clinic_id, sort_order);
alter table public.coaching_clinic_guest_coaches enable row level security;

create table public.coaching_clinic_registrations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  host_community_id uuid not null,
  child_id uuid not null references public.children(id) on delete restrict,
  registered_by uuid not null references public.profiles(id) on delete restrict,
  status text not null check (status in ('registered', 'waitlisted', 'cancelled')),
  attendance_status text check (attendance_status in ('present', 'absent')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  foreign key (clinic_id, host_community_id)
    references public.coaching_clinics (id, host_community_id) on delete cascade,
  unique (clinic_id, child_id)
);
create index coaching_clinic_registrations_roster_idx
  on public.coaching_clinic_registrations (clinic_id, status, created_at);
create index coaching_clinic_registrations_child_idx
  on public.coaching_clinic_registrations (child_id, created_at desc);
alter table public.coaching_clinic_registrations enable row level security;

create table public.coaching_clinic_results (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null unique references public.coaching_clinic_registrations(id) on delete cascade,
  summary text not null check (char_length(btrim(summary)) between 1 and 3000),
  strengths text not null default '' check (char_length(strengths) <= 2000),
  focus_areas text not null default '' check (char_length(focus_areas) <= 2000),
  home_practice text not null default '' check (char_length(home_practice) <= 2000),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table public.coaching_clinic_results enable row level security;

create table public.coaching_clinic_report_shares (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  child_id uuid not null references public.children(id) on delete cascade,
  community_id uuid not null references public.communities(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  granted_by uuid not null references public.profiles(id) on delete restrict,
  granted_at timestamptz not null default pg_catalog.now(),
  revoked_at timestamptz,
  foreign key (clinic_id, child_id)
    references public.coaching_clinic_registrations (clinic_id, child_id) on delete cascade,
  unique (clinic_id, child_id, community_id)
);
create index coaching_clinic_report_shares_student_idx
  on public.coaching_clinic_report_shares (community_id, student_id)
  where revoked_at is null;
alter table public.coaching_clinic_report_shares enable row level security;

-- Clinic data cannot be read or written directly through PostgREST, even by an
-- authenticated client. The RPCs below validate each operation and return only
-- the fields appropriate for that role.
revoke all on public.coaching_clinics, public.coaching_clinic_guest_coaches,
  public.coaching_clinic_registrations, public.coaching_clinic_results,
  public.coaching_clinic_report_shares from public, anon, authenticated;

create or replace function private.can_manage_coaching_clinic(p_community_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null
    and private.has_role(p_community_id, 'admin')
    and private.community_readable(p_community_id);
$$;
revoke all on function private.can_manage_coaching_clinic(uuid) from public, anon, authenticated;

-- Preserve the existing global child identity while allowing its owner to link
-- a Rider only when that owner is already an invited guardian for that Rider.
create or replace function private.enforce_student_child_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_owner uuid;
begin
  if new.child_id is not null then
    select owner_user_id into v_owner from public.children where id = new.child_id;
    if not found or not (
      new.parent_user_id = v_owner
      or exists (
        select 1 from public.student_guardians sg
        join public.memberships m on m.community_id = sg.community_id
          and m.user_id = sg.parent_user_id and m.role = 'parent'::public.member_role
        where sg.student_id = new.id and sg.community_id = new.community_id
          and sg.parent_user_id = v_owner
      )
    ) then
      raise exception using errcode = '23514', message = 'Rider must be linked to a child profile owned by one of the Rider''s guardians.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.protect_student_child_link()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.child_id is distinct from old.child_id
    and not private.is_platform_admin()
    and not private.has_role(new.community_id, 'admin')
    and not (
      new.child_id is not null
      and private.child_owner(new.child_id)
      and private.is_parent_of(new.id)
      and private.community_writable(new.community_id)
    ) then
    raise exception using errcode = '42501', message = 'Only a community admin or the invited guardian who owns the child profile can link this Rider.';
  end if;
  return new;
end;
$$;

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
declare v_clinic_id uuid; v_coach jsonb; v_order integer := 0;
begin
  if not private.can_manage_coaching_clinic(p_host_community_id)
    or not private.community_writable(p_host_community_id) then
    raise exception using errcode = '42501', message = 'Hanya admin komunitas aktif yang dapat membuat Coaching Clinic.';
  end if;
  if p_starts_at <= pg_catalog.now()
    or (p_registration_deadline is not null and p_registration_deadline > p_starts_at)
    or (p_registration_deadline is not null and p_registration_deadline <= pg_catalog.now())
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

  for v_coach in select value from pg_catalog.jsonb_array_elements(coalesce(p_guest_coaches, '[]'::jsonb)) loop
    v_order := v_order + 1;
    insert into public.coaching_clinic_guest_coaches (
      clinic_id, host_community_id, full_name, expertise, bio, sort_order
    ) values (
      v_clinic_id, p_host_community_id,
      pg_catalog.btrim(v_coach->>'full_name'),
      coalesce(v_coach->>'expertise', ''), coalesce(v_coach->>'bio', ''), v_order
    );
  end loop;
  return v_clinic_id;
end;
$$;

create or replace function public.get_my_hosted_coaching_clinics(p_host_community_id uuid)
returns table (
  id uuid, title text, location text, starts_at timestamptz,
  registration_deadline timestamptz, capacity integer, status text,
  registered_count bigint, waitlisted_count bigint, guest_coaches text[]
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_manage_coaching_clinic(p_host_community_id) then
    raise exception using errcode = '42501', message = 'Hanya admin komunitas penyelenggara yang dapat melihat daftar klinik.';
  end if;
  return query
  select c.id, c.title, c.location, c.starts_at, c.registration_deadline, c.capacity, c.status,
    (select pg_catalog.count(*) from public.coaching_clinic_registrations r
      where r.clinic_id = c.id and r.status = 'registered'),
    (select pg_catalog.count(*) from public.coaching_clinic_registrations r
      where r.clinic_id = c.id and r.status = 'waitlisted'),
    coalesce((select pg_catalog.array_agg(g.full_name order by g.sort_order)
      from public.coaching_clinic_guest_coaches g where g.clinic_id = c.id), '{}'::text[])
  from public.coaching_clinics c
  where c.host_community_id = p_host_community_id
  order by c.starts_at desc;
end;
$$;

create or replace function public.get_coaching_clinic_details(p_clinic_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Masuk untuk melihat detail Coaching Clinic.';
  end if;
  select pg_catalog.jsonb_build_object(
    'id', c.id, 'host_community_id', c.host_community_id,
    'host_community_name', cm.name, 'title', c.title, 'details', c.details,
    'location', c.location, 'starts_at', c.starts_at,
    'registration_deadline', c.registration_deadline, 'capacity', c.capacity,
    'status', c.status,
    'guest_coaches', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'full_name', g.full_name, 'expertise', g.expertise, 'bio', g.bio
      ) order by g.sort_order)
      from public.coaching_clinic_guest_coaches g where g.clinic_id = c.id
    ), '[]'::jsonb),
    'my_registrations', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'child_id', r.child_id, 'status', r.status, 'attendance_status', r.attendance_status
      ))
      from public.coaching_clinic_registrations r
      join public.children ch on ch.id = r.child_id and ch.owner_user_id = (select auth.uid())
      where r.clinic_id = c.id and r.status <> 'cancelled'
    ), '[]'::jsonb)
  ) into v_result
  from public.coaching_clinics c
  join public.communities cm on cm.id = c.host_community_id
  where c.id = p_clinic_id
    and (
      (c.status = 'published' and private.community_readable(c.host_community_id))
      or private.can_manage_coaching_clinic(c.host_community_id)
      or exists (
        select 1 from public.coaching_clinic_registrations r
        join public.children ch on ch.id = r.child_id and ch.owner_user_id = (select auth.uid())
        where r.clinic_id = c.id
      )
    );
  if v_result is null then
    raise exception using errcode = 'P0002', message = 'Coaching Clinic tidak ditemukan atau belum tersedia.';
  end if;
  return v_result;
end;
$$;

create or replace function public.register_rider_for_coaching_clinic(p_clinic_id uuid, p_child_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_clinic public.coaching_clinics%rowtype; v_status text; v_count integer;
begin
  if (select auth.uid()) is null or not private.child_owner(p_child_id) then
    raise exception using errcode = '42501', message = 'Pilih profil anak milik akun Anda.';
  end if;
  select * into v_clinic from public.coaching_clinics where id = p_clinic_id for update;
  if not found or v_clinic.status <> 'published'
    or v_clinic.starts_at <= pg_catalog.now()
    or not private.community_writable(v_clinic.host_community_id)
    or (v_clinic.registration_deadline is not null and v_clinic.registration_deadline <= pg_catalog.now()) then
    raise exception using errcode = '22023', message = 'Pendaftaran Coaching Clinic sudah ditutup.';
  end if;
  if exists (
    select 1 from public.children ch where ch.id = p_child_id
      and (ch.archived_at is not null or ch.birth_date > current_date)
  ) then
    raise exception using errcode = '22023', message = 'Profil anak tidak aktif atau tanggal lahirnya belum valid.';
  end if;
  select pg_catalog.count(*)::integer into v_count
  from public.coaching_clinic_registrations r
  where r.clinic_id = p_clinic_id and r.status = 'registered';
  v_status := case when v_clinic.capacity is null or v_count < v_clinic.capacity
    then 'registered' else 'waitlisted' end;
  insert into public.coaching_clinic_registrations (
    clinic_id, host_community_id, child_id, registered_by, status
  ) values (
    v_clinic.id, v_clinic.host_community_id, p_child_id, (select auth.uid()), v_status
  ) on conflict (clinic_id, child_id) do update
    set registered_by = excluded.registered_by,
        status = case when coaching_clinic_registrations.status = 'cancelled'
          then excluded.status else coaching_clinic_registrations.status end,
        attendance_status = case when coaching_clinic_registrations.status = 'cancelled'
          then null else coaching_clinic_registrations.attendance_status end,
        updated_at = case when coaching_clinic_registrations.status = 'cancelled'
          then pg_catalog.now() else coaching_clinic_registrations.updated_at end
  returning status into v_status;
  return v_status;
end;
$$;

create or replace function public.cancel_coaching_clinic_registration(p_clinic_id uuid, p_child_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_clinic public.coaching_clinics%rowtype; v_old_status text; v_promoted uuid;
begin
  if (select auth.uid()) is null or not private.child_owner(p_child_id) then
    raise exception using errcode = '42501', message = 'Hanya wali pemilik profil anak yang dapat membatalkan pendaftaran.';
  end if;
  select * into v_clinic from public.coaching_clinics where id = p_clinic_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Coaching Clinic tidak ditemukan.'; end if;
  if v_clinic.status <> 'published' or v_clinic.starts_at <= pg_catalog.now() then
    raise exception using errcode = '22023', message = 'Pendaftaran tidak dapat dibatalkan setelah klinik dimulai atau ditutup.';
  end if;
  select r.status into v_old_status from public.coaching_clinic_registrations r
    where r.clinic_id = p_clinic_id and r.child_id = p_child_id for update;
  if not found or v_old_status = 'cancelled' then return 'cancelled'; end if;
  update public.coaching_clinic_registrations
    set status = 'cancelled', updated_at = pg_catalog.now()
    where clinic_id = p_clinic_id and child_id = p_child_id;
  if v_old_status = 'registered' and v_clinic.capacity is not null then
    select id into v_promoted from public.coaching_clinic_registrations
      where clinic_id = p_clinic_id and status = 'waitlisted'
      order by created_at, id limit 1 for update;
    if v_promoted is not null then
      update public.coaching_clinic_registrations
        set status = 'registered', updated_at = pg_catalog.now() where id = v_promoted;
    end if;
  end if;
  return 'cancelled';
end;
$$;

create or replace function public.get_coaching_clinic_roster(p_clinic_id uuid)
returns table (
  registration_id uuid, child_name text, child_age integer,
  registration_status text, attendance_status text,
  summary text, strengths text, focus_areas text, home_practice text
)
language plpgsql stable security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat melihat daftar Rider.';
  end if;
  return query
  select r.id, ch.full_name,
    case when ch.birth_date is null then null::integer
      else pg_catalog.date_part('year', age(current_date, ch.birth_date))::integer end,
    r.status, r.attendance_status, res.summary, res.strengths, res.focus_areas, res.home_practice
  from public.coaching_clinic_registrations r
  join public.children ch on ch.id = r.child_id
  left join public.coaching_clinic_results res on res.registration_id = r.id
  where r.clinic_id = p_clinic_id and r.status <> 'cancelled'
  order by case r.status when 'registered' then 0 else 1 end, r.created_at, ch.full_name;
end;
$$;

create or replace function public.set_coaching_clinic_attendance(
  p_clinic_id uuid, p_registration_id uuid, p_attendance_status text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host)
    or not private.community_writable(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat mencatat kehadiran.';
  end if;
  if p_attendance_status is null or p_attendance_status not in ('present', 'absent') then
    raise exception using errcode = '22023', message = 'Status kehadiran tidak valid.';
  end if;
  update public.coaching_clinic_registrations
    set attendance_status = p_attendance_status, updated_at = pg_catalog.now()
    where id = p_registration_id and clinic_id = p_clinic_id and status = 'registered';
  if not found then raise exception using errcode = 'P0002', message = 'Pendaftaran Rider tidak ditemukan.'; end if;
end;
$$;

create or replace function public.save_coaching_clinic_result(
  p_clinic_id uuid, p_registration_id uuid,
  p_summary text, p_strengths text, p_focus_areas text, p_home_practice text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host)
    or not private.community_writable(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat mengisi laporan.';
  end if;
  insert into public.coaching_clinic_results (
    registration_id, summary, strengths, focus_areas, home_practice, recorded_by
  ) select r.id, pg_catalog.btrim(p_summary), coalesce(p_strengths, ''),
      coalesce(p_focus_areas, ''), coalesce(p_home_practice, ''), (select auth.uid())
    from public.coaching_clinic_registrations r
    where r.id = p_registration_id and r.clinic_id = p_clinic_id and r.status <> 'cancelled'
  on conflict (registration_id) do update set
    summary = excluded.summary, strengths = excluded.strengths,
    focus_areas = excluded.focus_areas, home_practice = excluded.home_practice,
    recorded_by = (select auth.uid()), updated_at = pg_catalog.now();
  if not found then raise exception using errcode = 'P0002', message = 'Pendaftaran Rider tidak ditemukan.'; end if;
end;
$$;

create or replace function public.set_coaching_clinic_status(p_clinic_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_host uuid;
begin
  select host_community_id into v_host from public.coaching_clinics where id = p_clinic_id;
  if not found or not private.can_manage_coaching_clinic(v_host)
    or not private.community_writable(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin penyelenggara yang dapat mengubah status klinik.';
  end if;
  if p_status not in ('cancelled', 'completed') then
    raise exception using errcode = '22023', message = 'Status klinik tidak valid.';
  end if;
  update public.coaching_clinics set status = p_status, updated_at = pg_catalog.now()
    where id = p_clinic_id and status = 'published';
  if not found then raise exception using errcode = '22023', message = 'Status klinik sudah ditutup.'; end if;
end;
$$;

create or replace function public.get_my_coaching_clinic_history()
returns table (
  clinic_id uuid, child_id uuid, child_name text, title text,
  host_community_name text, location text, starts_at timestamptz,
  attendance_status text, summary text, strengths text,
  focus_areas text, home_practice text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Masuk untuk melihat riwayat Coaching Clinic.';
  end if;
  return query
  select c.id, r.child_id, ch.full_name, c.title, cm.name, c.location, c.starts_at,
    r.attendance_status, res.summary, res.strengths, res.focus_areas, res.home_practice
  from public.coaching_clinic_registrations r
  join public.children ch on ch.id = r.child_id and ch.owner_user_id = (select auth.uid())
  join public.coaching_clinics c on c.id = r.clinic_id
  join public.communities cm on cm.id = c.host_community_id
  left join public.coaching_clinic_results res on res.registration_id = r.id
  where r.status <> 'cancelled'
  order by c.starts_at desc;
end;
$$;

create or replace function public.get_my_coaching_clinic_link_candidates()
returns table (
  community_id uuid, community_name text, student_id uuid,
  student_name text, my_linked_child_id uuid
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Masuk untuk melihat Rider yang ditautkan.';
  end if;
  return query
  select s.community_id, c.name, s.id, s.name,
    case when private.child_owner(s.child_id) then s.child_id else null end
  from public.student_guardians sg
  join public.memberships m on m.community_id = sg.community_id
    and m.user_id = sg.parent_user_id and m.role = 'parent'::public.member_role
  join public.students s on s.id = sg.student_id and s.community_id = sg.community_id
  join public.communities c on c.id = s.community_id
  where sg.parent_user_id = (select auth.uid()) and s.is_active
    and private.community_readable(s.community_id)
    and (s.child_id is null or private.child_owner(s.child_id))
  order by c.name, s.name;
end;
$$;

create or replace function public.link_my_coaching_clinic_rider(
  p_community_id uuid, p_student_id uuid, p_child_id uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_existing_child uuid;
begin
  if (select auth.uid()) is null or not private.child_owner(p_child_id)
    or not exists (select 1 from public.children ch where ch.id = p_child_id and ch.archived_at is null)
    or not private.has_role(p_community_id, 'parent')
    or not private.community_writable(p_community_id)
    or not private.is_parent_of(p_student_id) then
    raise exception using errcode = '42501', message = 'Hanya wali yang diundang dan memiliki profil anak ini yang dapat menautkan Rider.';
  end if;
  select child_id into v_existing_child from public.students
    where id = p_student_id and community_id = p_community_id and is_active for update;
  if not found then raise exception using errcode = 'P0002', message = 'Rider aktif tidak ditemukan di komunitas ini.'; end if;
  if v_existing_child is not null and v_existing_child <> p_child_id then
    raise exception using errcode = '23505', message = 'Rider sudah tertaut ke profil anak lain. Hubungi admin komunitas.';
  end if;
  update public.students set child_id = p_child_id
    where id = p_student_id and community_id = p_community_id;
end;
$$;

create or replace function public.set_coaching_clinic_report_share(
  p_clinic_id uuid, p_child_id uuid, p_community_id uuid,
  p_student_id uuid, p_share boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.child_owner(p_child_id)
    or not exists (
      select 1 from public.coaching_clinic_registrations r
      join public.coaching_clinics c on c.id = r.clinic_id
      where r.clinic_id = p_clinic_id and r.child_id = p_child_id and r.status <> 'cancelled'
    ) then
    raise exception using errcode = '42501', message = 'Hanya wali peserta klinik yang dapat mengatur izin berbagi laporan.';
  end if;
  if p_share then
    if not exists (
      select 1 from public.coaching_clinic_registrations r
      join public.coaching_clinic_results res on res.registration_id = r.id
      where r.clinic_id = p_clinic_id and r.child_id = p_child_id and r.status <> 'cancelled'
    ) then
      raise exception using errcode = 'P0002', message = 'Laporan klinik belum tersedia untuk dibagikan.';
    end if;
    if not private.has_role(p_community_id, 'parent')
      or not private.is_parent_of(p_student_id)
      or not exists (
        select 1 from public.students s where s.id = p_student_id
          and s.community_id = p_community_id and s.child_id = p_child_id and s.is_active
      ) then
      raise exception using errcode = '42501', message = 'Tautkan profil anak ke Rider komunitas sebelum berbagi laporan.';
    end if;
    insert into public.coaching_clinic_report_shares (
      clinic_id, child_id, community_id, student_id, granted_by, granted_at, revoked_at
    ) values (
      p_clinic_id, p_child_id, p_community_id, p_student_id, (select auth.uid()), pg_catalog.now(), null
    ) on conflict (clinic_id, child_id, community_id) do update
      set student_id = excluded.student_id, granted_by = excluded.granted_by,
        granted_at = pg_catalog.now(), revoked_at = null;
  else
    update public.coaching_clinic_report_shares set revoked_at = pg_catalog.now()
      where clinic_id = p_clinic_id and child_id = p_child_id
        and community_id = p_community_id and granted_by = (select auth.uid())
        and revoked_at is null;
  end if;
end;
$$;

create or replace function public.get_my_coaching_clinic_report_shares()
returns table (
  clinic_id uuid, child_id uuid, community_id uuid,
  student_id uuid, revoked_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Masuk untuk melihat izin berbagi laporan.';
  end if;
  return query
  select sh.clinic_id, sh.child_id, sh.community_id, sh.student_id, sh.revoked_at
  from public.coaching_clinic_report_shares sh
  join public.children ch on ch.id = sh.child_id and ch.owner_user_id = (select auth.uid())
  order by sh.granted_at desc;
end;
$$;

create or replace function public.get_shared_coaching_clinic_reports(
  p_community_id uuid, p_student_id uuid
)
returns table (
  clinic_id uuid, title text, host_community_name text, location text,
  starts_at timestamptz, attendance_status text, summary text,
  strengths text, focus_areas text, home_practice text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.community_readable(p_community_id)
    or not (private.has_role(p_community_id, 'admin') or private.has_role(p_community_id, 'coach'))
    or not exists (select 1 from public.students s where s.id = p_student_id
      and s.community_id = p_community_id) then
    raise exception using errcode = '42501', message = 'Data laporan hanya dapat dilihat staf komunitas untuk Rider di komunitasnya.';
  end if;
  return query
  select c.id, c.title, host.name, c.location, c.starts_at,
    r.attendance_status, res.summary, res.strengths, res.focus_areas, res.home_practice
  from public.coaching_clinic_report_shares sh
  join public.coaching_clinic_registrations r
    on r.clinic_id = sh.clinic_id and r.child_id = sh.child_id
  join public.students student
    on student.id = sh.student_id and student.community_id = sh.community_id
    and student.child_id = sh.child_id
  join public.coaching_clinics c on c.id = sh.clinic_id
  join public.communities host on host.id = c.host_community_id
  join public.coaching_clinic_results res on res.registration_id = r.id
  where sh.community_id = p_community_id and sh.student_id = p_student_id
    and sh.revoked_at is null and r.status <> 'cancelled';
end;
$$;

revoke all on function public.create_coaching_clinic(uuid, text, text, text, timestamptz, timestamptz, integer, jsonb),
  public.get_my_hosted_coaching_clinics(uuid), public.get_coaching_clinic_details(uuid),
  public.register_rider_for_coaching_clinic(uuid, uuid),
  public.cancel_coaching_clinic_registration(uuid, uuid), public.get_coaching_clinic_roster(uuid),
  public.set_coaching_clinic_attendance(uuid, uuid, text),
  public.save_coaching_clinic_result(uuid, uuid, text, text, text, text),
  public.set_coaching_clinic_status(uuid, text), public.get_my_coaching_clinic_history(),
  public.get_my_coaching_clinic_link_candidates(),
  public.get_my_coaching_clinic_report_shares(),
  public.link_my_coaching_clinic_rider(uuid, uuid, uuid),
  public.set_coaching_clinic_report_share(uuid, uuid, uuid, uuid, boolean),
  public.get_shared_coaching_clinic_reports(uuid, uuid)
  from public, anon;
grant execute on function public.create_coaching_clinic(uuid, text, text, text, timestamptz, timestamptz, integer, jsonb),
  public.get_my_hosted_coaching_clinics(uuid), public.get_coaching_clinic_details(uuid),
  public.register_rider_for_coaching_clinic(uuid, uuid),
  public.cancel_coaching_clinic_registration(uuid, uuid), public.get_coaching_clinic_roster(uuid),
  public.set_coaching_clinic_attendance(uuid, uuid, text),
  public.save_coaching_clinic_result(uuid, uuid, text, text, text, text),
  public.set_coaching_clinic_status(uuid, text), public.get_my_coaching_clinic_history(),
  public.get_my_coaching_clinic_link_candidates(),
  public.get_my_coaching_clinic_report_shares(),
  public.link_my_coaching_clinic_rider(uuid, uuid, uuid),
  public.set_coaching_clinic_report_share(uuid, uuid, uuid, uuid, boolean),
  public.get_shared_coaching_clinic_reports(uuid, uuid) to authenticated;

comment on table public.coaching_clinics is
  'Cross-community Coaching Clinic events. These reports do not modify a community curriculum or assessment_results.';
comment on table public.coaching_clinic_report_shares is
  'Per-clinic, per-Rider, per-community sharing grants explicitly controlled by the guardian who owns the child profile.';
