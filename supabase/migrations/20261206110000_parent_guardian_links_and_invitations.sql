-- Allow multiple guardians per Rider and keep invite status per guardian/Rider.
-- The legacy students.parent_user_id column stays in place during this transition.

create table if not exists public.student_guardians (
  community_id uuid not null references public.communities(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  parent_user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid references public.profiles(id) on delete set null,
  invite_sent_at timestamptz,
  invite_expires_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (student_id, parent_user_id),
  constraint student_guardians_invite_expiry_check
    check (invite_expires_at is null or invite_sent_at is not null)
);

create index if not exists student_guardians_community_parent_idx
  on public.student_guardians (community_id, parent_user_id);

alter table public.student_guardians enable row level security;

insert into public.student_guardians (community_id, student_id, parent_user_id)
select s.community_id, s.id, s.parent_user_id
from public.students s
where s.parent_user_id is not null
on conflict (student_id, parent_user_id) do nothing;

drop policy if exists student_guardians_manage_admin on public.student_guardians;
create policy student_guardians_manage_admin on public.student_guardians
  for all to authenticated
  using (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_readable(community_id))
  )
  with check (
    private.is_platform_admin()
    or (private.has_role(community_id, 'admin') and private.community_writable(community_id))
  );

drop policy if exists student_guardians_read_parent on public.student_guardians;
create policy student_guardians_read_parent on public.student_guardians
  for select to authenticated
  using (
    parent_user_id = (select auth.uid())
    and private.has_role(community_id, 'parent')
    and private.community_readable(community_id)
  );

grant select, insert, update, delete on public.student_guardians to authenticated;
revoke all on public.student_guardians from anon;

create or replace function private.enforce_student_guardian_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_community_id uuid;
begin
  select s.community_id into v_student_community_id
  from public.students s
  where s.id = new.student_id;

  if not found or v_student_community_id is distinct from new.community_id then
    raise exception using errcode = '23514', message = 'Rider and guardian must belong to the same community.';
  end if;
  if not exists (
    select 1 from public.memberships m
    where m.community_id = new.community_id
      and m.user_id = new.parent_user_id
      and m.role = 'parent'::public.member_role
  ) then
    raise exception using errcode = '23514', message = 'Guardian must be a parent member of the same community.';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_student_guardian_scope() from public, anon, authenticated;
drop trigger if exists enforce_student_guardian_scope on public.student_guardians;
create trigger enforce_student_guardian_scope
  before insert or update of community_id, student_id, parent_user_id
  on public.student_guardians
  for each row execute function private.enforce_student_guardian_scope();

create or replace function private.sync_legacy_student_guardian()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and old.parent_user_id is not null
    and old.parent_user_id is distinct from new.parent_user_id then
    delete from public.student_guardians sg
    where sg.student_id = old.id
      and sg.parent_user_id = old.parent_user_id;
  end if;

  if new.parent_user_id is not null then
    insert into public.student_guardians (community_id, student_id, parent_user_id)
    values (new.community_id, new.id, new.parent_user_id)
    on conflict (student_id, parent_user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.sync_legacy_student_guardian() from public, anon, authenticated;
drop trigger if exists sync_legacy_student_guardian on public.students;
create trigger sync_legacy_student_guardian
  after insert or update of parent_user_id, community_id on public.students
  for each row execute function private.sync_legacy_student_guardian();

create or replace function private.is_parent_of(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.student_guardians sg
    join public.memberships m
      on m.community_id = sg.community_id
      and m.user_id = sg.parent_user_id
      and m.role = 'parent'::public.member_role
    where sg.student_id = p_student_id
      and sg.parent_user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_parent_of(uuid) from public, anon;
grant execute on function private.is_parent_of(uuid) to authenticated;

create or replace function public.set_student_guardians(
  p_community_id uuid,
  p_student_id uuid,
  p_parent_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_user_ids uuid[] := coalesce(p_parent_user_ids, '{}'::uuid[]);
  v_requested_count integer;
  v_valid_count integer;
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can update Rider guardians.';
  end if;
  if not exists (
    select 1 from public.students s
    where s.id = p_student_id and s.community_id = p_community_id
  ) then
    raise exception using errcode = 'P0002', message = 'Rider was not found in this community.';
  end if;

  select pg_catalog.count(distinct requested.user_id)::integer
  into v_requested_count
  from pg_catalog.unnest(v_parent_user_ids) as requested(user_id);
  if v_requested_count <> pg_catalog.cardinality(v_parent_user_ids) then
    raise exception using errcode = '22023', message = 'A guardian cannot be selected more than once.';
  end if;

  select pg_catalog.count(distinct requested.user_id)::integer
  into v_valid_count
  from pg_catalog.unnest(v_parent_user_ids) as requested(user_id)
  join public.memberships m
    on m.community_id = p_community_id
    and m.user_id = requested.user_id
    and m.role = 'parent'::public.member_role;
  if v_valid_count <> v_requested_count then
    raise exception using errcode = '23514', message = 'Every selected guardian must be a parent member of this community.';
  end if;

  -- Self-registered Riders keep their original child-owner link. Their current
  -- access is controlled by student_guardians, not by the legacy column.
  update public.students s
  set parent_user_id = case
    when s.parent_user_id = any(v_parent_user_ids) then s.parent_user_id
    else v_parent_user_ids[1]
  end
  where s.id = p_student_id
    and s.community_id = p_community_id
    and s.child_id is null;

  delete from public.student_guardians sg
  where sg.community_id = p_community_id
    and sg.student_id = p_student_id
    and not (sg.parent_user_id = any(v_parent_user_ids));

  insert into public.student_guardians (community_id, student_id, parent_user_id)
  select p_community_id, p_student_id, requested.user_id
  from pg_catalog.unnest(v_parent_user_ids) as requested(user_id)
  on conflict (student_id, parent_user_id) do nothing;
end;
$$;

revoke all on function public.set_student_guardians(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.set_student_guardians(uuid, uuid, uuid[]) to authenticated;

create or replace function public.add_student_guardian(
  p_community_id uuid,
  p_student_id uuid,
  p_parent_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can link a guardian.';
  end if;
  if not exists (
    select 1 from public.students s
    where s.id = p_student_id and s.community_id = p_community_id
  ) or not exists (
    select 1 from public.memberships m
    where m.community_id = p_community_id
      and m.user_id = p_parent_user_id
      and m.role = 'parent'::public.member_role
  ) then
    raise exception using errcode = '23514', message = 'Rider and guardian must belong to the same community.';
  end if;

  insert into public.student_guardians (community_id, student_id, parent_user_id)
  values (p_community_id, p_student_id, p_parent_user_id)
  on conflict (student_id, parent_user_id) do nothing;
end;
$$;

revoke all on function public.add_student_guardian(uuid, uuid, uuid) from public, anon;
grant execute on function public.add_student_guardian(uuid, uuid, uuid) to authenticated;

create or replace function public.record_student_guardian_invite(
  p_community_id uuid,
  p_student_id uuid,
  p_parent_user_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires_at timestamptz := pg_catalog.now() + interval '1 hour';
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can send a guardian invitation.';
  end if;
  if not exists (
    select 1 from public.students s
    where s.id = p_student_id and s.community_id = p_community_id
  ) or not exists (
    select 1 from public.memberships m
    where m.community_id = p_community_id
      and m.user_id = p_parent_user_id
      and m.role = 'parent'::public.member_role
  ) then
    raise exception using errcode = '23514', message = 'Rider and parent must belong to the same community.';
  end if;

  insert into public.student_guardians (
    community_id, student_id, parent_user_id, invited_by, invite_sent_at, invite_expires_at
  )
  values (
    p_community_id, p_student_id, p_parent_user_id, (select auth.uid()), pg_catalog.now(), v_expires_at
  )
  on conflict (student_id, parent_user_id) do update
    set invited_by = excluded.invited_by,
        invite_sent_at = excluded.invite_sent_at,
        invite_expires_at = excluded.invite_expires_at;

  return v_expires_at;
end;
$$;

revoke all on function public.record_student_guardian_invite(uuid, uuid, uuid) from public, anon;
grant execute on function public.record_student_guardian_invite(uuid, uuid, uuid) to authenticated;

-- Secondary guardians must receive the same scoped access as the legacy guardian.
drop policy if exists race_results_select_parent on public.race_results;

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
          or private.has_role(s.community_id, 'coach')
          or private.is_parent_of(s.id)
        )
    )
  );

drop policy if exists "invoice_proofs_select" on storage.objects;
create policy "invoice_proofs_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'invoice-proofs'
    and (
      private.has_role(((storage.foldername(name))[1])::uuid, 'admin')
      or exists (
        select 1 from public.invoices i
        where i.community_id::text = (storage.foldername(name))[1]
          and i.id::text = (storage.foldername(name))[2]
          and private.community_readable(i.community_id)
          and private.is_parent_of(i.student_id)
      )
    )
  );

drop policy if exists "invoice_proofs_insert_parent" on storage.objects;
create policy "invoice_proofs_insert_parent" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'invoice-proofs'
    and exists (
      select 1 from public.invoices i
      where i.community_id::text = (storage.foldername(name))[1]
        and i.id::text = (storage.foldername(name))[2]
        and private.community_writable(i.community_id)
        and private.is_parent_of(i.student_id)
    )
  );

drop policy if exists "invoice_proofs_delete" on storage.objects;
create policy "invoice_proofs_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'invoice-proofs'
    and (
      private.has_role(((storage.foldername(name))[1])::uuid, 'admin')
      or exists (
        select 1 from public.invoices i
        where i.community_id::text = (storage.foldername(name))[1]
          and i.id::text = (storage.foldername(name))[2]
          and private.community_writable(i.community_id)
          and private.is_parent_of(i.student_id)
      )
    )
  );

drop policy if exists "invoices_update_parent_proof" on public.invoices;
create policy "invoices_update_parent_proof" on public.invoices
  for update to authenticated
  using (
    status = 'unpaid'
    and private.community_writable(community_id)
    and private.is_parent_of(student_id)
  )
  with check (
    status = 'unpaid'
    and private.community_writable(community_id)
    and private.is_parent_of(student_id)
  );

drop policy if exists announcements_read_parent_guardians on public.announcements;
drop policy if exists announcements_read_members on public.announcements;
create policy announcements_read_members on public.announcements
  for select to authenticated
  using (
    private.is_platform_admin()
    or (
      private.community_readable(community_id)
      and (
        private.has_role(community_id, 'admin')
        or private.has_role(community_id, 'coach')
        or (
          private.has_role(community_id, 'parent')
          and (
            class_id is null
            or exists (
              select 1
              from public.enrollments e
              join public.students s on s.id = e.student_id
              where e.class_id = announcements.class_id
                and private.is_parent_of(s.id)
            )
          )
        )
      )
    )
  );

create or replace function public.submit_parent_absence(
  p_community_id uuid,
  p_class_id uuid,
  p_student_id uuid,
  p_session_date date,
  p_status public.attendance_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  if p_status not in ('excused'::public.attendance_status, 'sick'::public.attendance_status) then
    raise exception using errcode = '22023', message = 'Orang tua hanya dapat mengajukan status Izin atau Sakit.';
  end if;
  if not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Komunitas sedang dalam mode baca saja.';
  end if;
  if not exists (
    select 1
    from public.students s
    join public.enrollments e on e.student_id = s.id and e.class_id = p_class_id
    where s.id = p_student_id
      and s.community_id = p_community_id
      and private.is_parent_of(s.id)
      and s.is_active = true
  ) then
    raise exception using errcode = '42501', message = 'Rider tidak terdaftar pada kelas ini atau bukan anak Anda.';
  end if;

  insert into public.sessions (community_id, class_id, session_date)
  values (p_community_id, p_class_id, p_session_date)
  on conflict (class_id, session_date) do update
    set community_id = excluded.community_id
  returning id into v_session_id;

  insert into public.attendances (community_id, session_id, student_id, status)
  values (p_community_id, v_session_id, p_student_id, p_status)
  on conflict (session_id, student_id) do update
    set status = excluded.status;
end;
$$;

revoke all on function public.submit_parent_absence(uuid, uuid, uuid, date, public.attendance_status) from public, anon;
grant execute on function public.submit_parent_absence(uuid, uuid, uuid, date, public.attendance_status) to authenticated;

comment on table public.student_guardians is
  'Many-to-many guardian links for community Riders. Invitation timestamps are scoped to a specific guardian/Rider pair.';
comment on function public.set_student_guardians(uuid, uuid, uuid[]) is
  'Sets all parent accounts linked to a Rider; callable only by a writable community admin.';
comment on function public.add_student_guardian(uuid, uuid, uuid) is
  'Adds one guardian to a Rider without replacing other guardian links; callable only by a writable community admin.';
