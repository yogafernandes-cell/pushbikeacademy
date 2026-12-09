-- Keep invoice proof access aligned with community visibility and write status.
-- Existing uploaded files and invoice records are preserved.
drop policy if exists "invoice_proofs_select" on storage.objects;
create policy "invoice_proofs_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'invoice-proofs'
    and (
      private.registration_admin(((storage.foldername(name))[1])::uuid)
      or exists (
        select 1 from public.invoices i
        where i.community_id::text = (storage.foldername(name))[1]
          and i.id::text = (storage.foldername(name))[2]
          and private.community_readable(i.community_id)
          and private.is_parent_of(i.student_id)
      )
    )
  );

drop policy if exists "invoice_proofs_delete" on storage.objects;
create policy "invoice_proofs_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'invoice-proofs'
    and (
      (
        private.has_role(((storage.foldername(name))[1])::uuid, 'admin')
        and private.community_writable(((storage.foldername(name))[1])::uuid)
      )
      or exists (
        select 1 from public.invoices i
        where i.community_id::text = (storage.foldername(name))[1]
          and i.id::text = (storage.foldername(name))[2]
          and private.community_writable(i.community_id)
          and private.is_parent_of(i.student_id)
      )
    )
  );
