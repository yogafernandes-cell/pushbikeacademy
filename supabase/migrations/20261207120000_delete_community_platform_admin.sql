-- Add explicit, name-confirmed permanent deletion for a community.
-- Rollback can remove this RPC, but cannot restore records deleted through it.
create or replace function public.delete_community(
  p_community_id uuid,
  p_expected_name text,
  p_validate_only boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community_name text;
  v_community_slug text;
  v_expected_name text := pg_catalog.btrim(p_expected_name);
begin
  if (select auth.uid()) is null or not private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'Only a platform admin can delete a community.';
  end if;

  select c.name, c.slug
  into v_community_name, v_community_slug
  from public.communities c
  where c.id = p_community_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Community was not found.';
  end if;
  if v_expected_name is null or v_expected_name is distinct from v_community_name then
    raise exception using errcode = '22023', message = 'Community name confirmation does not match.';
  end if;
  if p_validate_only then
    return;
  end if;

  -- Keep the platform audit event. Its target FK becomes NULL on community deletion.
  insert into public.platform_audit_logs (
    actor_user_id, action, target_community_id, metadata
  )
  values (
    (select auth.uid()),
    'delete_community',
    p_community_id,
    pg_catalog.jsonb_build_object('community_name', v_community_name, 'community_slug', v_community_slug)
  );

  -- Remove rows with restrictive foreign keys before their parents cascade.
  delete from public.consents where community_id = p_community_id;
  delete from public.registrations where community_id = p_community_id;
  delete from public.assessment_results where community_id = p_community_id;
  delete from public.levels where community_id = p_community_id;
  delete from public.curricula where community_id = p_community_id;

  -- The remaining tenant rows cascade from communities. Parent-owned children,
  -- Auth accounts, trial claims, and the platform audit event are retained.
  delete from public.communities where id = p_community_id;
end;
$$;

revoke all on function public.delete_community(uuid, text, boolean) from public, anon;
grant execute on function public.delete_community(uuid, text, boolean) to authenticated;
comment on function public.delete_community(uuid, text, boolean) is
  'Validates or permanently deletes one community after exact-name confirmation; callable only by platform admins.';
