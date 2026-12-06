-- Support fixed subscription durations and enforce expiry for paid plans.
alter table public.communities
  add column subscription_ends_at timestamptz;

alter table public.subscription_plan_requests
  add column duration_months smallint not null default 1
    check (duration_months in (1, 3, 6, 12)),
  add column monthly_price_idr_snapshot integer not null default 0
    check (monthly_price_idr_snapshot >= 0);

update public.subscription_plan_requests r
set monthly_price_idr_snapshot = coalesce(p.monthly_price_idr, 0)
from public.subscription_plans p
where p.code = r.requested_plan;

create or replace function private.snapshot_subscription_request_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_monthly_price integer;
begin
  select p.monthly_price_idr into v_monthly_price
  from public.subscription_plans p
  where p.code = new.requested_plan and p.active and p.code <> 'trial';
  if not found then
    raise exception using errcode = '23514', message = 'Selected subscription plan is unavailable.';
  end if;
  new.monthly_price_idr_snapshot := v_monthly_price;
  return new;
end;
$$;

create trigger subscription_plan_request_price_snapshot
  before insert on public.subscription_plan_requests
  for each row execute function private.snapshot_subscription_request_price();
revoke all on function private.snapshot_subscription_request_price() from public, anon, authenticated;

create or replace function private.community_writable(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin()
    or exists (
      select 1
      from public.communities c
      where c.id = p_community_id
        and c.archived_at is null
        and (
          (c.status = 'active'::public.community_status
            and (c.subscription_ends_at is null or c.subscription_ends_at > pg_catalog.now()))
          or (c.status = 'trial'::public.community_status and c.trial_ends_at > pg_catalog.now())
        )
        and private.is_member(c.id)
    );
$$;

create or replace function public.review_subscription_plan_request(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.subscription_plan_requests%rowtype;
  requested_max_riders integer;
  requested_max_coaches integer;
  active_rider_count integer;
  coach_count integer;
  current_subscription_end timestamptz;
begin
  if not private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'Only platform admins can review plan requests.';
  end if;

  select * into request_row
  from public.subscription_plan_requests
  where id = p_request_id and status = 'pending'
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Pending plan request not found.';
  end if;

  if p_approve then
    if request_row.requested_plan = 'trial' then
      raise exception using errcode = '23514', message = 'Trial is not a paid subscription plan.';
    end if;
    if request_row.duration_months not in (1, 3, 6, 12) then
      raise exception using errcode = '23514', message = 'Subscription duration is invalid.';
    end if;
    if exists (
      select 1 from public.communities
      where id = request_row.community_id
        and (archived_at is not null or status = 'suspended'::public.community_status)
    ) then
      raise exception using errcode = '23514', message = 'Archived or suspended communities cannot be activated.';
    end if;

    select max_riders, max_coaches into requested_max_riders, requested_max_coaches
    from public.subscription_plans
    where code = request_row.requested_plan and active;
    select count(*)::integer into active_rider_count
    from public.students where community_id = request_row.community_id and is_active;
    select count(*)::integer into coach_count
    from public.memberships where community_id = request_row.community_id and role = 'coach';
    if (requested_max_riders is not null and active_rider_count > requested_max_riders)
      or (requested_max_coaches is not null and coach_count > requested_max_coaches) then
      raise exception using errcode = '23514', message = 'Community exceeds the limits of the requested plan.';
    end if;

    select subscription_ends_at into current_subscription_end
    from public.communities where id = request_row.community_id;

    update public.communities
    set plan = request_row.requested_plan,
        status = 'active'::public.community_status,
        subscription_ends_at = greatest(
          coalesce(current_subscription_end, pg_catalog.now()), pg_catalog.now()
        ) + pg_catalog.make_interval(months => request_row.duration_months)
    where id = request_row.community_id;
  end if;

  update public.subscription_plan_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      decided_at = pg_catalog.now(),
      decided_by = (select auth.uid())
  where id = p_request_id;
end;
$$;

create or replace function public.activate_community_subscription(
  p_community_id uuid,
  p_plan text,
  p_duration_months smallint,
  p_trial_ends_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_subscription_end timestamptz;
begin
  if not private.is_platform_admin() then
    raise exception using errcode = '42501', message = 'Only platform admins can activate subscriptions.';
  end if;
  if p_duration_months not in (1, 3, 6, 12) then
    raise exception using errcode = '23514', message = 'Subscription duration is invalid.';
  end if;
  if not exists (
    select 1 from public.subscription_plans
    where code = p_plan and active and code <> 'trial'
  ) then
    raise exception using errcode = '23514', message = 'Selected subscription plan is unavailable.';
  end if;

  select subscription_ends_at into current_subscription_end
  from public.communities
  where id = p_community_id and archived_at is null;
  if not found then
    raise exception using errcode = 'P0002', message = 'Community does not exist or is archived.';
  end if;

  update public.communities
  set status = 'active'::public.community_status,
      plan = p_plan,
      trial_ends_at = p_trial_ends_at,
      subscription_ends_at = greatest(
        coalesce(current_subscription_end, pg_catalog.now()), pg_catalog.now()
      ) + pg_catalog.make_interval(months => p_duration_months)
  where id = p_community_id;
end;
$$;

revoke all on function public.activate_community_subscription(uuid, text, smallint, timestamptz)
  from public, anon;
grant execute on function public.activate_community_subscription(uuid, text, smallint, timestamptz)
  to authenticated;

comment on column public.communities.subscription_ends_at is
  'End of the currently paid subscription. NULL keeps legacy active communities active until a duration is recorded.';
comment on column public.subscription_plan_requests.duration_months is
  'Requested paid subscription duration: 1, 3, 6, or 12 months.';
comment on column public.subscription_plan_requests.monthly_price_idr_snapshot is
  'Monthly price captured when the package request was created; used to display its total after catalog prices change.';
