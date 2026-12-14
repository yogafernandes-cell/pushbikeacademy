-- Allow newly registered guardians to view community bank/QRIS payment info
-- on the registration page when self-registration is enabled.
create or replace function public.get_public_community_payment_info(p_community_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(pg_catalog.btrim(co.settings->>'payment_info'), '')
  from public.communities co
  where co.id = p_community_id
    and co.public_registration_enabled = true
    and co.approved_at is not null
    and co.archived_at is null;
$$;

revoke all on function public.get_public_community_payment_info(uuid) from public, anon, authenticated;
grant execute on function public.get_public_community_payment_info(uuid) to authenticated;
