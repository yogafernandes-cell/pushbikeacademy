-- Limit Coach access to Riders in assigned classes or sessions explicitly
-- marked with actual_coach_user_id. Community admins retain full access.
create or replace function private.coaches_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    where c.id = p_class_id
      and private.has_role(c.community_id, 'coach')
      and (
        c.coach_user_id = (select auth.uid())
        or exists (
          select 1 from public.sessions s
          where s.class_id = c.id
            and s.community_id = c.community_id
            and s.actual_coach_user_id = (select auth.uid())
        )
      )
  );
$$;

revoke all on function private.coaches_class(uuid) from public, anon;
grant execute on function private.coaches_class(uuid) to authenticated;

create or replace function private.coaches_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.classes c on c.id = e.class_id and c.community_id = e.community_id
    where e.student_id = p_student_id
      and private.coaches_class(c.id)
  );
$$;

revoke all on function private.coaches_student(uuid) from public, anon;
grant execute on function private.coaches_student(uuid) to authenticated;

-- Remove community-wide substitute policies. The core scoped policies already
-- use coaches_student; these additional policies allow only assigned sessions.
drop policy if exists classes_select_coach_community on public.classes;
create policy classes_read_coach_substitute on public.classes
  for select to authenticated
  using (
    private.has_role(community_id, 'coach')
    and private.community_readable(community_id)
    and exists (
      select 1 from public.sessions s
      where s.class_id = classes.id
        and s.community_id = classes.community_id
        and s.actual_coach_user_id = (select auth.uid())
    )
  );

drop policy if exists enrollments_select_coach_community on public.enrollments;

drop policy if exists sessions_coach_community on public.sessions;
create policy sessions_read_coach_substitute on public.sessions
  for select to authenticated
  using (
    private.has_role(community_id, 'coach')
    and private.community_readable(community_id)
    and actual_coach_user_id = (select auth.uid())
  );

drop policy if exists attendances_coach_community on public.attendances;

-- Private Rider photos follow the same assigned-class scope as student rows.
drop policy if exists student_photos_read_member on storage.objects;
create policy student_photos_read_member on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-photos'
    and pg_catalog.cardinality(storage.foldername(name)) = 2
    and exists (
      select 1 from public.students s
      where s.community_id::text = (storage.foldername(name))[1]
        and s.id::text = (storage.foldername(name))[2]
        and private.community_readable(s.community_id)
        and (
          private.has_role(s.community_id, 'admin')
          or private.coaches_student(s.id)
          or private.is_parent_of(s.id)
        )
    )
  );

-- Coaches may read their own profile; member directory access belongs to admins.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_platform_admin()
    or exists (
      select 1
      from public.memberships viewer
      join public.memberships subject on subject.community_id = viewer.community_id
      where viewer.user_id = (select auth.uid())
        and subject.user_id = profiles.id
        and viewer.role = 'admin'::public.member_role
        and private.community_readable(viewer.community_id)
    )
  );

comment on function private.coaches_student(uuid) is
  'True only when the current coach is assigned to a Rider class or is the explicitly recorded coach for a session in that class.';

-- Curriculum structure is managed by admins; coaches can read it for scoring.
drop policy if exists curricula_insert_coach on public.curricula;
drop policy if exists curricula_update_coach on public.curricula;
drop policy if exists levels_write_coach on public.levels;
drop policy if exists skills_write_coach on public.skills;
drop policy if exists indicators_write_coach on public.indicators;
