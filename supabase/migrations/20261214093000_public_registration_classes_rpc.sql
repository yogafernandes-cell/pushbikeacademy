-- Allow newly registered guardians (who are not yet enrolled in a community)
-- to read active classes that have self-registration open.
create or replace function public.get_public_registration_classes(p_community_id uuid)
returns table (
  id uuid,
  name text,
  schedule text,
  location text,
  registration_fee integer,
  min_age integer,
  max_age integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    c.id,
    c.name,
    c.schedule,
    c.location,
    c.registration_fee,
    c.min_age,
    c.max_age
  from public.classes c
  join public.communities cm on cm.id = c.community_id
  where c.community_id = p_community_id
    and c.is_active = true
    and c.registration_open = true
    and cm.public_registration_enabled = true
    and cm.approved_at is not null
  order by c.name;
$$;

revoke all on function public.get_public_registration_classes(uuid) from public, anon, authenticated;
grant execute on function public.get_public_registration_classes(uuid) to authenticated;
