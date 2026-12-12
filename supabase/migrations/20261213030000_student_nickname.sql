alter table public.students
  add column nickname text,
  add constraint students_nickname_length_check
    check (nickname is null or char_length(btrim(nickname)) between 1 and 80);

create or replace function public.register_guardian_rider_with_nickname(
  p_community_id uuid,
  p_child_id uuid,
  p_request_id uuid,
  p_full_name text,
  p_birth_date date,
  p_gender text,
  p_nickname text
)
returns table (student_id uuid, child_id uuid, child_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration record;
  v_nickname text := nullif(pg_catalog.btrim(p_nickname), '');
begin
  if v_nickname is not null and pg_catalog.char_length(v_nickname) > 80 then
    raise exception using errcode = '22023', message = 'Panggilan Rider maksimal 80 karakter.';
  end if;

  select * into v_registration
  from public.register_guardian_rider(
    p_community_id,
    p_child_id,
    p_request_id,
    p_full_name,
    p_birth_date,
    p_gender
  );

  update public.students s
  set nickname = v_nickname
  where s.id = v_registration.student_id
    and s.community_id = p_community_id
    and s.child_id = v_registration.child_id
    and exists (
      select 1 from public.student_guardians sg
      where sg.community_id = s.community_id
        and sg.student_id = s.id
        and sg.parent_user_id = (select auth.uid())
    );
  if not found then
    raise exception using errcode = '42501', message = 'Panggilan Rider belum dapat disimpan.';
  end if;

  return query
  select v_registration.student_id, v_registration.child_id, v_registration.child_name;
end;
$$;

revoke all on function public.register_guardian_rider_with_nickname(uuid, uuid, uuid, text, date, text, text)
  from public, anon, authenticated;
grant execute on function public.register_guardian_rider_with_nickname(uuid, uuid, uuid, text, date, text, text)
  to authenticated;

drop function public.get_public_registration_riders(uuid);
create function public.get_public_registration_riders(p_community_id uuid)
returns table (student_id uuid, child_id uuid, name text, nickname text, birth_date date, is_active boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.child_id, s.name, s.nickname, s.birth_date, s.is_active
  from public.students s
  join public.student_guardians sg
    on sg.student_id = s.id and sg.community_id = s.community_id
  where s.community_id = p_community_id
    and sg.parent_user_id = (select auth.uid())
    and (exists (
      select 1 from public.memberships m
      where m.community_id = s.community_id
        and m.user_id = (select auth.uid())
        and m.role = 'parent'::public.member_role
    ) or exists (
      select 1 from public.communities c
      where c.id = s.community_id
        and c.public_registration_enabled
        and c.approved_at is not null
        and c.archived_at is null
        and c.status <> 'suspended'::public.community_status
        and (c.status = 'active'::public.community_status
          or (c.status = 'trial'::public.community_status and c.trial_ends_at > pg_catalog.now()))
    ))
  order by s.name;
$$;
revoke all on function public.get_public_registration_riders(uuid) from public, anon, authenticated;
grant execute on function public.get_public_registration_riders(uuid) to authenticated;

notify pgrst, 'reload schema';
