-- Let platform admins provision a trial community for its first community admin.
-- The platform admin does not become a community member and does not consume a trial claim.
create or replace function public.create_platform_community(
  p_name text,
  p_slug text,
  p_admin_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(p_name);
  v_slug text := pg_catalog.lower(pg_catalog.btrim(p_slug));
  v_admin_email text := pg_catalog.lower(pg_catalog.btrim(p_admin_email));
  v_admin_user_id uuid;
  v_community_id uuid;
begin
  if (select auth.uid()) is null or not private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'Only a platform admin can provision a community.';
  end if;

  if v_name is null or pg_catalog.char_length(v_name) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'Community name must be 1 to 100 characters.';
  end if;
  if v_slug is null
    or pg_catalog.char_length(v_slug) not between 3 and 50
    or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  then
    raise exception using errcode = '22023', message = 'Community URL must use 3 to 50 lowercase letters, numbers, or hyphens.';
  end if;
  if v_admin_email is null
    or pg_catalog.char_length(v_admin_email) > 254
    or v_admin_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  then
    raise exception using errcode = '22023', message = 'A valid first admin email is required.';
  end if;

  select u.id into v_admin_user_id
  from auth.users u
  where pg_catalog.lower(u.email) = v_admin_email
  order by u.created_at
  limit 1;
  if not found then
    -- The caller sends an Auth invitation and retries this function.
    raise exception using errcode = 'P0002', message = 'The first admin account does not exist yet.';
  end if;
  if v_admin_user_id = (select auth.uid()) then
    raise exception using errcode = '22023', message = 'Choose an email other than the signed-in platform admin.';
  end if;

  insert into public.profiles (id)
  values (v_admin_user_id)
  on conflict (id) do nothing;

  insert into public.communities (name, slug)
  values (v_name, v_slug)
  returning id into v_community_id;

  insert into public.memberships (community_id, user_id, role)
  values (v_community_id, v_admin_user_id, 'admin'::public.member_role);

  return v_community_id;
end;
$$;

revoke all on function public.create_platform_community(text, text, text) from public, anon;
grant execute on function public.create_platform_community(text, text, text) to authenticated;
comment on function public.create_platform_community(text, text, text) is
  'Creates a trial community for an existing Auth email and assigns that account as its first admin; platform admins only.';
