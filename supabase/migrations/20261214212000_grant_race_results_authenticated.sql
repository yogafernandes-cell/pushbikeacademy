-- Ensure authenticated users (guardians and community staff governed by RLS)
-- have table-level privileges on public.race_results.
grant select, insert, update, delete on public.race_results to authenticated;
