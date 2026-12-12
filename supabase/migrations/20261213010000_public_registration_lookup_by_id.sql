create or replace function public.get_public_community(p_slug text)
returns table (name text, slug text, logo_url text, classes jsonb)
language sql stable security definer set search_path = ''
as $$
  select co.name, co.slug, co.logo_url,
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
