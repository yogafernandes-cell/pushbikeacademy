-- Qualify the outer Storage object's name so it is not shadowed by communities.name.
drop policy if exists community_logos_upload_admin on storage.objects;
create policy community_logos_upload_admin
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'community-logos'
    and exists (
      select 1
      from public.communities c
      where c.id::text = (storage.foldername(storage.objects.name))[1]
        and private.has_role(c.id, 'admin')
        and private.community_writable(c.id)
    )
  );

drop policy if exists community_logos_delete_admin on storage.objects;
create policy community_logos_delete_admin
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'community-logos'
    and exists (
      select 1
      from public.communities c
      where c.id::text = (storage.foldername(storage.objects.name))[1]
        and private.has_role(c.id, 'admin')
        and private.community_writable(c.id)
    )
  );
