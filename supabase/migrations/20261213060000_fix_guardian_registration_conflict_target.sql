create or replace function public.register_guardian_rider(
  p_community_id uuid,
  p_child_id uuid,
  p_request_id uuid,
  p_full_name text,
  p_birth_date date,
  p_gender text
)
returns table (student_id uuid, child_id uuid, child_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_child public.children%rowtype;
  v_student_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Silakan masuk terlebih dahulu.';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_user_id and u.email_confirmed_at is not null
  ) then
    raise exception using errcode = '42501', message = 'Verifikasi akun sebelum mendaftarkan Rider.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and nullif(pg_catalog.btrim(p.phone), '') is not null
  ) then
    raise exception using errcode = '22023', message = 'Nomor WhatsApp wajib diisi sebelum mendaftarkan Rider.';
  end if;
  if not exists (
    select 1 from public.communities c
    where c.id = p_community_id
      and c.public_registration_enabled
      and c.approved_at is not null
      and c.archived_at is null
      and c.status <> 'suspended'::public.community_status
      and (c.status = 'active'::public.community_status
        or (c.status = 'trial'::public.community_status and c.trial_ends_at > pg_catalog.now()))
      and private.community_writable(c.id)
  ) then
    raise exception using errcode = '42501', message = 'Pendaftaran Rider komunitas ini sedang tidak tersedia.';
  end if;

  if p_child_id is null then
    if p_request_id is null
      or p_full_name is null or pg_catalog.char_length(pg_catalog.btrim(p_full_name)) not between 2 and 120
      or p_birth_date is null or p_birth_date > current_date
      or p_gender is null or p_gender not in ('male', 'female', 'other', 'undisclosed') then
      raise exception using errcode = '22023', message = 'Periksa nama, tanggal lahir, dan jenis kelamin Rider.';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('guardian-child:' || p_request_id::text, 0)
    );
    select * into v_child
    from public.children ch
    where ch.id = p_request_id and ch.owner_user_id = v_user_id and ch.archived_at is null
    for update;
    if found then
      if v_child.full_name is distinct from pg_catalog.btrim(p_full_name)
        or v_child.birth_date is distinct from p_birth_date
        or v_child.gender is distinct from p_gender then
        raise exception using errcode = '22023', message = 'Permintaan sebelumnya memakai data Rider berbeda. Muat ulang halaman sebelum mencoba lagi.';
      end if;
    else
      if exists (select 1 from public.children ch where ch.id = p_request_id) then
        raise exception using errcode = '42501', message = 'Profil Rider tidak dapat digunakan.';
      end if;
      insert into public.children (id, owner_user_id, full_name, birth_date, gender)
      values (p_request_id, v_user_id, pg_catalog.btrim(p_full_name), p_birth_date, p_gender)
      returning * into v_child;
    end if;
  else
    select * into v_child
    from public.children ch
    where ch.id = p_child_id
      and ch.owner_user_id = v_user_id
      and ch.archived_at is null
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Profil Rider tidak ditemukan atau tidak dapat digunakan.';
    end if;
  end if;

  if exists (
    select 1
    from public.students s
    left join public.student_guardians sg
      on sg.student_id = s.id
      and sg.community_id = s.community_id
      and sg.parent_user_id = v_user_id
    where s.community_id = p_community_id
      and s.child_id is null
      and s.is_active
      and pg_catalog.lower(pg_catalog.btrim(s.name)) = pg_catalog.lower(pg_catalog.btrim(v_child.full_name))
      and s.birth_date = v_child.birth_date
      and (s.parent_user_id = v_user_id or sg.student_id is not null)
  ) then
    raise exception using errcode = '23505', message = 'Rider serupa sudah terdaftar tetapi profilnya belum tertaut. Hubungi admin agar data tidak ganda.';
  end if;

  insert into public.memberships (community_id, user_id, role)
  values (p_community_id, v_user_id, 'parent'::public.member_role)
  on conflict (community_id, user_id, role) do nothing;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_community_id::text || ':' || v_child.id::text, 0)
  );
  select s.id into v_student_id
  from public.students s
  where s.community_id = p_community_id and s.child_id = v_child.id
  for update;
  if v_student_id is null then
    insert into public.students (
      community_id, parent_user_id, child_id, name, birth_date, gender
    ) values (
      p_community_id, v_user_id, v_child.id, v_child.full_name, v_child.birth_date, v_child.gender
    )
    returning id into v_student_id;
  end if;
  if not exists (
    select 1 from public.students s
    where s.id = v_student_id and s.is_active
  ) then
    raise exception using errcode = '23514', message = 'Rider ini nonaktif di komunitas. Hubungi admin komunitas.';
  end if;

  insert into public.student_guardians (community_id, student_id, parent_user_id)
  values (p_community_id, v_student_id, v_user_id)
  on conflict on constraint student_guardians_pkey do nothing;

  return query select v_student_id, v_child.id, v_child.full_name;
end;
$$;

notify pgrst, 'reload schema';
