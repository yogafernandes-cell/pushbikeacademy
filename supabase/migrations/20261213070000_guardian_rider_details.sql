create or replace function public.register_guardian_rider_with_details(
  p_community_id uuid,
  p_child_id uuid,
  p_request_id uuid,
  p_full_name text,
  p_birth_date date,
  p_gender text,
  p_nickname text,
  p_medical_notes text
)
returns table (student_id uuid, child_id uuid, child_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_registration record;
  v_guardian_phone text;
  v_medical_notes text := nullif(pg_catalog.btrim(p_medical_notes), '');
  v_student_exists boolean;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Silakan masuk terlebih dahulu.';
  end if;
  if p_gender is null or p_gender not in ('male', 'female') then
    raise exception using errcode = '22023', message = 'Pilih jenis kelamin Rider.';
  end if;
  if v_medical_notes is not null and pg_catalog.char_length(v_medical_notes) > 500 then
    raise exception using errcode = '22023', message = 'Catatan medis maksimal 500 karakter.';
  end if;

  select nullif(pg_catalog.btrim(p.phone), '') into v_guardian_phone
  from public.profiles p
  where p.id = v_user_id;
  if v_guardian_phone is null then
    raise exception using errcode = '22023', message = 'Nomor WhatsApp wajib diisi sebelum mendaftarkan Rider.';
  end if;

  select exists (
    select 1 from public.students s
    where s.community_id = p_community_id
      and s.child_id = coalesce(p_child_id, p_request_id)
  ) into v_student_exists;

  select * into v_registration
  from public.register_guardian_rider_with_nickname(
    p_community_id,
    p_child_id,
    p_request_id,
    p_full_name,
    p_birth_date,
    p_gender,
    p_nickname
  );

  update public.students s
  set gender = case when not v_student_exists or s.gender is null then p_gender else s.gender end,
      emergency_contact_phone = coalesce(nullif(pg_catalog.btrim(s.emergency_contact_phone), ''), v_guardian_phone),
      medical_notes = coalesce(v_medical_notes, s.medical_notes)
  where s.id = v_registration.student_id
    and s.community_id = p_community_id
    and s.child_id = v_registration.child_id
    and exists (
      select 1 from public.student_guardians sg
      where sg.community_id = s.community_id
        and sg.student_id = s.id
        and sg.parent_user_id = v_user_id
    );
  if not found then
    raise exception using errcode = '42501', message = 'Data Rider belum dapat disimpan.';
  end if;

  return query
  select v_registration.student_id, v_registration.child_id, v_registration.child_name;
end;
$$;

revoke all on function public.register_guardian_rider_with_details(uuid, uuid, uuid, text, date, text, text, text)
  from public, anon, authenticated;
grant execute on function public.register_guardian_rider_with_details(uuid, uuid, uuid, text, date, text, text, text)
  to authenticated;

notify pgrst, 'reload schema';
