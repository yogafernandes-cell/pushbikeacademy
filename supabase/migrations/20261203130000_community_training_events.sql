-- Community-wide training sessions with per-session RSVP and field grouping.
-- Existing class rosters, sessions, and attendance history remain untouched.

create table public.community_trainings (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  details text not null default '' check (char_length(details) <= 2000),
  starts_at timestamptz not null,
  location text not null default '' check (char_length(location) <= 200),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, community_id)
);
create index community_trainings_community_starts_idx
  on public.community_trainings (community_id, starts_at desc);
alter table public.community_trainings enable row level security;

create table public.community_training_participants (
  community_id uuid not null,
  training_id uuid not null,
  student_id uuid not null references public.students (id) on delete cascade,
  rsvp_status text not null check (rsvp_status in ('attending', 'not_attending')),
  field_category text check (field_category is null or char_length(btrim(field_category)) between 1 and 80),
  attendance_status public.attendance_status,
  responded_by uuid references auth.users (id) on delete set null,
  responded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (training_id, student_id),
  check (rsvp_status = 'attending' or (field_category is null and attendance_status is null)),
  foreign key (training_id, community_id)
    references public.community_trainings (id, community_id) on delete cascade
);
create index community_training_participants_community_student_idx
  on public.community_training_participants (community_id, student_id);
alter table public.community_training_participants enable row level security;

create or replace function private.enforce_community_training_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if not private.community_writable(new.community_id)
    or not (private.has_role(new.community_id, 'admin') or private.has_role(new.community_id, 'coach')) then
    raise exception using errcode = '42501', message = 'Only an active community admin or coach can manage training sessions.';
  end if;

  if tg_op = 'INSERT' then
    if new.starts_at <= pg_catalog.now() then
      raise exception using errcode = '23514', message = 'Training sessions must start in the future.';
    end if;
    if new.cancelled_at is not null then
      raise exception using errcode = '23514', message = 'A training session cannot be created as cancelled.';
    end if;
    new.created_by := (select auth.uid());
    new.created_at := pg_catalog.now();
    new.cancelled_by := null;
  else
    if new.community_id is distinct from old.community_id or new.created_by is distinct from old.created_by then
      raise exception using errcode = '42501', message = 'Training ownership cannot be changed.';
    end if;
    if new.starts_at is distinct from old.starts_at and new.starts_at <= pg_catalog.now() then
      raise exception using errcode = '23514', message = 'Training sessions must remain scheduled in the future.';
    end if;
    if old.starts_at <= pg_catalog.now()
      and (new.title is distinct from old.title or new.details is distinct from old.details
        or new.starts_at is distinct from old.starts_at or new.location is distinct from old.location
        or new.cancelled_at is distinct from old.cancelled_at) then
      raise exception using errcode = '23514', message = 'Past training sessions are read-only.';
    end if;
    if old.cancelled_at is not null and new.cancelled_at is distinct from old.cancelled_at then
      raise exception using errcode = '23514', message = 'Cancelled training sessions cannot be reopened.';
    end if;
    new.created_at := old.created_at;
    if new.cancelled_at is not distinct from old.cancelled_at then
      new.cancelled_by := old.cancelled_by;
    end if;
  end if;

  if tg_op = 'UPDATE' and new.cancelled_at is not null and old.cancelled_at is null then
    new.cancelled_at := pg_catalog.now();
    new.cancelled_by := (select auth.uid());
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
create trigger community_trainings_write_guard
  before insert or update on public.community_trainings
  for each row execute function private.enforce_community_training_write();

create or replace function private.enforce_community_training_participant()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_training public.community_trainings%rowtype;
  v_student_community uuid;
  v_student_active boolean;
  v_is_staff boolean;
  v_is_parent boolean;
begin
  select * into v_training
  from public.community_trainings
  where id = new.training_id and community_id = new.community_id;
  if not found then
    raise exception using errcode = '23503', message = 'Training and community must match.';
  end if;
  select community_id, is_active into v_student_community, v_student_active
  from public.students where id = new.student_id;
  if not found or v_student_community is distinct from new.community_id then
    raise exception using errcode = '23514', message = 'Rider must belong to the training community.';
  end if;

  if (select auth.uid()) is null then
    return new;
  end if;
  v_is_staff := private.is_platform_admin()
    or private.has_role(new.community_id, 'admin')
    or private.has_role(new.community_id, 'coach');
  v_is_parent := private.has_role(new.community_id, 'parent')
    and private.is_parent_of(new.student_id);

  if tg_op = 'INSERT' then
    if not v_is_parent or not v_student_active or v_training.cancelled_at is not null
      or v_training.starts_at <= pg_catalog.now() then
      raise exception using errcode = '42501', message = 'Only a parent can RSVP for their active Rider before training starts.';
    end if;
    if new.field_category is not null or new.attendance_status is not null then
      raise exception using errcode = '42501', message = 'Only community staff can assign a field category or attendance.';
    end if;
    new.responded_by := (select auth.uid());
    new.responded_at := pg_catalog.now();
  else
    if new.community_id is distinct from old.community_id
      or new.training_id is distinct from old.training_id
      or new.student_id is distinct from old.student_id then
      raise exception using errcode = '42501', message = 'Training participant ownership cannot be changed.';
    end if;
    if v_is_parent and new.rsvp_status is distinct from old.rsvp_status then
      if not v_student_active or v_training.cancelled_at is not null
        or v_training.starts_at <= pg_catalog.now()
        or new.field_category is distinct from old.field_category
        or new.attendance_status is distinct from old.attendance_status then
        raise exception using errcode = '42501', message = 'Parents can only update their RSVP before training starts.';
      end if;
      new.responded_by := (select auth.uid());
      new.responded_at := pg_catalog.now();
      if new.rsvp_status = 'not_attending' then
        new.field_category := null;
        new.attendance_status := null;
      end if;
    elsif v_is_parent and not v_is_staff then
      if not v_student_active or v_training.cancelled_at is not null
        or v_training.starts_at <= pg_catalog.now()
        or new.field_category is distinct from old.field_category
        or new.attendance_status is distinct from old.attendance_status then
        raise exception using errcode = '42501', message = 'Parents can only update their RSVP before training starts.';
      end if;
      new.responded_by := (select auth.uid());
      new.responded_at := pg_catalog.now();
      if new.rsvp_status = 'not_attending' then
        new.field_category := null;
        new.attendance_status := null;
      end if;
    elsif v_is_staff and private.community_writable(new.community_id) then
      if new.rsvp_status is distinct from old.rsvp_status then
        raise exception using errcode = '42501', message = 'Only the Rider parent can change an RSVP.';
      end if;
      new.responded_by := old.responded_by;
      new.responded_at := old.responded_at;
    else
      raise exception using errcode = '42501', message = 'Not allowed to update this training participant.';
    end if;
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
create trigger community_training_participants_write_guard
  before insert or update on public.community_training_participants
  for each row execute function private.enforce_community_training_participant();

create policy community_trainings_read_members on public.community_trainings
  for select to authenticated using (
    private.is_platform_admin()
    or (private.community_readable(community_id)
      and (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach') or private.has_role(community_id, 'parent')))
  );
create policy community_trainings_insert_staff on public.community_trainings
  for insert to authenticated with check (
    private.community_writable(community_id)
    and (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'))
  );
create policy community_trainings_update_staff on public.community_trainings
  for update to authenticated
  using (
    private.community_writable(community_id)
    and (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'))
  )
  with check (
    private.community_writable(community_id)
    and (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'))
  );

create policy community_training_participants_read_scoped on public.community_training_participants
  for select to authenticated using (
    private.is_platform_admin()
    or (private.community_readable(community_id)
      and ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'))
        or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id))))
  );
create policy community_training_participants_insert_parent on public.community_training_participants
  for insert to authenticated with check (
    private.community_writable(community_id)
    and private.has_role(community_id, 'parent')
    and private.is_parent_of(student_id)
  );
create policy community_training_participants_update_scoped on public.community_training_participants
  for update to authenticated
  using (
    private.community_readable(community_id)
    and ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'))
      or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id)))
  )
  with check (
    private.community_writable(community_id)
    and ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'))
      or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id)))
  );

create or replace function public.get_community_training_roster(p_community_id uuid)
returns table (
  training_id uuid,
  student_id uuid,
  student_name text,
  rsvp_status text,
  field_category text,
  attendance_status public.attendance_status
)
language sql stable security definer set search_path = ''
as $$
  select p.training_id, p.student_id, s.name, p.rsvp_status, p.field_category, p.attendance_status
  from public.community_training_participants p
  join public.students s on s.id = p.student_id and s.community_id = p.community_id
  where p.community_id = p_community_id
    and private.community_readable(p_community_id)
    and (private.is_platform_admin()
      or private.has_role(p_community_id, 'admin')
      or private.has_role(p_community_id, 'coach'))
  order by p.training_id, s.name;
$$;

revoke all on public.community_trainings, public.community_training_participants from anon, authenticated;
grant select, insert, update on public.community_trainings to authenticated;
grant select, insert, update on public.community_training_participants to authenticated;
revoke all on function private.enforce_community_training_write(), private.enforce_community_training_participant()
  from public, anon, authenticated;
revoke all on function public.get_community_training_roster(uuid) from public, anon, authenticated;
grant execute on function public.get_community_training_roster(uuid) to authenticated;

comment on table public.community_trainings is 'Community-wide training sessions. Past sessions remain available as history; cancellation is soft.';
comment on table public.community_training_participants is 'Per-session Rider RSVP, field category, and attendance. Parents see only their own Rider rows.';
