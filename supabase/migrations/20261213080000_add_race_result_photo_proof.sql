-- Add photo proof to race_results and allow parents to submit their own children's race results.

alter table public.race_results
  add column photo_proof_path text;

-- Storage bucket for race result proof photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('race-proofs', 'race-proofs', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']::text[])
on conflict (id) do update set name = excluded.name, public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Allow parents to insert race results for their own children.
drop policy if exists race_results_write_staff on public.race_results;
create policy race_results_write_staff_or_parent
  on public.race_results for all
  using (
    private.is_platform_admin()
    or (
      private.community_readable(community_id)
      and (
        private.has_role(community_id, 'admin')
        or (private.has_role(community_id, 'coach') and private.coaches_student(student_id))
        or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id))
      )
    )
  )
  with check (
    private.is_platform_admin()
    or (
      private.community_writable(community_id)
      and (
        private.has_role(community_id, 'admin')
        or (private.has_role(community_id, 'coach') and private.coaches_student(student_id))
        or (private.has_role(community_id, 'parent') and private.is_parent_of(student_id))
      )
    )
  );

-- Storage: parents can upload race proof for their own student's race result.
create policy race_proofs_upload_parent on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'race-proofs'
    and pg_catalog.cardinality(storage.foldername(name)) = 3
    and exists (
      select 1 from public.race_results r
      join public.students s on s.id = r.student_id
      where r.community_id::text = (storage.foldername(name))[1]
        and r.student_id::text = (storage.foldername(name))[2]
        and r.id::text = (storage.foldername(name))[3]
        and private.is_parent_of(r.student_id)
        and private.community_writable(r.community_id)
    )
  );

-- Storage: parents can read their own race proof.
create policy race_proofs_read_parent on storage.objects
  for select to authenticated
  using (
    bucket_id = 'race-proofs'
    and pg_catalog.cardinality(storage.foldername(name)) = 3
    and exists (
      select 1 from public.race_results r
      where r.community_id::text = (storage.foldername(name))[1]
        and r.student_id::text = (storage.foldername(name))[2]
        and r.id::text = (storage.foldername(name))[3]
        and private.is_parent_of(r.student_id)
    )
  );

-- Storage: admin and coach can read all race proofs in their community.
create policy race_proofs_read_staff on storage.objects
  for select to authenticated
  using (
    bucket_id = 'race-proofs'
    and pg_catalog.cardinality(storage.foldername(name)) = 3
    and exists (
      select 1 from public.race_results r
      where r.community_id::text = (storage.foldername(name))[1]
        and r.student_id::text = (storage.foldername(name))[2]
        and r.id::text = (storage.foldername(name))[3]
        and private.community_readable(r.community_id)
        and (
          private.has_role(r.community_id, 'admin')
          or (private.has_role(r.community_id, 'coach') and private.coaches_student(r.student_id))
        )
    )
  );

-- Storage: parents can delete their own race proof.
create policy race_proofs_delete_parent on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'race-proofs'
    and pg_catalog.cardinality(storage.foldername(name)) = 3
    and exists (
      select 1 from public.race_results r
      where r.community_id::text = (storage.foldername(name))[1]
        and r.student_id::text = (storage.foldername(name))[2]
        and r.id::text = (storage.foldername(name))[3]
        and private.is_parent_of(r.student_id)
        and private.community_writable(r.community_id)
    )
  );