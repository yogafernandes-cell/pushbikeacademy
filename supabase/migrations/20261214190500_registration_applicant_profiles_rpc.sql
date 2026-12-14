-- Allow community admins to view name and WhatsApp of guardians who submitted registrations
create or replace function public.get_registration_applicant_profiles(p_community_id uuid)
returns table (
  user_id uuid,
  full_name text,
  phone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct p.id as user_id, p.full_name, p.phone
  from public.registrations r
  join public.profiles p on p.id = r.registered_by
  where r.community_id = p_community_id
    and private.registration_admin(p_community_id);
$$;

revoke all on function public.get_registration_applicant_profiles(uuid) from public, anon, authenticated;
grant execute on function public.get_registration_applicant_profiles(uuid) to authenticated;
