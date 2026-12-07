-- Community admins share access to the community cashbook.
-- Owner-only access remains in place for community settings and subscription management.

drop policy if exists "cash_transactions_select_admin" on public.cash_transactions;
create policy "cash_transactions_select_admin"
  on public.cash_transactions for select to authenticated
  using (
    private.has_role(community_id, 'admin')
    and private.community_readable(community_id)
  );

drop policy if exists "cash_transactions_insert_admin" on public.cash_transactions;
create policy "cash_transactions_insert_admin"
  on public.cash_transactions for insert to authenticated
  with check (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
  );

drop policy if exists "cash_transactions_update_admin" on public.cash_transactions;
create policy "cash_transactions_update_admin"
  on public.cash_transactions for update to authenticated
  using (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
  )
  with check (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
  );

drop policy if exists "cash_transactions_delete_admin" on public.cash_transactions;
create policy "cash_transactions_delete_admin"
  on public.cash_transactions for delete to authenticated
  using (
    private.has_role(community_id, 'admin')
    and private.community_writable(community_id)
  );

drop policy if exists "cash_receipts_select_admin" on storage.objects;
create policy "cash_receipts_select_admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'cash-receipts'
    and exists (
      select 1 from public.communities c
      where c.id::text = (storage.foldername(name))[1]
        and private.has_role(c.id, 'admin')
        and private.community_readable(c.id)
    )
  );

drop policy if exists "cash_receipts_insert_admin" on storage.objects;
create policy "cash_receipts_insert_admin"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cash-receipts'
    and exists (
      select 1 from public.communities c
      where c.id::text = (storage.foldername(name))[1]
        and private.has_role(c.id, 'admin')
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
        and private.has_role(c.id, 'admin')
        and private.community_writable(c.id)
    )
  );

comment on policy "cash_transactions_select_admin" on public.cash_transactions is
  'Allows admins to read cash transactions in communities where they are active members.';
comment on policy "cash_receipts_select_admin" on storage.objects is
  'Allows admins to read cash receipts for their active community.';
