-- Let the selected email/password account open Kancang Run Bike as well as
-- pushbikepadang. The alternate Google Auth account is preserved.
do $migration$
declare
  v_primary_user_id uuid := '628c10f5-05a1-4d9d-8b55-5646eb4c3c32';
  v_community_id uuid;
begin
  -- Local development databases do not contain production Auth users.
  if not exists (
    select 1 from auth.users u where u.id = v_primary_user_id
  ) then
    raise notice 'Primary account is absent; skipping the one-account access migration.';
    return;
  end if;

  select c.id into v_community_id
  from public.communities c
  where c.slug = 'kancang-run-bike';

  if not found then
    raise exception using errcode = 'P0002',
      message = 'Kancang Run Bike community was not found; no access was changed.';
  end if;

  insert into public.memberships (community_id, user_id, role)
  values (v_community_id, v_primary_user_id, 'admin'::public.member_role)
  on conflict (community_id, user_id, role) do nothing;
end;
$migration$;
