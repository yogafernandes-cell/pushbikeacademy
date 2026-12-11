-- Add filterable cashbook metadata and auditable invoice installments.

create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount bigint not null check (amount > 0),
  payment_date date not null default current_date,
  cash_account text check (cash_account in ('cash', 'bank', 'ewallet')),
  event_name text check (event_name is null or char_length(event_name) <= 120),
  reference_number text check (reference_number is null or char_length(reference_number) <= 80),
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  rejection_reason text,
  created_by uuid references auth.users(id) on delete set null,
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.invoice_payments enable row level security;
revoke all on public.invoice_payments from anon;
grant select on public.invoice_payments to authenticated;

create index invoice_payments_community_invoice_created_idx
  on public.invoice_payments (community_id, invoice_id, created_at desc);
create index invoice_payments_community_status_idx
  on public.invoice_payments (community_id, status, payment_date desc);

drop policy if exists invoice_payments_select_admin_parent on public.invoice_payments;
create policy invoice_payments_select_admin_parent
  on public.invoice_payments for select to authenticated
  using (
    private.community_readable(community_id)
    and (
      private.has_role(community_id, 'admin')
      or exists (
        select 1
        from public.invoices i
        where i.id = invoice_payments.invoice_id
          and i.community_id = invoice_payments.community_id
          and private.is_parent_of(i.student_id)
      )
    )
  );

alter table public.cash_transactions
  add column cash_account text check (cash_account in ('cash', 'bank', 'ewallet')),
  add column event_name text check (event_name is null or char_length(event_name) <= 120),
  add column receipt_number text check (receipt_number is null or char_length(receipt_number) <= 80),
  add column student_id uuid references public.students(id) on delete set null,
  add column invoice_payment_id uuid references public.invoice_payments(id) on delete set null;

drop index if exists public.cash_transactions_invoice_id_uidx;
create unique index cash_transactions_invoice_payment_id_uidx
  on public.cash_transactions (invoice_payment_id)
  where invoice_payment_id is not null;
create index cash_transactions_community_account_date_idx
  on public.cash_transactions (community_id, cash_account, transaction_date desc);
create index cash_transactions_community_student_date_idx
  on public.cash_transactions (community_id, student_id, transaction_date desc);

drop policy if exists "cash_transactions_delete_admin" on public.cash_transactions;
create policy "cash_transactions_delete_admin"
  on public.cash_transactions for delete to authenticated
  using (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
    and invoice_id is null
    and invoice_payment_id is null
  );

drop policy if exists "cash_transactions_update_admin" on public.cash_transactions;
create policy "cash_transactions_update_admin"
  on public.cash_transactions for update to authenticated
  using (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
    and invoice_id is null
    and invoice_payment_id is null
  )
  with check (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
    and invoice_id is null
    and invoice_payment_id is null
  );

do $$
begin
  if exists (
    select 1 from public.invoices
    where status = 'paid'::public.invoice_status
      and amount > 2147483647
  ) then
    raise exception 'Paid invoices above the cashbook amount limit must be corrected before this migration.';
  end if;
end;
$$;

insert into public.invoice_payments (
  community_id, invoice_id, amount, payment_date, cash_account,
  proof_path, status, created_at, confirmed_at
)
select
  i.community_id,
  i.id,
  i.amount,
  coalesce((i.paid_at at time zone 'Asia/Jakarta')::date, (i.created_at at time zone 'Asia/Jakarta')::date),
  null,
  i.proof_path,
  'confirmed',
  coalesce(i.paid_at, i.created_at),
  coalesce(i.paid_at, i.created_at)
from public.invoices i
where i.status = 'paid'::public.invoice_status
  and i.amount > 0
  and not exists (
    select 1 from public.invoice_payments p
    where p.community_id = i.community_id and p.invoice_id = i.id
  );

update public.cash_transactions ct
set student_id = i.student_id,
    invoice_payment_id = p.id
from public.invoices i
join public.invoice_payments p
  on p.community_id = i.community_id
 and p.invoice_id = i.id
 and p.status = 'confirmed'
where ct.community_id = i.community_id
  and ct.invoice_id = i.id
  and ct.invoice_payment_id is null;

insert into public.cash_transactions (
  community_id, type, category, amount, transaction_date, description,
  invoice_id, invoice_payment_id, student_id
)
select
  p.community_id,
  'income',
  'Iuran / Pendaftaran',
  p.amount::integer,
  p.payment_date,
  i.title || ' - ' || coalesce(s.name, 'Rider'),
  p.invoice_id,
  p.id,
  i.student_id
from public.invoice_payments p
join public.invoices i
  on i.id = p.invoice_id and i.community_id = p.community_id
left join public.students s
  on s.id = i.student_id and s.community_id = i.community_id
where p.status = 'confirmed'
  and not exists (
    select 1 from public.cash_transactions ct
    where ct.invoice_payment_id = p.id
  );

create or replace function private.enforce_cash_transaction_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invoice_community_id uuid;
  invoice_student_id uuid;
  payment_community_id uuid;
  payment_invoice_id uuid;
begin
  if new.student_id is not null and not exists (
    select 1 from public.students s
    where s.id = new.student_id and s.community_id = new.community_id
  ) then
    raise exception using errcode = '23514', message = 'Cash transaction and student must belong to the same community.';
  end if;

  if new.invoice_id is not null then
    select i.community_id, i.student_id
      into invoice_community_id, invoice_student_id
    from public.invoices i
    where i.id = new.invoice_id;
    if invoice_community_id is distinct from new.community_id
      or (new.student_id is not null and new.student_id is distinct from invoice_student_id) then
      raise exception using errcode = '23514', message = 'Cash transaction and invoice must belong to the same community and student.';
    end if;
    new.student_id := invoice_student_id;
  end if;

  if new.invoice_payment_id is not null then
    select p.community_id, p.invoice_id
      into payment_community_id, payment_invoice_id
    from public.invoice_payments p
    where p.id = new.invoice_payment_id;
    if payment_community_id is distinct from new.community_id
      or payment_invoice_id is distinct from new.invoice_id then
      raise exception using errcode = '23514', message = 'Cash transaction and invoice payment must belong to the same community and invoice.';
    end if;
  end if;
  return new;
end;
$$;

create trigger cash_transactions_tenant_check
  before insert or update on public.cash_transactions
  for each row execute function private.enforce_cash_transaction_tenant();

create or replace function private.enforce_invoice_payment_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.invoices i
    where i.id = new.invoice_id and i.community_id = new.community_id
  ) then
    raise exception using errcode = '23514', message = 'Invoice payment and invoice must belong to the same community.';
  end if;
  return new;
end;
$$;

create trigger invoice_payments_tenant_check
  before insert or update on public.invoice_payments
  for each row execute function private.enforce_invoice_payment_tenant();

create or replace function public.submit_invoice_payment(
  p_community_id uuid,
  p_invoice_id uuid,
  p_amount bigint,
  p_cash_account text,
  p_event_name text,
  p_reference_number text,
  p_proof_path text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invoice_row public.invoices%rowtype;
  payment_id uuid;
  committed_amount bigint;
  path_prefix text;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Sign-in is required.';
  end if;

  select i.* into invoice_row
  from public.invoices i
  where i.id = p_invoice_id and i.community_id = p_community_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Invoice was not found in this community.';
  end if;
  if not private.is_parent_of(invoice_row.student_id)
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only the linked parent can submit a payment for an active invoice.';
  end if;
  if invoice_row.status = 'void'::public.invoice_status then
    raise exception using errcode = '23514', message = 'Cancelled invoices cannot receive payments.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 2147483647
    or p_cash_account is null or p_cash_account not in ('cash', 'bank', 'ewallet')
    or nullif(btrim(p_proof_path), '') is null then
    raise exception using errcode = '22023', message = 'Payment amount, account, and proof are required.';
  end if;
  path_prefix := p_community_id::text || '/' || p_invoice_id::text || '/';
  if left(p_proof_path, length(path_prefix)) <> path_prefix
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'invoice-proofs' and o.name = p_proof_path
    ) then
    raise exception using errcode = '22023', message = 'Payment proof path is invalid.';
  end if;

  select coalesce(sum(p.amount), 0) into committed_amount
  from public.invoice_payments p
  where p.community_id = p_community_id
    and p.invoice_id = p_invoice_id
    and p.status in ('confirmed', 'pending');
  if committed_amount + p_amount > invoice_row.amount then
    raise exception using errcode = '23514', message = 'Payment exceeds the remaining invoice balance.';
  end if;

  insert into public.invoice_payments (
    community_id, invoice_id, amount, payment_date, cash_account,
    event_name, reference_number, proof_path, status, created_by
  )
  values (
    p_community_id, p_invoice_id, p_amount,
    (pg_catalog.now() at time zone 'Asia/Jakarta')::date,
    p_cash_account, nullif(btrim(p_event_name), ''),
    nullif(btrim(p_reference_number), ''), p_proof_path, 'pending',
    (select auth.uid())
  )
  returning id into payment_id;
  return payment_id;
end;
$$;

create or replace function public.record_invoice_payment(
  p_community_id uuid,
  p_invoice_id uuid,
  p_amount bigint,
  p_cash_account text,
  p_payment_date date,
  p_event_name text,
  p_reference_number text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invoice_row public.invoices%rowtype;
  payment_id uuid;
  paid_amount bigint;
  committed_amount bigint;
  student_name text;
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can record a payment.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 2147483647
    or p_cash_account is null or p_cash_account not in ('cash', 'bank', 'ewallet')
    or p_payment_date is null then
    raise exception using errcode = '22023', message = 'Payment amount, account, and date are required.';
  end if;

  select i.* into invoice_row
  from public.invoices i
  where i.id = p_invoice_id and i.community_id = p_community_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Invoice was not found in this community.';
  end if;
  if invoice_row.status = 'void'::public.invoice_status then
    raise exception using errcode = '23514', message = 'Cancelled invoices cannot receive payments.';
  end if;

  select
    coalesce(sum(p.amount) filter (where p.status = 'confirmed'), 0),
    coalesce(sum(p.amount) filter (where p.status in ('confirmed', 'pending')), 0)
  into paid_amount, committed_amount
  from public.invoice_payments p
  where p.community_id = p_community_id
    and p.invoice_id = p_invoice_id;
  if committed_amount + p_amount > invoice_row.amount then
    raise exception using errcode = '23514', message = 'Payment exceeds the remaining invoice balance.';
  end if;

  insert into public.invoice_payments (
    community_id, invoice_id, amount, payment_date, cash_account,
    event_name, reference_number, status, created_by, confirmed_by, confirmed_at
  )
  values (
    p_community_id, p_invoice_id, p_amount, p_payment_date, p_cash_account,
    nullif(btrim(p_event_name), ''), nullif(btrim(p_reference_number), ''),
    'confirmed', (select auth.uid()), (select auth.uid()), pg_catalog.now()
  )
  returning id into payment_id;

  select s.name into student_name
  from public.students s
  where s.id = invoice_row.student_id and s.community_id = p_community_id;

  insert into public.cash_transactions (
    community_id, type, category, amount, transaction_date, description,
    cash_account, event_name, receipt_number, invoice_id, invoice_payment_id,
    student_id, created_by
  )
  values (
    p_community_id, 'income', 'Iuran / Pendaftaran', p_amount::integer,
    p_payment_date, invoice_row.title || ' - ' || coalesce(student_name, 'Rider'),
    p_cash_account, nullif(btrim(p_event_name), ''),
    nullif(btrim(p_reference_number), ''), p_invoice_id, payment_id,
    invoice_row.student_id, (select auth.uid())
  );

  update public.invoices
  set status = case when paid_amount + p_amount >= invoice_row.amount
        then 'paid'::public.invoice_status else 'unpaid'::public.invoice_status end,
      paid_at = case when paid_amount + p_amount >= invoice_row.amount
        then pg_catalog.now() else null end
  where id = p_invoice_id and community_id = p_community_id;
  return payment_id;
end;
$$;

create or replace function public.confirm_invoice_payment(
  p_community_id uuid,
  p_payment_id uuid,
  p_cash_account text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment_row public.invoice_payments%rowtype;
  invoice_row public.invoices%rowtype;
  paid_amount bigint;
  student_name text;
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can confirm a payment.';
  end if;
  if p_cash_account is null or p_cash_account not in ('cash', 'bank', 'ewallet') then
    raise exception using errcode = '22023', message = 'Cash account is invalid.';
  end if;

  select p.* into payment_row
  from public.invoice_payments p
  where p.id = p_payment_id and p.community_id = p_community_id
  for update;
  if not found or payment_row.status <> 'pending' then
    raise exception using errcode = '23514', message = 'Pending payment was not found.';
  end if;

  select i.* into invoice_row
  from public.invoices i
  where i.id = payment_row.invoice_id and i.community_id = p_community_id
  for update;
  if not found or invoice_row.status = 'void'::public.invoice_status then
    raise exception using errcode = '23514', message = 'Invoice is not available for payment.';
  end if;

  select coalesce(sum(p.amount), 0) into paid_amount
  from public.invoice_payments p
  where p.community_id = p_community_id
    and p.invoice_id = invoice_row.id
    and p.status = 'confirmed';
  if paid_amount + payment_row.amount > invoice_row.amount then
    raise exception using errcode = '23514', message = 'Payment exceeds the remaining invoice balance.';
  end if;
  if payment_row.amount > 2147483647 then
    raise exception using errcode = '22003', message = 'Payment exceeds the cashbook amount limit.';
  end if;

  update public.invoice_payments
  set status = 'confirmed',
      cash_account = p_cash_account,
      confirmed_by = (select auth.uid()),
      confirmed_at = pg_catalog.now()
  where id = payment_row.id and community_id = p_community_id;

  select s.name into student_name
  from public.students s
  where s.id = invoice_row.student_id and s.community_id = p_community_id;

  insert into public.cash_transactions (
    community_id, type, category, amount, transaction_date, description,
    cash_account, event_name, receipt_number, invoice_id, invoice_payment_id,
    student_id, created_by
  )
  values (
    p_community_id, 'income', 'Iuran / Pendaftaran', payment_row.amount::integer,
    payment_row.payment_date, invoice_row.title || ' - ' || coalesce(student_name, 'Rider'),
    p_cash_account, payment_row.event_name, payment_row.reference_number,
    invoice_row.id, payment_row.id, invoice_row.student_id, (select auth.uid())
  );

  update public.invoices
  set status = case when paid_amount + payment_row.amount >= invoice_row.amount
        then 'paid'::public.invoice_status else 'unpaid'::public.invoice_status end,
      paid_at = case when paid_amount + payment_row.amount >= invoice_row.amount
        then pg_catalog.now() else null end
  where id = invoice_row.id and community_id = p_community_id;
end;
$$;

create or replace function public.reject_invoice_payment(
  p_community_id uuid,
  p_payment_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can reject a payment.';
  end if;

  update public.invoice_payments
  set status = 'rejected',
      rejection_reason = nullif(btrim(p_reason), '')
  where id = p_payment_id
    and community_id = p_community_id
    and status = 'pending';
  if not found then
    raise exception using errcode = 'P0002', message = 'Pending payment was not found.';
  end if;
end;
$$;

create or replace function public.set_invoice_status(
  p_community_id uuid,
  p_invoice_id uuid,
  p_status public.invoice_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invoice_row public.invoices%rowtype;
  confirmed_amount bigint;
  pending_amount bigint;
  remaining_amount bigint;
begin
  if (select auth.uid()) is null
    or not private.has_role(p_community_id, 'admin')
    or not private.community_writable(p_community_id) then
    raise exception using errcode = '42501', message = 'Only an active community admin can update invoices.';
  end if;
  if p_status is null
    or p_status not in (
      'unpaid'::public.invoice_status,
      'paid'::public.invoice_status,
      'void'::public.invoice_status
    ) then
    raise exception using errcode = '22023', message = 'Invoice status is invalid.';
  end if;

  select i.* into invoice_row
  from public.invoices i
  where i.id = p_invoice_id and i.community_id = p_community_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Invoice was not found in this community.';
  end if;

  select
    coalesce(sum(p.amount) filter (where p.status = 'confirmed'), 0),
    coalesce(sum(p.amount) filter (where p.status = 'pending'), 0)
  into confirmed_amount, pending_amount
  from public.invoice_payments p
  where p.community_id = p_community_id and p.invoice_id = p_invoice_id;

  if p_status = 'paid'::public.invoice_status then
    remaining_amount := invoice_row.amount - confirmed_amount;
    if pending_amount > 0 then
      raise exception using errcode = '23514', message = 'Review pending payments before completing this invoice.';
    end if;
    if remaining_amount > 0 then
      perform public.record_invoice_payment(
        p_community_id, p_invoice_id, remaining_amount, 'cash',
        (pg_catalog.now() at time zone 'Asia/Jakarta')::date, null, null
      );
    else
      update public.invoices
      set status = 'paid'::public.invoice_status,
          paid_at = coalesce(paid_at, pg_catalog.now())
      where id = p_invoice_id and community_id = p_community_id;
    end if;
  elsif p_status = 'unpaid'::public.invoice_status then
    update public.invoice_payments
    set status = 'rejected',
        rejection_reason = 'Dikoreksi oleh admin'
    where community_id = p_community_id
      and invoice_id = p_invoice_id
      and status in ('pending', 'confirmed');
    delete from public.cash_transactions
    where community_id = p_community_id and invoice_id = p_invoice_id;
    update public.invoices
    set status = 'unpaid'::public.invoice_status, paid_at = null
    where id = p_invoice_id and community_id = p_community_id;
  else
    if confirmed_amount > 0 then
      raise exception using errcode = '23514', message = 'Invoices with confirmed payments cannot be cancelled.';
    end if;
    update public.invoice_payments
    set status = 'rejected',
        rejection_reason = 'Tagihan dibatalkan'
    where community_id = p_community_id
      and invoice_id = p_invoice_id
      and status = 'pending';
    update public.invoices
    set status = 'void'::public.invoice_status, paid_at = null, proof_path = null
    where id = p_invoice_id and community_id = p_community_id;
  end if;
end;
$$;

drop policy if exists invoice_proofs_insert_parent on storage.objects;
create policy invoice_proofs_insert_parent
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'invoice-proofs'
    and exists (
      select 1 from public.invoices i
      where i.community_id::text = (storage.foldername(name))[1]
        and i.id::text = (storage.foldername(name))[2]
        and private.is_parent_of(i.student_id)
        and private.community_writable(i.community_id)
    )
  );

revoke all on function public.submit_invoice_payment(uuid, uuid, bigint, text, text, text, text)
  from public, anon;
revoke all on function public.record_invoice_payment(uuid, uuid, bigint, text, date, text, text)
  from public, anon;
revoke all on function public.confirm_invoice_payment(uuid, uuid, text)
  from public, anon;
revoke all on function public.reject_invoice_payment(uuid, uuid, text)
  from public, anon;
revoke all on function public.set_invoice_status(uuid, uuid, public.invoice_status)
  from public, anon;
grant execute on function public.submit_invoice_payment(uuid, uuid, bigint, text, text, text, text)
  to authenticated;
grant execute on function public.record_invoice_payment(uuid, uuid, bigint, text, date, text, text)
  to authenticated;
grant execute on function public.confirm_invoice_payment(uuid, uuid, text)
  to authenticated;
grant execute on function public.reject_invoice_payment(uuid, uuid, text)
  to authenticated;
grant execute on function public.set_invoice_status(uuid, uuid, public.invoice_status)
  to authenticated;
