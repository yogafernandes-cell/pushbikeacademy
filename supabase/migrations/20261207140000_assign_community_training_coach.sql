-- Give every newly scheduled community training one responsible Coach.
-- Existing schedules created by Coaches are assigned to their creator; older
-- admin-created schedules remain unassigned and keep their legacy staff access.

alter table public.community_trainings
  add column coach_user_id uuid references public.profiles(id) on delete set null;

create index community_trainings_community_coach_starts_idx
  on public.community_trainings (community_id, coach_user_id, starts_at desc);

update public.community_trainings t
set coach_user_id = t.created_by
where exists (
  select 1
  from public.memberships m
  where m.community_id = t.community_id
    and m.user_id = t.created_by
    and m.role = 'coach'::public.member_role
);

create or replace function private.enforce_community_training_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean;
  v_is_coach boolean;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  v_is_admin := private.has_role(new.community_id, 'admin');
  v_is_coach := private.has_role(new.community_id, 'coach');
  if not private.community_writable(new.community_id) or not (v_is_admin or v_is_coach) then
    raise exception using errcode = '42501', message = 'Only an active community admin or coach can manage training sessions.';
  end if;

  if tg_op = 'INSERT' then
    if new.starts_at <= pg_catalog.now() then
      raise exception using errcode = '23514', message = 'Training sessions must start in the future.';
    end if;
    if new.cancelled_at is not null then
      raise exception using errcode = '23514', message = 'A training session cannot be created as cancelled.';
    end if;
    if v_is_coach and not v_is_admin then
      if new.coach_user_id is null then
        new.coach_user_id := (select auth.uid());
      end if;
      if new.coach_user_id is distinct from (select auth.uid()) then
        raise exception using errcode = '42501', message = 'A coach can only create a session assigned to themselves.';
      end if;
    end if;
    if new.coach_user_id is null or not exists (
      select 1
      from public.memberships m
      where m.community_id = new.community_id
        and m.user_id = new.coach_user_id
        and m.role = 'coach'::public.member_role
    ) then
      raise exception using errcode = '23514', message = 'Choose an active coach from this community for the training session.';
    end if;
    new.created_by := (select auth.uid());
    new.created_at := pg_catalog.now();
    new.cancelled_by := null;
  else
    if new.community_id is distinct from old.community_id or new.created_by is distinct from old.created_by then
      raise exception using errcode = '42501', message = 'Training ownership cannot be changed.';
    end if;
    if new.coach_user_id is distinct from old.coach_user_id and not v_is_admin then
      raise exception using errcode = '42501', message = 'Only an admin can reassign the responsible coach.';
    end if;
    if new.coach_user_id is not null and not exists (
      select 1
      from public.memberships m
      where m.community_id = new.community_id
        and m.user_id = new.coach_user_id
        and m.role = 'coach'::public.member_role
    ) then
      raise exception using errcode = '23514', message = 'The responsible coach must be an active coach in this community.';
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

drop policy if exists community_trainings_read_members on public.community_trainings;
create policy community_trainings_read_members on public.community_trainings
  for select to authenticated using (
    private.is_platform_admin()
    or (private.community_readable(community_id)
      and (
        private.has_role(community_id, 'admin')
        or private.has_role(community_id, 'parent')
        or (private.has_role(community_id, 'coach')
          and (coach_user_id = (select auth.uid()) or coach_user_id is null))
      ))
  );

drop policy if exists community_trainings_insert_staff on public.community_trainings;
create policy community_trainings_insert_staff on public.community_trainings
  for insert to authenticated with check (
    private.community_writable(community_id)
    and (
      private.has_role(community_id, 'admin')
      or (private.has_role(community_id, 'coach') and coach_user_id = (select auth.uid()))
    )
  );

drop policy if exists community_trainings_update_staff on public.community_trainings;
create policy community_trainings_update_staff on public.community_trainings
  for update to authenticated
  using (
    private.community_writable(community_id)
    and (
      private.has_role(community_id, 'admin')
      or (private.has_role(community_id, 'coach')
        and (coach_user_id = (select auth.uid()) or coach_user_id is null))
    )
  )
  with check (
    private.community_writable(community_id)
    and (
      private.has_role(community_id, 'admin')
      or (private.has_role(community_id, 'coach')
        and (coach_user_id = (select auth.uid()) or coach_user_id is null))
    )
  );

drop policy if exists community_training_participants_read_scoped on public.community_training_participants;
create policy community_training_participants_read_scoped on public.community_training_participants
  for select to authenticated using (
    private.is_platform_admin()
    or (private.community_readable(community_id)
      and (
        private.has_role(community_id, 'admin')
        or (private.has_role(community_id, 'coach') and exists (
          select 1 from public.community_trainings t
          where t.id = community_training_participants.training_id
            and t.community_id = community_training_participants.community_id
            and (t.coach_user_id = (select auth.uid()) or t.coach_user_id is null)
        ))
        or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id))
      ))
  );

drop policy if exists community_training_participants_update_scoped on public.community_training_participants;
create policy community_training_participants_update_scoped on public.community_training_participants
  for update to authenticated
  using (
    private.community_readable(community_id)
    and (
      private.has_role(community_id, 'admin')
      or (private.has_role(community_id, 'coach') and exists (
        select 1 from public.community_trainings t
        where t.id = community_training_participants.training_id
          and t.community_id = community_training_participants.community_id
          and (t.coach_user_id = (select auth.uid()) or t.coach_user_id is null)
      ))
      or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id))
    )
  )
  with check (
    private.community_writable(community_id)
    and (
      private.has_role(community_id, 'admin')
      or (private.has_role(community_id, 'coach') and exists (
        select 1 from public.community_trainings t
        where t.id = community_training_participants.training_id
          and t.community_id = community_training_participants.community_id
          and (t.coach_user_id = (select auth.uid()) or t.coach_user_id is null)
      ))
      or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id))
    )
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
language sql
stable
security definer
set search_path = ''
as $$
  select p.training_id, p.student_id, s.name, p.rsvp_status, p.field_category, p.attendance_status
  from public.community_training_participants p
  join public.students s on s.id = p.student_id and s.community_id = p.community_id
  join public.community_trainings t on t.id = p.training_id and t.community_id = p.community_id
  where p.community_id = p_community_id
    and private.community_readable(p_community_id)
    and (
      private.is_platform_admin()
      or private.has_role(p_community_id, 'admin')
      or (private.has_role(p_community_id, 'coach')
        and (t.coach_user_id = (select auth.uid()) or t.coach_user_id is null))
    )
  order by p.training_id, s.name;
$$;

create or replace function public.get_community_training_coaches(p_community_id uuid)
returns table (user_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not private.community_readable(p_community_id)
    or not (
      private.has_role(p_community_id, 'admin')
      or private.has_role(p_community_id, 'coach')
      or private.has_role(p_community_id, 'parent')
    ) then
    raise exception using errcode = '42501', message = 'Only community members can view its coach directory.';
  end if;

  return query
  select m.user_id, coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Coach')
  from public.memberships m
  join public.profiles p on p.id = m.user_id
  where m.community_id = p_community_id
    and m.role = 'coach'::public.member_role
  order by p.full_name nulls last, m.user_id;
end;
$$;

revoke all on function public.get_community_training_coaches(uuid) from public, anon;
grant execute on function public.get_community_training_coaches(uuid) to authenticated;

comment on column public.community_trainings.coach_user_id is
  'The single community Coach responsible for this training. Null is retained only for legacy schedules created before assignments were introduced.';
comment on function public.get_community_training_coaches(uuid) is
  'Returns only Coach IDs and display names for the authenticated caller''s readable community.';
comment on function public.get_community_training_roster(uuid) is
  'Returns the participant roster to admins and to the Coach assigned to each training; legacy unassigned trainings remain visible to community Coaches.';
