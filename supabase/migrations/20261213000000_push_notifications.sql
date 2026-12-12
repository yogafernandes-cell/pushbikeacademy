create schema if not exists extensions;
create schema if not exists vault;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (
    endpoint ~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com)(/|$)'
  ),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
create policy push_subscriptions_owner_access on public.push_subscriptions
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table public.push_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  event_type text not null check (event_type in (
    'training_created',
    'training_updated',
    'training_reminder',
    'invoice_created',
    'payment_confirmed',
    'payment_rejected'
  )),
  entity_id uuid not null,
  scheduled_for timestamptz,
  created_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  processed_at timestamptz,
  last_error text,
  check ((event_type = 'training_reminder') = (scheduled_for is not null))
);
alter table public.push_notification_outbox enable row level security;
revoke all on public.push_notification_outbox from public, anon, authenticated;
grant all on public.push_notification_outbox to service_role;
create index push_notification_outbox_ready_idx
  on public.push_notification_outbox (available_at, created_at)
  where processed_at is null;
create unique index push_notification_training_reminder_uidx
  on public.push_notification_outbox (entity_id, scheduled_for)
  where event_type = 'training_reminder';

create table public.push_notification_deliveries (
  notification_id uuid not null references public.push_notification_outbox (id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (notification_id, subscription_id)
);
alter table public.push_notification_deliveries enable row level security;
revoke all on public.push_notification_deliveries from public, anon, authenticated;
grant all on public.push_notification_deliveries to service_role;
create index push_notification_deliveries_pending_idx
  on public.push_notification_deliveries (notification_id, next_attempt_at)
  where status = 'pending';

create or replace function private.enqueue_push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_type text;
  v_community_id uuid;
  v_entity_id uuid;
begin
  if tg_table_name = 'community_trainings' then
    if tg_op = 'INSERT' then
      v_event_type := 'training_created';
      v_community_id := new.community_id;
      v_entity_id := new.id;
    elsif new.title is distinct from old.title
      or new.details is distinct from old.details
      or new.starts_at is distinct from old.starts_at
      or new.location is distinct from old.location
      or new.cancelled_at is distinct from old.cancelled_at
      or new.coach_user_id is distinct from old.coach_user_id then
      v_event_type := 'training_updated';
      v_community_id := new.community_id;
      v_entity_id := new.id;
    end if;
  elsif tg_table_name = 'invoices' and tg_op = 'INSERT' then
    v_event_type := 'invoice_created';
    v_community_id := new.community_id;
    v_entity_id := new.id;
  elsif tg_table_name = 'invoice_payments' then
    if tg_op = 'INSERT' then
      if new.status = 'confirmed' then
        v_event_type := 'payment_confirmed';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.status is distinct from old.status then
        if new.status = 'confirmed' then
          v_event_type := 'payment_confirmed';
        elsif new.status = 'rejected' then
          v_event_type := 'payment_rejected';
        end if;
      end if;
    end if;
    if v_event_type is not null then
      v_community_id := new.community_id;
      v_entity_id := new.id;
    end if;
  end if;

  if v_event_type is not null then
    insert into public.push_notification_outbox (community_id, event_type, entity_id)
    values (v_community_id, v_event_type, v_entity_id);
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_push_notification()
  from public, anon, authenticated;

create trigger community_trainings_push_notification
  after insert or update on public.community_trainings
  for each row execute function private.enqueue_push_notification();
create trigger invoices_push_notification
  after insert on public.invoices
  for each row execute function private.enqueue_push_notification();
create trigger invoice_payments_push_notification
  after insert or update on public.invoice_payments
  for each row execute function private.enqueue_push_notification();

create or replace function public.get_push_notification_recipient_ids(p_notification_id uuid)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with notification as (
    select o.community_id, o.event_type, o.entity_id, o.scheduled_for
    from public.push_notification_outbox o
    where o.id = p_notification_id
  ),
  training_recipients as (
    select sg.parent_user_id as user_id
    from notification n
    join public.community_trainings t
      on t.id = n.entity_id and t.community_id = n.community_id
    join public.students s
      on s.community_id = t.community_id and s.is_active
    join public.student_guardians sg
      on sg.community_id = s.community_id and sg.student_id = s.id
    join public.memberships m
      on m.community_id = sg.community_id
      and m.user_id = sg.parent_user_id
      and m.role = 'parent'
    where n.event_type in ('training_created', 'training_updated', 'training_reminder')
      and (
        n.event_type <> 'training_reminder'
        or (
          t.cancelled_at is null
          and n.scheduled_for = t.starts_at - interval '1 hour'
          and t.starts_at > pg_catalog.now()
          and t.starts_at > pg_catalog.now() + interval '58 minutes'
          and t.starts_at <= pg_catalog.now() + interval '1 hour'
        )
      )
  ),
  invoice_recipients as (
    select sg.parent_user_id as user_id
    from notification n
    join public.invoices i
      on i.id = n.entity_id
      and i.community_id = n.community_id
      and i.status <> 'void'::public.invoice_status
    join public.student_guardians sg
      on sg.community_id = i.community_id and sg.student_id = i.student_id
    join public.memberships m
      on m.community_id = sg.community_id
      and m.user_id = sg.parent_user_id
      and m.role = 'parent'
    where n.event_type = 'invoice_created'
  ),
  payment_recipients as (
    select sg.parent_user_id as user_id
    from notification n
    join public.invoice_payments p
      on p.id = n.entity_id
      and p.community_id = n.community_id
      and (
        (n.event_type = 'payment_confirmed' and p.status = 'confirmed')
        or (n.event_type = 'payment_rejected' and p.status = 'rejected')
      )
    join public.invoices i
      on i.id = p.invoice_id and i.community_id = p.community_id
    join public.student_guardians sg
      on sg.community_id = i.community_id and sg.student_id = i.student_id
    join public.memberships m
      on m.community_id = sg.community_id
      and m.user_id = sg.parent_user_id
      and m.role = 'parent'
    where n.event_type in ('payment_confirmed', 'payment_rejected')
  )
  select distinct recipients.user_id
  from (
    select user_id from training_recipients
    union all
    select user_id from invoice_recipients
    union all
    select user_id from payment_recipients
  ) recipients
  where recipients.user_id is not null;
$$;
revoke all on function public.get_push_notification_recipient_ids(uuid)
  from public, anon, authenticated;
grant execute on function public.get_push_notification_recipient_ids(uuid) to service_role;

create or replace function public.claim_push_notification_outbox(p_limit integer default 10)
returns table (
  id uuid,
  community_id uuid,
  event_type text,
  entity_id uuid,
  scheduled_for timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with selected as (
    select o.id
    from public.push_notification_outbox o
    where o.processed_at is null
      and o.available_at <= pg_catalog.now()
      and (o.locked_until is null or o.locked_until <= pg_catalog.now())
    order by o.created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 10), 50))
  )
  update public.push_notification_outbox o
  set locked_until = pg_catalog.now() + interval '5 minutes',
      attempts = o.attempts + 1
  from selected
  where o.id = selected.id
  returning o.id, o.community_id, o.event_type, o.entity_id, o.scheduled_for;
end;
$$;
revoke all on function public.claim_push_notification_outbox(integer)
  from public, anon, authenticated;
grant execute on function public.claim_push_notification_outbox(integer) to service_role;

create or replace function private.run_push_notification_scheduler()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispatch_url text;
  v_dispatch_secret text;
begin
  insert into public.push_notification_outbox (
    community_id, event_type, entity_id, scheduled_for
  )
  select t.community_id, 'training_reminder', t.id, t.starts_at - interval '1 hour'
  from public.community_trainings t
  where t.cancelled_at is null
    and t.starts_at > pg_catalog.now() + interval '59 minutes'
    and t.starts_at <= pg_catalog.now() + interval '1 hour'
  on conflict (entity_id, scheduled_for) where event_type = 'training_reminder' do nothing;

  select s.decrypted_secret into v_dispatch_url
  from vault.decrypted_secrets s
  where s.name = 'push_dispatch_url';
  select s.decrypted_secret into v_dispatch_secret
  from vault.decrypted_secrets s
  where s.name = 'push_dispatch_secret';

  if nullif(pg_catalog.btrim(v_dispatch_url), '') is null
    or nullif(pg_catalog.btrim(v_dispatch_secret), '') is null then
    raise warning 'Push dispatch URL or secret is missing from Supabase Vault.';
    return;
  end if;

  perform net.http_post(
    url := v_dispatch_url,
    body := '{}'::jsonb,
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_dispatch_secret
    ),
    timeout_milliseconds := 10000
  );
end;
$$;
revoke all on function private.run_push_notification_scheduler()
  from public, anon, authenticated, service_role;

do $$
declare
  v_job_id bigint;
begin
  select j.jobid into v_job_id
  from cron.job j
  where j.jobname = 'push-notification-dispatch';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'push-notification-dispatch',
    '* * * * *',
    'select private.run_push_notification_scheduler();'
  );
end;
$$;
