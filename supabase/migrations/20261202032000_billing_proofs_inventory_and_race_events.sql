-- 1. Invoice payment proof column + private bucket (512 KB ceiling: <=300 KB WebP / <=500 KB PDF)
alter table public.invoices
  add column if not exists proof_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoice-proofs', 'invoice-proofs', false, 524288, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "invoice_proofs_select" on storage.objects;
create policy "invoice_proofs_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'invoice-proofs'
    and (
      private.has_role(((storage.foldername(name))[1])::uuid, 'admin')
      or exists (
        select 1 from public.invoices i
        join public.students s on s.id = i.student_id
        where i.community_id::text = (storage.foldername(name))[1]
          and i.id::text = (storage.foldername(name))[2]
          and s.parent_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "invoice_proofs_insert_parent" on storage.objects;
create policy "invoice_proofs_insert_parent"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'invoice-proofs'
    and exists (
      select 1 from public.invoices i
      join public.students s on s.id = i.student_id
      where i.community_id::text = (storage.foldername(name))[1]
        and i.id::text = (storage.foldername(name))[2]
        and s.parent_user_id = (select auth.uid())
    )
  );

drop policy if exists "invoice_proofs_delete" on storage.objects;
create policy "invoice_proofs_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'invoice-proofs'
    and (
      private.has_role(((storage.foldername(name))[1])::uuid, 'admin')
      or exists (
        select 1 from public.invoices i
        join public.students s on s.id = i.student_id
        where i.community_id::text = (storage.foldername(name))[1]
          and i.id::text = (storage.foldername(name))[2]
          and s.parent_user_id = (select auth.uid())
      )
    )
  );

-- Allow parents to attach proof_path to their own unpaid invoice
drop policy if exists "invoices_update_parent_proof" on public.invoices;
create policy "invoices_update_parent_proof"
  on public.invoices for update to authenticated
  using (
    status = 'unpaid'
    and exists (
      select 1 from public.students s
      where s.id = invoices.student_id
        and s.parent_user_id = (select auth.uid())
    )
  )
  with check (
    status = 'unpaid'
    and exists (
      select 1 from public.students s
      where s.id = invoices.student_id
        and s.parent_user_id = (select auth.uid())
    )
  );

-- 2. Community Inventory & Equipment Loans
create table if not exists public.community_inventory (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  name text not null,
  category text not null default 'Sepeda',
  total_qty integer not null default 1 check (total_qty >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.community_inventory enable row level security;

drop policy if exists "community_inventory_select_staff" on public.community_inventory;
create policy "community_inventory_select_staff"
  on public.community_inventory for select to authenticated
  using (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'));

drop policy if exists "community_inventory_write_staff" on public.community_inventory;
create policy "community_inventory_write_staff"
  on public.community_inventory for all to authenticated
  using ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id))
  with check ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id));

create table if not exists public.inventory_loans (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  item_id uuid not null references public.community_inventory(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  borrower_name text not null default '',
  qty integer not null default 1 check (qty >= 1),
  borrowed_at date not null default current_date,
  returned_at date,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.inventory_loans enable row level security;

drop policy if exists "inventory_loans_select_staff" on public.inventory_loans;
create policy "inventory_loans_select_staff"
  on public.inventory_loans for select to authenticated
  using (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'));

drop policy if exists "inventory_loans_write_staff" on public.inventory_loans;
create policy "inventory_loans_write_staff"
  on public.inventory_loans for all to authenticated
  using ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id))
  with check ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id));

-- 3. Upcoming Race Events
create table if not exists public.race_events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  title text not null,
  event_date date not null,
  location text not null default '',
  category_info text not null default '',
  registration_url text not null default '',
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.race_events enable row level security;

drop policy if exists "race_events_select_member" on public.race_events;
create policy "race_events_select_member"
  on public.race_events for select to authenticated
  using (private.is_member(community_id));

drop policy if exists "race_events_write_staff" on public.race_events;
create policy "race_events_write_staff"
  on public.race_events for all to authenticated
  using ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id))
  with check ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id));
