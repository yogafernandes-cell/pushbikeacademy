-- Items borrowed/rented by the community (e.g. for events/races)
create table if not exists public.community_borrowed_items (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  item_name text not null,
  qty integer not null default 1 check (qty >= 1),
  borrowed_date date not null default current_date,
  returned_date date,
  event_or_source text not null default '',
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.community_borrowed_items enable row level security;

revoke all on public.community_borrowed_items from anon;
grant select, insert, update, delete on public.community_borrowed_items to authenticated;

drop policy if exists "community_borrowed_items_select_staff" on public.community_borrowed_items;
create policy "community_borrowed_items_select_staff"
  on public.community_borrowed_items for select to authenticated
  using (private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach'));

drop policy if exists "community_borrowed_items_write_staff" on public.community_borrowed_items;
create policy "community_borrowed_items_write_staff"
  on public.community_borrowed_items for all to authenticated
  using ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id))
  with check ((private.has_role(community_id, 'admin') or private.has_role(community_id, 'coach')) and private.community_writable(community_id));
