insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('child-photos', 'child-photos', false, 524288, array['image/webp']::text[])
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.children add column if not exists photo_path text;

drop function public.get_public_community(text);
create function public.get_public_community(p_slug text)
returns table (id uuid, name text, slug text, logo_url text, classes jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select co.id, co.name, co.slug, co.logo_url,
    coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', c.id, 'name', c.name, 'schedule', c.schedule, 'location', c.location,
        'registration_fee', c.registration_fee, 'min_age', c.min_age, 'max_age', c.max_age,
        'remaining_capacity', case when c.capacity is null then null else greatest(0, c.capacity - private.class_occupied_seats(c.id)) end
      ) order by c.name)
      from public.classes c where c.community_id = co.id and c.is_active and c.registration_open
    ), '[]'::jsonb)
  from public.communities co
  where (co.slug = p_slug or co.id::text = p_slug)
    and co.public_registration_enabled and co.approved_at is not null
    and co.archived_at is null and co.status <> 'suspended'::public.community_status
    and (co.status = 'active'::public.community_status
      or (co.status = 'trial'::public.community_status and co.trial_ends_at > pg_catalog.now()));
$$;
revoke all on function public.get_public_community(text) from public, anon, authenticated;
grant execute on function public.get_public_community(text) to anon, authenticated;

create policy children_read_guardian_link on public.children
  for select to authenticated
  using (
    exists (
      select 1
      from public.students s
      join public.student_guardians sg
        on sg.student_id = s.id and sg.community_id = s.community_id
      where s.child_id = children.id
        and sg.parent_user_id = (select auth.uid())
        and private.community_readable(s.community_id)
    )
  );

create policy child_photos_upload_owner on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'child-photos'
    and pg_catalog.cardinality(storage.foldername(name)) = 2
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.children ch
      where ch.id::text = (storage.foldername(name))[2]
        and ch.owner_user_id = (select auth.uid())
    )
  );

create policy child_photos_read_scoped on storage.objects
  for select to authenticated
  using (
    bucket_id = 'child-photos'
    and pg_catalog.cardinality(storage.foldername(name)) = 2
    and exists (
      select 1
      from public.children ch
      where ch.id::text = (storage.foldername(name))[2]
        and (ch.owner_user_id = (select auth.uid())
          or exists (
            select 1
            from public.students s
            join public.student_guardians sg
              on sg.student_id = s.id and sg.community_id = s.community_id
            where s.child_id = ch.id
              and sg.parent_user_id = (select auth.uid())
              and private.community_readable(s.community_id)
          )
          or exists (
            select 1 from public.students s
            where s.child_id = ch.id and private.registration_admin(s.community_id)
          )
          or exists (
            select 1
            from public.students s
            join public.enrollments e
              on e.student_id = s.id and e.community_id = s.community_id
            join public.classes c
              on c.id = e.class_id and c.community_id = e.community_id
            where s.child_id = ch.id and private.registration_coach(c.id)
          ))
    )
  );

create policy child_photos_update_owner on storage.objects
  for update to authenticated
  using (
    bucket_id = 'child-photos'
    and pg_catalog.cardinality(storage.foldername(name)) = 2
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.children ch
      where ch.id::text = (storage.foldername(name))[2]
        and ch.owner_user_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'child-photos'
    and pg_catalog.cardinality(storage.foldername(name)) = 2
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.children ch
      where ch.id::text = (storage.foldername(name))[2]
        and ch.owner_user_id = (select auth.uid())
    )
  );

create policy child_photos_delete_owner on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'child-photos'
    and pg_catalog.cardinality(storage.foldername(name)) = 2
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.children ch
      where ch.id::text = (storage.foldername(name))[2]
        and ch.owner_user_id = (select auth.uid())
    )
  );

create or replace function public.get_public_registration_riders(p_community_id uuid)
returns table (student_id uuid, child_id uuid, name text, birth_date date, is_active boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.child_id, s.name, s.birth_date, s.is_active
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
      or p_birth_date is null or p_birth_date > pg_catalog.current_date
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
  on conflict (student_id, parent_user_id) do nothing;

  return query select v_student_id, v_child.id, v_child.full_name;
end;
$$;

revoke all on function public.get_public_registration_riders(uuid) from public, anon, authenticated;
grant execute on function public.get_public_registration_riders(uuid) to authenticated;
revoke all on function public.register_guardian_rider(uuid, uuid, uuid, text, date, text) from public, anon, authenticated;
grant execute on function public.register_guardian_rider(uuid, uuid, uuid, text, date, text) to authenticated;

notify pgrst, 'reload schema';
