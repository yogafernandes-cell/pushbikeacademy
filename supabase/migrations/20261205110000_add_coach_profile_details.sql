-- Expand coach details without changing existing accounts or memberships.
-- Rollback is safe only before values are entered: drop the RPC, then these two
-- nullable columns. Once used, retain the data unless a separately approved
-- export/removal is completed.
alter table public.profiles
  add column if not exists gender text
    check (gender is null or gender in ('male', 'female', 'other', 'undisclosed'));

alter table public.memberships
  add column if not exists origin_community_name text;

alter table public.memberships
  drop constraint if exists memberships_coach_origin_community_check;
alter table public.memberships
  add constraint memberships_coach_origin_community_check
    check (
      origin_community_name is null
      or (
        role = 'coach'::public.member_role
        and pg_catalog.char_length(pg_catalog.btrim(origin_community_name)) between 1 and 120
      )
    );

create or replace function public.update_coach_member_details(
  p_community_id uuid,
  p_coach_user_id uuid,
  p_gender text,
  p_origin_community_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_origin_community_name text := nullif(pg_catalog.btrim(p_origin_community_name), '');
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can update coach details.';
  end if;

  if p_gender is not null
    and p_gender not in ('male', 'female', 'other', 'undisclosed') then
    raise exception using errcode = '22023', message = 'Coach gender value is invalid.';
  end if;
  if v_origin_community_name is not null
    and pg_catalog.char_length(v_origin_community_name) > 120 then
    raise exception using errcode = '22023', message = 'Origin community name cannot exceed 120 characters.';
  end if;
  if not exists (
    select 1 from public.memberships m
    where m.community_id = p_community_id
      and m.user_id = p_coach_user_id
      and m.role = 'coach'::public.member_role
  ) then
    raise exception using errcode = 'P0002', message = 'Coach membership was not found in this community.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_coach_user_id) then
    raise exception using errcode = 'P0002', message = 'Coach profile was not found.';
  end if;

  if p_gender is not null then
    update public.profiles
    set gender = p_gender
    where id = p_coach_user_id;
  end if;

  if v_origin_community_name is not null then
    update public.memberships
    set origin_community_name = v_origin_community_name
    where community_id = p_community_id
      and user_id = p_coach_user_id
      and role = 'coach'::public.member_role;
  end if;
end;
$$;

revoke all on function public.update_coach_member_details(uuid, uuid, text, text)
  from public, anon;
grant execute on function public.update_coach_member_details(uuid, uuid, text, text)
  to authenticated;

comment on column public.profiles.gender is
  'Optional profile gender; values are male, female, other, or undisclosed.';
comment on column public.memberships.origin_community_name is
  'Optional free-text community where this coach originally comes from; specific to this membership.';
comment on function public.update_coach_member_details(uuid, uuid, text, text) is
  'Updates optional coach gender and origin community after checking the caller is an active admin of the destination community.';
