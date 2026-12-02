-- Enforce read-only community state for cashbook writes at the database boundary.
drop policy if exists "cash_transactions_insert_admin" on public.cash_transactions;
create policy "cash_transactions_insert_admin"
  on public.cash_transactions for insert to authenticated
  with check (
    exists (
      select 1 from public.memberships m
      where m.community_id = cash_transactions.community_id
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
    )
    and private.community_writable(community_id)
  );

drop policy if exists "cash_transactions_update_admin" on public.cash_transactions;
create policy "cash_transactions_update_admin"
  on public.cash_transactions for update to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.community_id = cash_transactions.community_id
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
    )
    and private.community_writable(community_id)
  )
  with check (
    exists (
      select 1 from public.memberships m
      where m.community_id = cash_transactions.community_id
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
    )
    and private.community_writable(community_id)
  );

drop policy if exists "cash_transactions_delete_admin" on public.cash_transactions;
create policy "cash_transactions_delete_admin"
  on public.cash_transactions for delete to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.community_id = cash_transactions.community_id
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
    )
    and private.community_writable(community_id)
  );

-- Keep old receipts readable for audit purposes, while blocking writes after expiry.
drop policy if exists "cash_receipts_insert_admin" on storage.objects;
create policy "cash_receipts_insert_admin"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cash-receipts'
    and exists (
      select 1 from public.memberships m
      where m.community_id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
        and private.community_writable(m.community_id)
    )
  );

drop policy if exists "cash_receipts_delete_admin" on storage.objects;
create policy "cash_receipts_delete_admin"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'cash-receipts'
    and exists (
      select 1 from public.memberships m
      where m.community_id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
        and private.community_writable(m.community_id)
    )
  );

-- Current clients send registration_type when creating the request. Retire the
-- legacy follow-up APIs so a submitted regular request cannot be changed to trial.
revoke all on function public.submit_registration(uuid, uuid, jsonb)
  from public, anon, authenticated;
revoke all on function public.set_registration_trial(uuid, boolean)
  from public, anon, authenticated;

comment on function public.set_registration_trial(uuid, boolean) is
  'Deprecated and unavailable to app roles. Registration type is fixed when the request is submitted.';
