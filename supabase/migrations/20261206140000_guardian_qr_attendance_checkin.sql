-- Let authenticated guardians check in linked, enrolled Riders using a
-- short-lived code created by the assigned coach or a community admin.
-- Rollback: revoke/drop the three RPCs, then drop attendance_checkin_codes;
-- existing attendance rows remain in place.
create table public.attendance_checkin_codes (
  token_hash text primary key,
  community_id uuid not null references public.communities(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default pg_catalog.now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint attendance_checkin_codes_expiry_check check (expires_at > created_at)
);

create index attendance_checkin_codes_session_idx
  on public.attendance_checkin_codes (session_id, expires_at desc);

alter table public.attendance_checkin_codes enable row level security;
revoke all on public.attendance_checkin_codes from public, anon, authenticated;

create or replace function public.create_attendance_checkin_code(
  p_community_id uuid,
  p_class_id uuid
)
returns table (checkin_code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_today date := (pg_catalog.now() at time zone 'Asia/Jakarta')::date;
  v_session_id uuid;
  v_class_coach_id uuid;
  v_actual_coach_id uuid;
  v_code text := pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')
    || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  v_expires_at timestamptz := pg_catalog.now() + interval '2 hours';
begin
  if v_user_id is null
    or (not private.has_role(p_community_id, 'admin')
      and not private.has_role(p_community_id, 'coach'))
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Hanya coach atau admin aktif yang dapat membuat QR absensi.';
  end if;

  select c.coach_user_id into v_class_coach_id
  from public.classes c
  where c.id = p_class_id
    and c.community_id = p_community_id
    and c.is_active;
  if not found then
    raise exception using errcode = 'P0002', message = 'Kelas aktif tidak ditemukan di komunitas ini.';
  end if;

  insert into public.sessions (community_id, class_id, session_date)
  values (p_community_id, p_class_id, v_today)
  on conflict (class_id, session_date) do nothing;

  select s.id, s.actual_coach_user_id into v_session_id, v_actual_coach_id
  from public.sessions s
  where s.community_id = p_community_id
    and s.class_id = p_class_id
    and s.session_date = v_today;

  if not private.has_role(p_community_id, 'admin')
    and v_class_coach_id is distinct from v_user_id
    and v_actual_coach_id is distinct from v_user_id then
    raise exception using errcode = '42501', message = 'QR hanya dapat dibuat oleh coach yang bertugas di kelas ini.';
  end if;

  update public.attendance_checkin_codes
  set revoked_at = pg_catalog.now()
  where session_id = v_session_id and revoked_at is null;

  insert into public.attendance_checkin_codes (
    token_hash, community_id, session_id, created_by, expires_at
  ) values (
    pg_catalog.md5(v_code), p_community_id, v_session_id, v_user_id, v_expires_at
  );

  return query select v_code, v_expires_at;
end;
$$;

revoke all on function public.create_attendance_checkin_code(uuid, uuid) from public, anon;
grant execute on function public.create_attendance_checkin_code(uuid, uuid) to authenticated;

create or replace function public.get_attendance_checkin_students(p_checkin_code text)
returns table (
  community_name text,
  class_name text,
  session_date date,
  student_id uuid,
  student_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, cl.name, s.session_date, st.id, st.name
  from public.attendance_checkin_codes code
  join public.sessions s on s.id = code.session_id and s.community_id = code.community_id
  join public.communities c on c.id = code.community_id
  join public.classes cl on cl.id = s.class_id and cl.community_id = s.community_id
  join public.enrollments e on e.class_id = cl.id and e.community_id = cl.community_id
  join public.students st on st.id = e.student_id and st.community_id = e.community_id
  join public.student_guardians sg on sg.student_id = st.id
    and sg.community_id = st.community_id and sg.parent_user_id = (select auth.uid())
  join public.memberships guardian on guardian.community_id = sg.community_id
    and guardian.user_id = sg.parent_user_id and guardian.role = 'parent'::public.member_role
  where (select auth.uid()) is not null
    and pg_catalog.length(p_checkin_code) = 64
    and code.token_hash = pg_catalog.md5(p_checkin_code)
    and code.revoked_at is null
    and code.expires_at > pg_catalog.now()
    and s.session_date = (pg_catalog.now() at time zone 'Asia/Jakarta')::date
    and cl.is_active
    and st.is_active
    and private.community_writable(code.community_id)
  order by st.name;
$$;

revoke all on function public.get_attendance_checkin_students(text) from public, anon;
grant execute on function public.get_attendance_checkin_students(text) to authenticated;

create or replace function public.submit_attendance_checkin(
  p_checkin_code text,
  p_student_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code public.attendance_checkin_codes%rowtype;
begin
  if (select auth.uid()) is null or pg_catalog.length(p_checkin_code) <> 64 then
    raise exception using errcode = '42501', message = 'Silakan masuk sebagai wali untuk melanjutkan absensi.';
  end if;

  select * into v_code
  from public.attendance_checkin_codes code
  where code.token_hash = pg_catalog.md5(p_checkin_code)
    and code.revoked_at is null
    and code.expires_at > pg_catalog.now()
  for update;
  if not found then
    raise exception using errcode = '22023', message = 'QR absensi sudah kedaluwarsa atau tidak berlaku.';
  end if;

  if not private.has_role(v_code.community_id, 'parent')
    or not private.community_writable(v_code.community_id)
    or not exists (
      select 1
      from public.sessions s
      join public.classes cl on cl.id = s.class_id and cl.community_id = s.community_id and cl.is_active
      join public.enrollments e on e.class_id = cl.id and e.community_id = cl.community_id
      join public.students st on st.id = e.student_id and st.community_id = e.community_id
      join public.student_guardians sg on sg.student_id = st.id
        and sg.community_id = st.community_id
      where s.id = v_code.session_id
        and s.community_id = v_code.community_id
        and s.session_date = (pg_catalog.now() at time zone 'Asia/Jakarta')::date
        and st.id = p_student_id
        and st.is_active
        and sg.parent_user_id = (select auth.uid())
    ) then
    raise exception using errcode = '42501', message = 'Rider tidak terhubung ke akun wali atau tidak terdaftar di kelas ini.';
  end if;

  insert into public.attendances (community_id, session_id, student_id, status, recorded_by)
  values (v_code.community_id, v_code.session_id, p_student_id, 'present'::public.attendance_status, (select auth.uid()))
  on conflict (session_id, student_id) do update
    set status = 'present'::public.attendance_status,
        recorded_by = excluded.recorded_by;
end;
$$;

revoke all on function public.submit_attendance_checkin(text, uuid) from public, anon;
grant execute on function public.submit_attendance_checkin(text, uuid) to authenticated;

comment on table public.attendance_checkin_codes is
  'Hashed, expiring QR credentials for guardian check-in. Raw codes are returned once by the coach RPC and never readable through table access.';
