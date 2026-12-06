-- Limit parent profile reads to the signed-in guardian's own profile. Staff can
-- still read profiles in communities where they serve as admin or coach.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_platform_admin()
    or exists (
      select 1
      from public.memberships viewer
      join public.memberships subject
        on subject.community_id = viewer.community_id
      where viewer.user_id = (select auth.uid())
        and subject.user_id = profiles.id
        and viewer.role in ('admin'::public.member_role, 'coach'::public.member_role)
        and private.community_readable(viewer.community_id)
    )
  );

-- This helper was only needed by the previous profile RLS policy. It is not a
-- client API and should not remain directly callable by authenticated users.
revoke all on function private.shares_readable_community_with(uuid)
  from public, anon, authenticated;

-- Keep admin reads available in read-only communities, but require a writable
-- community for every change, including DELETE (which only evaluates USING).
drop policy if exists student_guardians_manage_admin on public.student_guardians;

create policy student_guardians_read_admin on public.student_guardians
  for select to authenticated
  using (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_readable(community_id))
  );

create policy student_guardians_insert_admin on public.student_guardians
  for insert to authenticated
  with check (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_writable(community_id))
  );

create policy student_guardians_update_admin on public.student_guardians
  for update to authenticated
  using (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_writable(community_id))
  )
  with check (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_writable(community_id))
  );

create policy student_guardians_delete_admin on public.student_guardians
  for delete to authenticated
  using (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_writable(community_id))
  );
