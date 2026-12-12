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
  v_user_id uuid := (select auth.uid());
  v_registration record;
  v_nickname text := nullif(pg_catalog.btrim(p_nickname), '');
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Silakan masuk terlebih dahulu.';
  end if;
  if v_nickname is not null and pg_catalog.char_length(v_nickname) > 80 then
    raise exception using errcode = '22023', message = 'Panggilan Rider maksimal 80 karakter.';
  end if;

  insert into public.memberships (community_id, user_id, role)
  values (p_community_id, v_user_id, 'parent'::public.member_role)
  on conflict (community_id, user_id, role) do nothing;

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

notify pgrst, 'reload schema';
