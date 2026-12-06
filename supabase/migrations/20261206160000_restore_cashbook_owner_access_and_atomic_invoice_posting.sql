-- Keep direct cashbook access aligned with the owner-only community UI.
-- Invoice status changes and their ledger entry are handled in one transaction.

drop policy if exists "cash_transactions_insert_admin" on public.cash_transactions;
create policy "cash_transactions_insert_admin"
  on public.cash_transactions for insert to authenticated
  with check (
    private.is_community_owner(community_id)
    and private.community_writable(community_id)
  );

drop policy if exists "cash_transactions_update_admin" on public.cash_transactions;
create policy "cash_transactions_update_admin"
  on public.cash_transactions for update to authenticated
  using (
    private.is_community_owner(community_id)
    and private.community_writable(community_id)
  )
  with check (
    private.is_community_owner(community_id)
    and private.community_writable(community_id)
  );

drop policy if exists "cash_transactions_delete_admin" on public.cash_transactions;
create policy "cash_transactions_delete_admin"
  on public.cash_transactions for delete to authenticated
  using (
    private.is_community_owner(community_id)
    and private.community_writable(community_id)
  );

drop policy if exists "cash_receipts_insert_admin" on storage.objects;
create policy "cash_receipts_insert_admin"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cash-receipts'
    and exists (
      select 1 from public.communities c
      where c.id::text = (storage.foldername(name))[1]
        and private.is_community_owner(c.id)
        and private.community_writable(c.id)
    )
  );

drop policy if exists "cash_receipts_delete_admin" on storage.objects;
create policy "cash_receipts_delete_admin"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'cash-receipts'
    and exists (
      select 1 from public.communities c
      where c.id::text = (storage.foldername(name))[1]
        and private.is_community_owner(c.id)
        and private.community_writable(c.id)
    )
  );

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
  student_name text;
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

  update public.invoices
  set status = p_status,
      paid_at = case when p_status = 'paid'::public.invoice_status then pg_catalog.now() else null end
  where id = p_invoice_id and community_id = p_community_id;

  if p_status = 'paid'::public.invoice_status and invoice_row.amount > 0 then
    if invoice_row.amount > 2147483647 then
      raise exception using errcode = '22003', message = 'Invoice amount exceeds the cashbook amount limit.';
    end if;

    select s.name into student_name
    from public.students s
    where s.id = invoice_row.student_id and s.community_id = p_community_id;

    insert into public.cash_transactions (
      community_id, type, category, amount, transaction_date, description, invoice_id, created_by
    )
    values (
      p_community_id,
      'income',
      'Iuran / Pendaftaran',
      invoice_row.amount::integer,
      (pg_catalog.now() at time zone 'Asia/Jakarta')::date,
      invoice_row.title || ' - ' || coalesce(student_name, 'Rider'),
      p_invoice_id,
      (select auth.uid())
    )
    on conflict (invoice_id) where invoice_id is not null
    do update set
      community_id = excluded.community_id,
      type = excluded.type,
      category = excluded.category,
      amount = excluded.amount,
      transaction_date = excluded.transaction_date,
      description = excluded.description,
      created_by = excluded.created_by;
  else
    delete from public.cash_transactions
    where community_id = p_community_id and invoice_id = p_invoice_id;
  end if;
end;
$$;

revoke all on function public.set_invoice_status(uuid, uuid, public.invoice_status)
  from public, anon;
grant execute on function public.set_invoice_status(uuid, uuid, public.invoice_status)
  to authenticated;

comment on function public.set_invoice_status(uuid, uuid, public.invoice_status) is
  'Updates a community invoice and synchronizes its cashbook entry atomically. Only active community admins can call it.';
