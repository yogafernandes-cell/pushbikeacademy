-- Copy gender, nickname, photo_path, and health info from children/child_health_info
-- to students when a registration is activated.
alter table public.children add column if not exists nickname text;

create or replace function private.activate_registration(p_registration_id uuid, p_verified_by uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r public.registrations%rowtype;
  ch public.children%rowtype;
  chi public.child_health_info%rowtype;
  v_student_id uuid;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Registration not found.'; end if;
  select * into ch from public.children where id = r.child_id;
  select * into chi from public.child_health_info where child_id = r.child_id;

  insert into public.memberships (community_id, user_id, role)
  values (r.community_id, ch.owner_user_id, 'parent'::public.member_role)
  on conflict (community_id, user_id, role) do nothing;

  select id into v_student_id from public.students
  where community_id = r.community_id and child_id = r.child_id;

  if v_student_id is null then
    insert into public.students (
      community_id,
      parent_user_id,
      child_id,
      name,
      nickname,
      birth_date,
      gender,
      photo_path,
      emergency_contact_name,
      emergency_contact_phone,
      medical_notes
    )
    values (
      r.community_id,
      ch.owner_user_id,
      ch.id,
      ch.full_name,
      nullif(pg_catalog.btrim(ch.nickname), ''),
      ch.birth_date,
      case when ch.gender in ('male', 'female') then ch.gender else null end,
      ch.photo_path,
      chi.emergency_contact_name,
      chi.emergency_contact_phone,
      chi.medical_notes
    )
    on conflict (community_id, child_id) where child_id is not null do nothing
    returning id into v_student_id;

    if v_student_id is null then
      select id into v_student_id from public.students
      where community_id = r.community_id and child_id = r.child_id;
    end if;
  else
    update public.students
    set
      nickname = coalesce(nullif(pg_catalog.btrim(nickname), ''), nullif(pg_catalog.btrim(ch.nickname), '')),
      gender = coalesce(gender, case when ch.gender in ('male', 'female') then ch.gender else null end),
      photo_path = coalesce(photo_path, ch.photo_path),
      emergency_contact_name = coalesce(emergency_contact_name, chi.emergency_contact_name),
      emergency_contact_phone = coalesce(emergency_contact_phone, chi.emergency_contact_phone),
      medical_notes = coalesce(medical_notes, chi.medical_notes)
    where id = v_student_id;
  end if;

  update public.registrations
  set status = 'active'::public.registration_status,
      student_id = v_student_id,
      verified_by = p_verified_by,
      verified_at = case when p_verified_by is null then null else pg_catalog.now() end
  where id = r.id;

  insert into public.enrollments (community_id, student_id, class_id)
  values (r.community_id, v_student_id, r.class_id)
  on conflict (student_id, class_id) do nothing;

  return v_student_id;
end;
$$;
