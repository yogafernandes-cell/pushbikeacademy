-- Allow an assigned, activated Google guest coach to configure the rubric for
-- their clinic only. This permission ends when the coach assignment is revoked,
-- the clinic closes/cancels, or the first indicator result is recorded.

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
    'editable', c.status = 'published'
      and private.coaching_clinic_host_writable(c.host_community_id)
      and (
        private.can_manage_coaching_clinic(c.host_community_id)
        or private.is_assigned_google_clinic_coach(c.id)
      )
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
  -- locks the rubric, even when an admin/coach and evaluator save concurrently.
  select c.host_community_id into v_host
    from public.coaching_clinics c
    where c.id = p_clinic_id and c.status = 'published'
    for update;
  if not found or not private.coaching_clinic_host_writable(v_host)
    or not (
      private.can_manage_coaching_clinic(v_host)
      or private.is_assigned_google_clinic_coach(p_clinic_id)
    ) then
    raise exception using errcode = '42501', message = 'Hanya admin atau coach yang ditugaskan dapat mengatur materi klinik aktif.';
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

comment on function public.save_coaching_clinic_assessment_template(uuid, jsonb) is
  'Host admins and activated Google guest coaches assigned to this clinic may edit its rubric until the first indicator result is saved.';

revoke all on function public.get_coaching_clinic_assessment_template(uuid),
  public.save_coaching_clinic_assessment_template(uuid, jsonb)
  from public, anon;
grant execute on function public.get_coaching_clinic_assessment_template(uuid),
  public.save_coaching_clinic_assessment_template(uuid, jsonb)
  to authenticated;
