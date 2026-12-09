-- QR check-in belongs to a scheduled community training event. Guardians who
-- RSVP to attend are marked present by scanning; unscanned attendees are
-- finalized as absent two hours after the scheduled start.

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create table public.community_training_checkin_codes (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{32}$'),
  community_id uuid not null,
  training_id uuid not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default pg_catalog.now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at),
  foreign key (training_id, community_id)
    references public.community_trainings (id, community_id) on delete cascade
);
create unique index community_training_checkin_codes_active_training_idx
  on public.community_training_checkin_codes (training_id)
  where revoked_at is null;
alter table public.community_training_checkin_codes enable row level security;
revoke all on public.community_training_checkin_codes from public, anon, authenticated;

create table public.community_training_checkins (
  community_id uuid not null,
  training_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  status public.attendance_status not null check (status in ('present', 'absent')),
  source text not null check (source in ('guardian_qr', 'auto_absent')),
  recorded_by uuid references public.profiles(id) on delete set null,
  recorded_at timestamptz not null default pg_catalog.now(),
  primary key (training_id, student_id),
  foreign key (training_id, community_id)
    references public.community_trainings (id, community_id) on delete cascade
);
create index community_training_checkins_community_training_idx
  on public.community_training_checkins (community_id, training_id, status);
alter table public.community_training_checkins enable row level security;
revoke all on public.community_training_checkins from public, anon, authenticated;

-- The scheduled job runs every minute. A two-hour window matches the existing
-- attendance QR lifetime and gives the training an explicit automatic close.
create or replace function private.finalize_community_training_attendance()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.community_training_checkins (
    community_id, training_id, student_id, status, source, recorded_by, recorded_at
  )
  select p.community_id, p.training_id, p.student_id,
    'absent'::public.attendance_status, 'auto_absent', null, pg_catalog.now()
  from public.community_training_participants p
  join public.community_trainings t
    on t.id = p.training_id and t.community_id = p.community_id
  where p.rsvp_status = 'attending'
    and p.attendance_status is null
    and t.cancelled_at is null
    and t.starts_at + interval '2 hours' <= pg_catalog.now()
    and not exists (
      select 1 from public.community_training_checkins a
      where a.training_id = p.training_id and a.student_id = p.student_id
    )
  on conflict (training_id, student_id) do nothing;
end;
$$;
revoke all on function private.finalize_community_training_attendance()
  from public, anon, authenticated;

do $$
declare v_job_id bigint;
begin
  select jobid into v_job_id from cron.job
    where jobname = 'community-training-auto-absence';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'community-training-auto-absence',
    '* * * * *',
    'select private.finalize_community_training_attendance();'
  );
end;
$$;

create or replace function public.create_community_training_checkin_code(p_training_id uuid)
returns table (checkin_code text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_training public.community_trainings%rowtype;
  v_code text := pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')
    || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  v_expires_at timestamptz;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Masuk untuk menampilkan QR absensi latihan.';
  end if;

  select * into v_training
  from public.community_trainings t
  where t.id = p_training_id
  for update;
  if not found or v_training.cancelled_at is not null
    or not private.community_writable(v_training.community_id)
    or not (
      private.has_role(v_training.community_id, 'admin')
      or (private.has_role(v_training.community_id, 'coach')
        and (v_training.coach_user_id = v_user_id or v_training.coach_user_id is null))
    ) then
    raise exception using errcode = '42501', message = 'Hanya admin atau Coach yang berwenang atas jadwal ini yang dapat membuat QR.';
  end if;

  v_expires_at := v_training.starts_at + interval '2 hours';
  if (v_training.starts_at at time zone 'Asia/Jakarta')::date
      <> (pg_catalog.now() at time zone 'Asia/Jakarta')::date
    or pg_catalog.now() < v_training.starts_at
    or pg_catalog.now() >= v_expires_at then
    raise exception using errcode = '22023', message = 'QR hanya tersedia saat latihan berlangsung dan berakhir dua jam setelah jadwal mulai.';
  end if;

  update public.community_training_checkin_codes c
  set revoked_at = pg_catalog.now()
  where c.training_id = p_training_id and c.revoked_at is null;

  insert into public.community_training_checkin_codes (
    token_hash, community_id, training_id, created_by, expires_at
  ) values (
    pg_catalog.md5(v_code), v_training.community_id, v_training.id,
    v_user_id, v_expires_at
  );

  return query select v_code, v_expires_at;
end;
$$;

create or replace function public.get_community_training_checkin_students(p_checkin_code text)
returns table (
  community_name text, training_id uuid, training_title text,
  starts_at timestamptz, student_id uuid, student_name text,
  expires_at timestamptz, attendance_status public.attendance_status
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or pg_catalog.length(coalesce(p_checkin_code, '')) <> 64
    or not exists (
      select 1 from public.community_training_checkin_codes code
      join public.community_trainings t
        on t.id = code.training_id and t.community_id = code.community_id
      where code.token_hash = pg_catalog.md5(p_checkin_code)
        and code.revoked_at is null and code.expires_at > pg_catalog.now()
        and t.cancelled_at is null and pg_catalog.now() >= t.starts_at
        and private.community_writable(code.community_id)
        and private.has_role(code.community_id, 'parent')
    ) then
    return;
  end if;

  return query
  select c.name, t.id, t.title, t.starts_at, s.id, s.name, code.expires_at, a.status
  from public.community_training_checkin_codes code
  join public.community_trainings t
    on t.id = code.training_id and t.community_id = code.community_id
  join public.communities c on c.id = code.community_id
  join public.community_training_participants p
    on p.training_id = t.id and p.community_id = t.community_id
    and p.rsvp_status = 'attending'
  join public.students s on s.id = p.student_id and s.community_id = p.community_id
    and s.is_active
  join public.student_guardians sg on sg.student_id = s.id
    and sg.community_id = s.community_id and sg.parent_user_id = (select auth.uid())
  left join public.community_training_checkins a
    on a.training_id = p.training_id and a.student_id = p.student_id
      and a.community_id = p.community_id
  where code.token_hash = pg_catalog.md5(p_checkin_code)
    and code.revoked_at is null and code.expires_at > pg_catalog.now()
    and t.cancelled_at is null and pg_catalog.now() >= t.starts_at
    and private.community_writable(code.community_id)
  order by s.name;
end;
$$;

create or replace function public.submit_community_training_checkin(
  p_checkin_code text, p_student_id uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_code public.community_training_checkin_codes%rowtype;
  v_training public.community_trainings%rowtype;
begin
  if (select auth.uid()) is null or pg_catalog.length(coalesce(p_checkin_code, '')) <> 64 then
    raise exception using errcode = '42501', message = 'Masuk sebagai wali untuk mencatat kehadiran.';
  end if;

  select * into v_code
  from public.community_training_checkin_codes code
  where code.token_hash = pg_catalog.md5(p_checkin_code)
    and code.revoked_at is null and code.expires_at > pg_catalog.now()
  for update;
  if not found then
    raise exception using errcode = '22023', message = 'QR latihan sudah kedaluwarsa atau tidak berlaku.';
  end if;

  select * into v_training
  from public.community_trainings t
  where t.id = v_code.training_id and t.community_id = v_code.community_id;
  if not found or v_training.cancelled_at is not null
    or pg_catalog.now() < v_training.starts_at
    or pg_catalog.now() >= v_training.starts_at + interval '2 hours'
    or not private.community_writable(v_code.community_id)
    or not private.has_role(v_code.community_id, 'parent')
    or not exists (
      select 1 from public.community_training_participants p
      join public.students s on s.id = p.student_id and s.community_id = p.community_id
      join public.student_guardians sg on sg.student_id = s.id
        and sg.community_id = s.community_id and sg.parent_user_id = (select auth.uid())
      where p.community_id = v_code.community_id and p.training_id = v_code.training_id
        and p.student_id = p_student_id and p.rsvp_status = 'attending' and s.is_active
    ) then
    raise exception using errcode = '42501', message = 'Rider harus aktif, tertaut ke akun wali, dan sudah RSVP Ikut latihan.';
  end if;

  insert into public.community_training_checkins (
    community_id, training_id, student_id, status, source, recorded_by, recorded_at
  ) values (
    v_code.community_id, v_code.training_id, p_student_id,
    'present'::public.attendance_status, 'guardian_qr', (select auth.uid()), pg_catalog.now()
  ) on conflict (training_id, student_id) do update set
    status = 'present'::public.attendance_status,
    source = 'guardian_qr', recorded_by = (select auth.uid()), recorded_at = pg_catalog.now();
end;
$$;

create or replace function public.get_my_community_training_responses(
  p_community_id uuid, p_training_ids uuid[]
)
returns table (
  training_id uuid, student_id uuid, rsvp_status text,
  attendance_status public.attendance_status, field_category text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.community_readable(p_community_id)
    or not private.has_role(p_community_id, 'parent') then
    raise exception using errcode = '42501', message = 'Hanya wali komunitas yang dapat melihat jawaban latihan Rider-nya.';
  end if;
  return query
  select p.training_id, p.student_id, p.rsvp_status,
    coalesce(a.status, p.attendance_status), p.field_category
  from public.community_training_participants p
  left join public.community_training_checkins a
    on a.training_id = p.training_id and a.student_id = p.student_id
      and a.community_id = p.community_id
  where p.community_id = p_community_id
    and p.training_id = any(coalesce(p_training_ids, '{}'::uuid[]))
    and private.is_parent_of(p.student_id);
end;
$$;

create or replace function public.respond_to_community_training(
  p_training_id uuid, p_student_id uuid, p_rsvp_status text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_community_id uuid;
begin
  if p_rsvp_status is null or p_rsvp_status not in ('attending', 'not_attending')
    or (select auth.uid()) is null then
    raise exception using errcode = '22023', message = 'Jawaban latihan tidak valid.';
  end if;
  select t.community_id into v_community_id
  from public.community_trainings t
  where t.id = p_training_id and t.cancelled_at is null
    and t.starts_at > pg_catalog.now()
    and private.community_writable(t.community_id)
    and private.has_role(t.community_id, 'parent')
    and private.is_parent_of(p_student_id)
    and exists (select 1 from public.students s
      where s.id = p_student_id and s.community_id = t.community_id and s.is_active);
  if not found then
    raise exception using errcode = '42501', message = 'Rider aktif yang tertaut atau jadwal yang masih terbuka tidak ditemukan.';
  end if;

  insert into public.community_training_participants (
    community_id, training_id, student_id, rsvp_status
  ) values (v_community_id, p_training_id, p_student_id, p_rsvp_status)
  on conflict (training_id, student_id) do update set
    rsvp_status = excluded.rsvp_status,
    responded_by = (select auth.uid()),
    responded_at = pg_catalog.now(), updated_at = pg_catalog.now();
end;
$$;

-- QR and scheduled auto-absence are the only new attendance writers. Keep the
-- participant table readable and RSVP/category updates scoped, while removing
-- direct attendance edits through PostgREST.
revoke insert, update on public.community_training_participants from public, anon, authenticated;
grant update (field_category) on public.community_training_participants to authenticated;

create or replace function public.get_community_training_roster(p_community_id uuid)
returns table (
  training_id uuid, student_id uuid, student_name text, rsvp_status text,
  field_category text, attendance_status public.attendance_status
)
language sql stable security definer set search_path = ''
as $$
  select p.training_id, p.student_id, s.name, p.rsvp_status, p.field_category,
    coalesce(a.status, p.attendance_status)
  from public.community_training_participants p
  join public.students s on s.id = p.student_id and s.community_id = p.community_id
  join public.community_trainings t on t.id = p.training_id and t.community_id = p.community_id
  left join public.community_training_checkins a
    on a.training_id = p.training_id and a.student_id = p.student_id
      and a.community_id = p.community_id
  where p.community_id = p_community_id
    and private.community_readable(p_community_id)
    and (private.is_platform_admin() or private.has_role(p_community_id, 'admin')
      or (private.has_role(p_community_id, 'coach')
        and (t.coach_user_id = (select auth.uid()) or t.coach_user_id is null)))
  order by p.training_id, s.name;
$$;

revoke all on function public.create_community_training_checkin_code(uuid),
  public.get_community_training_checkin_students(text),
  public.submit_community_training_checkin(text, uuid),
  public.get_my_community_training_responses(uuid, uuid[]),
  public.respond_to_community_training(uuid, uuid, text)
  from public, anon;
grant execute on function public.create_community_training_checkin_code(uuid),
  public.get_community_training_checkin_students(text),
  public.submit_community_training_checkin(text, uuid),
  public.get_my_community_training_responses(uuid, uuid[]),
  public.respond_to_community_training(uuid, uuid, text)
  to authenticated;

comment on table public.community_training_checkin_codes is
  'Hashed short-lived QR codes scoped to one scheduled community training.';
comment on table public.community_training_checkins is
  'Automatic guardian QR presence and scheduled absent results for RSVP-attending Riders.';
