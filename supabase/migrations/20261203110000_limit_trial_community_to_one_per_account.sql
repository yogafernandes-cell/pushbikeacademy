-- One account can claim a free trial for only one community.
-- Keep the claim if the community is upgraded, archived, or the creator is removed.
create table if not exists public.community_trial_claims (
  user_id uuid primary key references auth.users (id) on delete cascade,
  community_id uuid unique references public.communities (id) on delete set null,
  claimed_at timestamptz not null default now()
);
alter table public.community_trial_claims enable row level security;
revoke all on public.community_trial_claims from public, anon, authenticated;
comment on table public.community_trial_claims is
  'Permanent record that an account used its one free community trial.';

-- Communities created through create_community() get their first admin membership
-- in the same transaction; both created_at defaults use now(). Backfill only when
-- exactly one admin matches, and keep one claim per account.
with identifiable_creators as (
  select c.id as community_id, m.user_id, c.created_at
  from public.communities c
  join public.memberships m
    on m.community_id = c.id
   and m.role = 'admin'::public.member_role
   and m.created_at = c.created_at
  where (
    select count(*) from public.memberships matching_admin
    where matching_admin.community_id = c.id
      and matching_admin.role = 'admin'::public.member_role
      and matching_admin.created_at = c.created_at
  ) = 1
), one_claim_per_user as (
  select distinct on (user_id) user_id, community_id, created_at
  from identifiable_creators
  order by user_id, created_at, community_id
)
insert into public.community_trial_claims (user_id, community_id, claimed_at)
select user_id, community_id, created_at
from one_claim_per_user
on conflict (user_id) do nothing;

create or replace function public.can_create_trial_community()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null
    and not exists (
      select 1 from public.community_trial_claims claim
      where claim.user_id = (select auth.uid())
    );
$$;
revoke all on function public.can_create_trial_community() from public, anon, authenticated;
grant execute on function public.can_create_trial_community() to authenticated;
comment on function public.can_create_trial_community() is
  'Returns whether the signed-in account has not used its one free community trial.';

create or replace function public.create_community(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_name text := pg_catalog.btrim(p_name);
  v_slug text := pg_catalog.lower(pg_catalog.btrim(p_slug));
  v_community_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Sign in before creating a community.';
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

  -- Serialize calls from the same account so concurrent requests cannot claim twice.
  perform 1 from auth.users u where u.id = v_user_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'Account not found.';
  end if;
  if exists (
    select 1 from public.community_trial_claims claim where claim.user_id = v_user_id
  ) then
    raise exception using errcode = '23514', message = 'Akun ini sudah menggunakan satu kali trial komunitas.';
  end if;

  insert into public.profiles (id)
  values (v_user_id)
  on conflict (id) do nothing;

  insert into public.communities (name, slug)
  values (v_name, v_slug)
  returning id into v_community_id;

  insert into public.community_trial_claims (user_id, community_id)
  values (v_user_id, v_community_id);

  insert into public.memberships (community_id, user_id, role)
  values (v_community_id, v_user_id, 'admin'::public.member_role);

  return v_community_id;
end;
$$;

revoke all on function public.create_community(text, text) from public, anon;
grant execute on function public.create_community(text, text) to authenticated;
comment on function public.create_community(text, text) is
  'Creates one trial community per account and assigns its creator as community admin.';
