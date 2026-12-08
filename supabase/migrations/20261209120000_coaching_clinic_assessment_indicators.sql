-- Clinic-owned topics and rubrics remain separate from community curricula.
alter table public.coaching_clinic_registrations
  add constraint coaching_clinic_registrations_id_clinic_unique unique (id, clinic_id);

create table public.coaching_clinic_materials (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.coaching_clinics(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  details text not null default '' check (char_length(details) <= 1000),
  sort_order integer not null default 0,
  unique (id, clinic_id)
);
create index coaching_clinic_materials_clinic_idx
  on public.coaching_clinic_materials (clinic_id, sort_order);
alter table public.coaching_clinic_materials enable row level security;

create table public.coaching_clinic_indicators (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  material_id uuid not null,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  details text not null default '' check (char_length(details) <= 1000),
  rating_labels text[] not null check (cardinality(rating_labels) between 2 and 5),
  sort_order integer not null default 0,
  foreign key (material_id, clinic_id)
    references public.coaching_clinic_materials (id, clinic_id) on delete cascade,
  unique (id, clinic_id)
);
create index coaching_clinic_indicators_material_idx
  on public.coaching_clinic_indicators (clinic_id, material_id, sort_order);
alter table public.coaching_clinic_indicators enable row level security;

create table public.coaching_clinic_indicator_results (
  clinic_id uuid not null,
  registration_id uuid not null,
  indicator_id uuid not null,
  level_index smallint not null check (level_index between 1 and 5),
  level_label text not null check (char_length(level_label) between 1 and 80),
  note text not null default '' check (char_length(note) <= 1000),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (registration_id, indicator_id),
  foreign key (registration_id, clinic_id)
    references public.coaching_clinic_registrations (id, clinic_id) on delete cascade,
  foreign key (indicator_id, clinic_id)
    references public.coaching_clinic_indicators (id, clinic_id) on delete cascade
);
create index coaching_clinic_indicator_results_clinic_idx
  on public.coaching_clinic_indicator_results (clinic_id, registration_id);
alter table public.coaching_clinic_indicator_results enable row level security;

revoke all on public.coaching_clinic_materials, public.coaching_clinic_indicators,
  public.coaching_clinic_indicator_results from public, anon, authenticated;

create or replace function public.get_coaching_clinic_assessment_template(p_clinic_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.coaching_clinics c
    where c.id = p_clinic_id and c.status <> 'cancelled'
      and private.coaching_clinic_host_readable(c.host_community_id)
      and (
        private.can_manage_coaching_clinic(c.host_community_id)
        or private.is_assigned_google_clinic_coach(c.id)
      )
  ) then
    raise exception using errcode = '42501', message = 'Anda tidak memiliki akses ke materi klinik ini.';
  end if;

  select pg_catalog.jsonb_build_object(
    'editable', private.can_manage_coaching_clinic(c.host_community_id)
      and c.status = 'published'
      and not exists (
        select 1 from public.coaching_clinic_indicator_results r where r.clinic_id = c.id
      ),
    'materials', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'title', m.title, 'details', m.details,
        'indicators', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', i.id, 'title', i.title, 'details', i.details,
            'rating_labels', i.rating_labels, 'sort_order', i.sort_order
          ) order by i.sort_order, i.id)
          from public.coaching_clinic_indicators i
          where i.material_id = m.id and i.clinic_id = m.clinic_id
        ), '[]'::jsonb)
      ) order by m.sort_order, m.id)
      from public.coaching_clinic_materials m where m.clinic_id = c.id
    ), '[]'::jsonb)
  ) into v_result
  from public.coaching_clinics c where c.id = p_clinic_id;
  return v_result;
end;
$$;

create or replace function public.get_coaching_clinic_assessment_results(p_clinic_id uuid)
returns table (
  registration_id uuid, indicator_id uuid, material_title text,
  indicator_title text, level_index smallint, level_label text, note text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.coaching_clinics c
    where c.id = p_clinic_id and c.status <> 'cancelled'
      and private.coaching_clinic_host_readable(c.host_community_id)
      and (
        private.can_manage_coaching_clinic(c.host_community_id)
        or private.is_assigned_google_clinic_coach(c.id)
      )
  ) then
    raise exception using errcode = '42501', message = 'Anda tidak memiliki akses ke hasil indikator klinik ini.';
  end if;
  return query
    select r.registration_id, r.indicator_id, m.title, i.title,
      r.level_index, r.level_label, r.note
    from public.coaching_clinic_indicator_results r
    join public.coaching_clinic_materials m on m.clinic_id = r.clinic_id
    join public.coaching_clinic_indicators i
      on i.id = r.indicator_id and i.clinic_id = r.clinic_id and i.material_id = m.id
    where r.clinic_id = p_clinic_id
    order by r.registration_id, m.sort_order, i.sort_order, i.id;
end;
$$;

create or replace function private.save_clinic_indicator_result(
  p_clinic_id uuid, p_registration_id uuid, p_indicator_id uuid,
  p_level_index smallint, p_note text, p_guest_only boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_host uuid;
  v_levels text[];
  v_label text;
begin
  select c.host_community_id into v_host
    from public.coaching_clinics c
    where c.id = p_clinic_id and c.status <> 'cancelled'
    for update;
  if not found or not private.coaching_clinic_host_writable(v_host)
    or (p_guest_only and not private.is_assigned_google_clinic_coach(p_clinic_id))
    or (not p_guest_only and not private.can_manage_coaching_clinic(v_host)) then
    raise exception using errcode = '42501', message = 'Anda tidak memiliki akses aktif untuk menilai indikator klinik ini.';
  end if;
  if p_level_index is null or pg_catalog.char_length(coalesce(p_note, '')) > 1000 then
    raise exception using errcode = '22023', message = 'Nilai indikator atau catatan tidak valid.';
  end if;
  select i.rating_labels into v_levels
    from public.coaching_clinic_indicators i
    where i.id = p_indicator_id and i.clinic_id = p_clinic_id;
  if not found or p_level_index < 1 or p_level_index > pg_catalog.cardinality(v_levels) then
    raise exception using errcode = '22023', message = 'Pilih tingkat nilai yang tersedia untuk indikator klinik.';
  end if;
  v_label := v_levels[p_level_index];
  if not exists (
    select 1 from public.coaching_clinic_registrations r
    where r.id = p_registration_id and r.clinic_id = p_clinic_id and r.status = 'registered'
  ) then
    raise exception using errcode = 'P0002', message = 'Rider terdaftar tidak ditemukan.';
  end if;
  insert into public.coaching_clinic_indicator_results (
    clinic_id, registration_id, indicator_id, level_index, level_label, note, recorded_by
  ) values (
    p_clinic_id, p_registration_id, p_indicator_id, p_level_index, v_label,
    coalesce(p_note, ''), (select auth.uid())
  ) on conflict (registration_id, indicator_id) do update set
    level_index = excluded.level_index, level_label = excluded.level_label,
    note = excluded.note, recorded_by = excluded.recorded_by,
    recorded_at = pg_catalog.now(), updated_at = pg_catalog.now();
end;
$$;
revoke all on function private.save_clinic_indicator_result(uuid, uuid, uuid, smallint, text, boolean)
  from public, anon, authenticated;

create or replace function public.save_coaching_clinic_indicator_result(
  p_clinic_id uuid, p_registration_id uuid, p_indicator_id uuid,
  p_level_index smallint, p_note text default ''
)
returns void
language sql security definer set search_path = ''
as $$
  select private.save_clinic_indicator_result(
    p_clinic_id, p_registration_id, p_indicator_id, p_level_index, p_note, false
  );
$$;

create or replace function public.save_assigned_coaching_clinic_indicator_result(
  p_clinic_id uuid, p_registration_id uuid, p_indicator_id uuid,
  p_level_index smallint, p_note text default ''
)
returns void
language sql security definer set search_path = ''
as $$
  select private.save_clinic_indicator_result(
    p_clinic_id, p_registration_id, p_indicator_id, p_level_index, p_note, true
  );
$$;

drop function public.get_my_coaching_clinic_history();
create function public.get_my_coaching_clinic_history()
returns table (
  clinic_id uuid, child_id uuid, child_name text, title text,
  host_community_name text, location text, starts_at timestamptz,
  attendance_status text, summary text, strengths text,
  focus_areas text, home_practice text, indicator_results jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Masuk untuk melihat riwayat Coaching Clinic.';
  end if;
  return query
  select c.id, r.child_id, ch.full_name, c.title, cm.name, c.location, c.starts_at,
    r.attendance_status, res.summary, res.strengths, res.focus_areas, res.home_practice,
    coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'material_title', m.title, 'indicator_title', i.title,
        'level_label', ir.level_label, 'note', ir.note
      ) order by m.sort_order, i.sort_order, i.id)
      from public.coaching_clinic_indicator_results ir
      join public.coaching_clinic_indicators i on i.id = ir.indicator_id and i.clinic_id = ir.clinic_id
      join public.coaching_clinic_materials m on m.id = i.material_id and m.clinic_id = i.clinic_id
      where ir.registration_id = r.id
    ), '[]'::jsonb)
  from public.coaching_clinic_registrations r
  join public.children ch on ch.id = r.child_id and ch.owner_user_id = (select auth.uid())
  join public.coaching_clinics c on c.id = r.clinic_id
  join public.communities cm on cm.id = c.host_community_id
  left join public.coaching_clinic_results res on res.registration_id = r.id
  where r.status <> 'cancelled'
  order by c.starts_at desc;
end;
$$;

create or replace function public.set_coaching_clinic_report_share(
  p_clinic_id uuid, p_child_id uuid, p_community_id uuid,
  p_student_id uuid, p_share boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.child_owner(p_child_id)
    or not exists (
      select 1 from public.coaching_clinic_registrations r
      where r.clinic_id = p_clinic_id and r.child_id = p_child_id and r.status <> 'cancelled'
    ) then
    raise exception using errcode = '42501', message = 'Hanya wali peserta klinik yang dapat mengatur izin berbagi laporan.';
  end if;
  if p_share then
    if not exists (
      select 1 from public.coaching_clinic_registrations r
      join public.coaching_clinic_results res on res.registration_id = r.id
      where r.clinic_id = p_clinic_id and r.child_id = p_child_id and r.status <> 'cancelled'
    ) and not exists (
      select 1 from public.coaching_clinic_indicator_results ir
      join public.coaching_clinic_registrations r on r.id = ir.registration_id and r.clinic_id = ir.clinic_id
      where ir.clinic_id = p_clinic_id and r.child_id = p_child_id and r.status <> 'cancelled'
    ) then
      raise exception using errcode = 'P0002', message = 'Laporan klinik belum tersedia untuk dibagikan.';
    end if;
    if not private.has_role(p_community_id, 'parent')
      or not private.is_parent_of(p_student_id)
      or not exists (
        select 1 from public.students s where s.id = p_student_id
          and s.community_id = p_community_id and s.child_id = p_child_id and s.is_active
      ) then
      raise exception using errcode = '42501', message = 'Tautkan profil anak ke Rider komunitas sebelum berbagi laporan.';
    end if;
    insert into public.coaching_clinic_report_shares (
      clinic_id, child_id, community_id, student_id, granted_by, granted_at, revoked_at
    ) values (
      p_clinic_id, p_child_id, p_community_id, p_student_id, (select auth.uid()), pg_catalog.now(), null
    ) on conflict (clinic_id, child_id, community_id) do update
      set student_id = excluded.student_id, granted_by = excluded.granted_by,
        granted_at = pg_catalog.now(), revoked_at = null;
  else
    update public.coaching_clinic_report_shares set revoked_at = pg_catalog.now()
      where clinic_id = p_clinic_id and child_id = p_child_id
        and community_id = p_community_id and granted_by = (select auth.uid())
        and revoked_at is null;
  end if;
end;
$$;

drop function public.get_shared_coaching_clinic_reports(uuid, uuid);
create function public.get_shared_coaching_clinic_reports(
  p_community_id uuid, p_student_id uuid
)
returns table (
  clinic_id uuid, title text, host_community_name text, location text,
  starts_at timestamptz, attendance_status text, summary text,
  strengths text, focus_areas text, home_practice text, indicator_results jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.community_readable(p_community_id)
    or not (private.has_role(p_community_id, 'admin') or private.has_role(p_community_id, 'coach'))
    or not exists (select 1 from public.students s where s.id = p_student_id
      and s.community_id = p_community_id) then
    raise exception using errcode = '42501', message = 'Data laporan hanya dapat dilihat staf komunitas untuk Rider di komunitasnya.';
  end if;
  return query
  select c.id, c.title, host.name, c.location, c.starts_at,
    r.attendance_status, res.summary, res.strengths, res.focus_areas, res.home_practice,
    coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'material_title', m.title, 'indicator_title', i.title,
        'level_label', ir.level_label, 'note', ir.note
      ) order by m.sort_order, i.sort_order, i.id)
      from public.coaching_clinic_indicator_results ir
      join public.coaching_clinic_indicators i on i.id = ir.indicator_id and i.clinic_id = ir.clinic_id
      join public.coaching_clinic_materials m on m.id = i.material_id and m.clinic_id = i.clinic_id
      where ir.registration_id = r.id
    ), '[]'::jsonb)
  from public.coaching_clinic_report_shares sh
  join public.coaching_clinic_registrations r
    on r.clinic_id = sh.clinic_id and r.child_id = sh.child_id
  join public.students student
    on student.id = sh.student_id and student.community_id = sh.community_id
    and student.child_id = sh.child_id
  join public.coaching_clinics c on c.id = sh.clinic_id
  join public.communities host on host.id = c.host_community_id
  left join public.coaching_clinic_results res on res.registration_id = r.id
  where sh.community_id = p_community_id and sh.student_id = p_student_id
    and sh.revoked_at is null and r.status <> 'cancelled'
    and (res.registration_id is not null or exists (
      select 1 from public.coaching_clinic_indicator_results ir where ir.registration_id = r.id
    ));
end;
$$;

create or replace function public.save_coaching_clinic_assessment_template(
  p_clinic_id uuid, p_materials jsonb
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_host uuid;
  v_material jsonb;
  v_indicator jsonb;
  v_material_id uuid;
  v_material_order integer := 0;
  v_indicator_order integer;
  v_total_indicators integer := 0;
  v_title text;
  v_details text;
  v_levels text[];
begin
  -- Serialize rubric edits with result writes so the first score permanently
  -- locks the rubric, even when an admin and coach save at the same time.
  select c.host_community_id into v_host
    from public.coaching_clinics c
    where c.id = p_clinic_id and c.status = 'published'
    for update;
  if not found or not private.can_manage_coaching_clinic(v_host)
    or not private.community_writable(v_host) then
    raise exception using errcode = '42501', message = 'Hanya admin klinik aktif yang dapat mengatur materi.';
  end if;
  if p_materials is null or pg_catalog.jsonb_typeof(p_materials) <> 'array'
    or pg_catalog.jsonb_array_length(p_materials) > 12 then
    raise exception using errcode = '22023', message = 'Materi klinik tidak valid atau melebihi batas.';
  end if;
  if exists (
    select 1 from public.coaching_clinic_indicator_results r where r.clinic_id = p_clinic_id
  ) then
    raise exception using errcode = '55000', message = 'Materi tidak dapat diubah setelah penilaian indikator mulai disimpan.';
  end if;

  -- Validate the full payload before replacing the clinic's setup.
  for v_material in select value from pg_catalog.jsonb_array_elements(p_materials) loop
    v_title := pg_catalog.btrim(coalesce(v_material->>'title', ''));
    v_details := coalesce(v_material->>'details', '');
    if pg_catalog.jsonb_typeof(v_material) is distinct from 'object'
      or pg_catalog.char_length(v_title) not between 2 and 120
      or pg_catalog.char_length(v_details) > 1000
      or pg_catalog.jsonb_typeof(v_material->'indicators') is distinct from 'array'
      or pg_catalog.jsonb_array_length(coalesce(v_material->'indicators', '[]'::jsonb)) < 1
      or pg_catalog.jsonb_array_length(coalesce(v_material->'indicators', '[]'::jsonb)) > 12 then
      raise exception using errcode = '22023', message = 'Judul atau daftar indikator materi tidak valid.';
    end if;
    for v_indicator in select value from pg_catalog.jsonb_array_elements(v_material->'indicators') loop
      v_title := pg_catalog.btrim(coalesce(v_indicator->>'title', ''));
      v_details := coalesce(v_indicator->>'details', '');
      if pg_catalog.jsonb_typeof(v_indicator) is distinct from 'object'
        or pg_catalog.char_length(v_title) not between 2 and 160
        or pg_catalog.char_length(v_details) > 1000
        or pg_catalog.jsonb_typeof(v_indicator->'rating_labels') is distinct from 'array'
        or pg_catalog.jsonb_array_length(coalesce(v_indicator->'rating_labels', '[]'::jsonb)) not between 2 and 5
        or exists (
          select 1 from pg_catalog.jsonb_array_elements(coalesce(v_indicator->'rating_labels', '[]'::jsonb)) label(value)
          where pg_catalog.jsonb_typeof(label.value) is distinct from 'string'
            or pg_catalog.char_length(pg_catalog.btrim(label.value #>> '{}')) not between 1 and 80
        ) then
        raise exception using errcode = '22023', message = 'Indikator atau pilihan tingkat penilaian tidak valid.';
      end if;
      v_total_indicators := v_total_indicators + 1;
    end loop;
  end loop;
  if v_total_indicators > 48 then
    raise exception using errcode = '22023', message = 'Maksimal 48 indikator untuk satu Coaching Clinic.';
  end if;

  delete from public.coaching_clinic_materials where clinic_id = p_clinic_id;
  v_material_order := 0;
  for v_material in select value from pg_catalog.jsonb_array_elements(p_materials) loop
    v_material_order := v_material_order + 1;
    insert into public.coaching_clinic_materials (clinic_id, title, details, sort_order)
    values (p_clinic_id, pg_catalog.btrim(v_material->>'title'), coalesce(v_material->>'details', ''), v_material_order)
    returning id into v_material_id;
    v_indicator_order := 0;
    for v_indicator in select value from pg_catalog.jsonb_array_elements(v_material->'indicators') loop
      v_indicator_order := v_indicator_order + 1;
      select pg_catalog.array_agg(pg_catalog.btrim(label.value #>> '{}') order by label.ordinality)
        into v_levels
        from pg_catalog.jsonb_array_elements(v_indicator->'rating_labels') with ordinality label(value, ordinality);
      insert into public.coaching_clinic_indicators (
        clinic_id, material_id, title, details, rating_labels, sort_order
      ) values (
        p_clinic_id, v_material_id, pg_catalog.btrim(v_indicator->>'title'),
        coalesce(v_indicator->>'details', ''), v_levels, v_indicator_order
      );
    end loop;
  end loop;
end;
$$;

revoke all on function public.get_coaching_clinic_assessment_template(uuid),
  public.get_coaching_clinic_assessment_results(uuid),
  public.save_coaching_clinic_indicator_result(uuid, uuid, uuid, smallint, text),
  public.save_assigned_coaching_clinic_indicator_result(uuid, uuid, uuid, smallint, text),
  public.get_my_coaching_clinic_history(),
  public.get_shared_coaching_clinic_reports(uuid, uuid),
  public.save_coaching_clinic_assessment_template(uuid, jsonb)
  from public, anon;
grant execute on function public.get_coaching_clinic_assessment_template(uuid),
  public.get_coaching_clinic_assessment_results(uuid),
  public.save_coaching_clinic_indicator_result(uuid, uuid, uuid, smallint, text),
  public.save_assigned_coaching_clinic_indicator_result(uuid, uuid, uuid, smallint, text),
  public.get_my_coaching_clinic_history(),
  public.get_shared_coaching_clinic_reports(uuid, uuid),
  public.save_coaching_clinic_assessment_template(uuid, jsonb)
  to authenticated;

comment on table public.coaching_clinic_materials is
  'Topics configured for one Coaching Clinic; never written to a community curriculum.';
comment on table public.coaching_clinic_indicators is
  'Clinic-specific observation indicators with a locally defined rating scale.';
comment on table public.coaching_clinic_indicator_results is
  'Clinic-only Rider evaluation snapshots; separate from assessment_results and level progression.';
