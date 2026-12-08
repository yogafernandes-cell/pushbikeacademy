-- Track explicit requests to open community self-registration.
-- Existing clubs remain usable; only the optional public registration flow is gated.
alter table public.communities
  add column if not exists public_registration_requested_at timestamptz,
  add column if not exists public_registration_rejected_at timestamptz;

create or replace function public.request_public_registration_approval(
  p_community_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_approved_at timestamptz;
  v_requested_at timestamptz;
  v_rejected_at timestamptz;
begin
  if (select auth.uid()) is null
    or not private.is_community_owner(p_community_id)
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only the active community owner can request public registration approval.';
  end if;

  select c.approved_at, c.public_registration_requested_at, c.public_registration_rejected_at
  into v_approved_at, v_requested_at, v_rejected_at
  from public.communities c
  where c.id = p_community_id
    and c.archived_at is null
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Community not found.';
  end if;
  if v_approved_at is not null then
    raise exception using errcode = '23514', message = 'Public registration is already approved.';
  end if;

  if v_requested_at is null then
    v_requested_at := pg_catalog.now();
    update public.communities
    set public_registration_requested_at = v_requested_at,
        public_registration_rejected_at = null
    where id = p_community_id;
  elsif v_rejected_at is not null then
    update public.communities
    set public_registration_rejected_at = null
    where id = p_community_id;
  end if;

  return v_requested_at;
end;
$$;

revoke all on function public.request_public_registration_approval(uuid) from public, anon;
grant execute on function public.request_public_registration_approval(uuid) to authenticated;
comment on function public.request_public_registration_approval(uuid) is
  'Queues a public registration approval request from the active community owner; does not gate ordinary community use.';

create or replace function public.review_public_registration_request(
  p_community_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_approved_at timestamptz;
  v_requested_at timestamptz;
begin
  if (select auth.uid()) is null or not private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'Only a platform admin can review public registration requests.';
  end if;
  if p_approve is null then
    raise exception using errcode = '22023', message = 'A review decision is required.';
  end if;

  select c.approved_at, c.public_registration_requested_at
  into v_approved_at, v_requested_at
  from public.communities c
  where c.id = p_community_id
    and c.archived_at is null
  for update;

  if not found or v_requested_at is null or v_approved_at is not null then
    raise exception using errcode = 'P0002', message = 'Pending public registration request not found.';
  end if;

  if p_approve then
    update public.communities
    set approved_at = pg_catalog.now(),
        approved_by = (select auth.uid()),
        public_registration_requested_at = null,
        public_registration_rejected_at = null
    where id = p_community_id;
  else
    update public.communities
    set public_registration_requested_at = null,
        public_registration_rejected_at = pg_catalog.now()
    where id = p_community_id;
  end if;
end;
$$;

revoke all on function public.review_public_registration_request(uuid, boolean) from public, anon;
grant execute on function public.review_public_registration_request(uuid, boolean) to authenticated;
comment on function public.review_public_registration_request(uuid, boolean) is
  'Approves or rejects an explicit community request to open public registration; only platform admins can review it.';

create or replace function public.revoke_public_registration_approval(
  p_community_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'Only a platform admin can revoke public registration approval.';
  end if;

  update public.communities
  set approved_at = null,
      approved_by = null,
      public_registration_enabled = false,
      public_registration_rejected_at = null
  where id = p_community_id
    and approved_at is not null;

  if not found then
    raise exception using errcode = 'P0002', message = 'Approved public registration not found.';
  end if;
end;
$$;

revoke all on function public.revoke_public_registration_approval(uuid) from public, anon;
grant execute on function public.revoke_public_registration_approval(uuid) to authenticated;
comment on function public.revoke_public_registration_approval(uuid) is
  'Revokes an existing public registration approval and closes registration; only platform admins can revoke it.';
