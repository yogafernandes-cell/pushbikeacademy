begin;

select plan(74);

insert into auth.users (id, email, aud, role, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', 'admin-a@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000002', 'coach-a@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000003', 'parent-a@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000004', 'admin-b@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000005', 'coach-b@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000006', 'parent-b@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000007', 'parent-ab@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000008', 'coach-a2@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000009', 'creator@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000010', 'coach-new@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000011', 'admin-a2@test.invalid', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.communities (id, name, slug)
values
  ('20000000-0000-0000-0000-000000000001', 'Komunitas A', 'komunitas-a'),
  ('20000000-0000-0000-0000-000000000002', 'Komunitas B', 'komunitas-b');

insert into public.memberships (community_id, user_id, role)
values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'admin'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'coach'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'parent'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000007', 'parent'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000008', 'coach'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', 'admin'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005', 'coach'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006', 'parent'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000007', 'parent');

insert into public.memberships (community_id, user_id, role, created_at)
values ('20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000011', 'admin', now() + interval '1 day');
update public.memberships
set created_at = now() - interval '1 day'
where community_id = '20000000-0000-0000-0000-000000000001'
  and user_id = '10000000-0000-0000-0000-000000000001'
  and role = 'admin';

insert into public.platform_admins (user_id)
values ('10000000-0000-0000-0000-000000000009');

update public.profiles set phone = '+628111111111' where id = '10000000-0000-0000-0000-000000000003';
update public.profiles set phone = '+628122222222' where id = '10000000-0000-0000-0000-000000000006';

insert into public.children (id, owner_user_id, full_name, birth_date, gender)
values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Anak A1', date '2020-05-01', 'female'),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'Anak A2', date '2021-06-01', 'male'),
  ('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000006', 'Anak B1', date '2020-07-01', 'female');
insert into public.child_health_info (child_id, emergency_contact_name, emergency_contact_phone, medical_notes)
values
  ('50000000-0000-0000-0000-000000000001', 'Kontak A', '+628133333333', 'Catatan kesehatan A'),
  ('50000000-0000-0000-0000-000000000003', 'Kontak B', '+628144444444', 'Catatan kesehatan B');

update public.communities set public_registration_enabled = true,
  approved_at = now(), approved_by = '10000000-0000-0000-0000-000000000009'
where id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');
update public.classes set registration_open = true, registration_fee = 25000,
  capacity = 1, min_age = 3, max_age = 12
where id = '30000000-0000-0000-0000-000000000002';
update public.classes set registration_open = true, registration_fee = 5000
where id = '30000000-0000-0000-0000-000000000003';
insert into public.classes (id, community_id, coach_user_id, name, registration_open, registration_fee, capacity)
values ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000005', 'Kelas Gratis B', true, 0, 1);

insert into public.curricula (community_id, name)
values
  ('20000000-0000-0000-0000-000000000001', 'Kurikulum A'),
  ('20000000-0000-0000-0000-000000000002', 'Kurikulum B');

insert into public.classes (id, community_id, coach_user_id, name)
values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Kelas A1'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000008', 'Kelas A2'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005', 'Kelas B');

insert into public.students (id, community_id, parent_user_id, name)
values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'Peserta A1'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000007', 'Peserta A2'),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000007', 'Peserta B');

insert into public.enrollments (community_id, student_id, class_id)
values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003');

insert into public.invoices (community_id, student_id, title, amount)
values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Iuran A1', 100000),
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 'Iuran A2', 100000),
  ('20000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Iuran B', 100000);

insert into public.coach_notes (community_id, student_id, author_id, body, visible_to_parent)
values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Catatan terlihat', true),
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Catatan internal', false),
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', 'Catatan anak lain', true);

select ok(
  (select count(*) = 40 and pg_catalog.bool_and(c.relrowsecurity)
   from pg_catalog.pg_class c
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')),
  'Semua 40 tabel public mengaktifkan RLS'
);
select ok(not pg_catalog.has_table_privilege('anon', 'public.students', 'SELECT'), 'Pengguna anon tidak mendapat akses tabel');
select ok(not pg_catalog.has_table_privilege('authenticated', 'public.students', 'DELETE'), 'Peserta tidak dapat dihapus permanen');

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
insert into public.cash_transactions (community_id, type, category, amount, description)
values ('20000000-0000-0000-0000-000000000001', 'expense', 'Audit', 1, 'Transaksi sementara');
select is((select count(*) from public.cash_transactions where category = 'Audit'), 1::bigint,
  'Owner komunitas dapat menulis kas langsung');
delete from public.cash_transactions where category = 'Audit';
insert into storage.objects (bucket_id, name)
values ('cash-receipts', '20000000-0000-0000-0000-000000000001/audit-receipt.pdf');
select is((select count(*) from storage.objects where bucket_id = 'cash-receipts'
  and name = '20000000-0000-0000-0000-000000000001/audit-receipt.pdf'), 1::bigint,
  'Owner komunitas dapat mengunggah bukti kas');
delete from storage.objects where bucket_id = 'cash-receipts'
  and name = '20000000-0000-0000-0000-000000000001/audit-receipt.pdf';

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000011', true);
do $$
begin
  begin
    insert into public.cash_transactions (community_id, type, category, amount, description)
    values ('20000000-0000-0000-0000-000000000001', 'expense', 'Audit', 1, 'Tidak boleh');
    raise exception 'A non-owner admin must not write directly to the cashbook.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select pass('Admin non-owner tidak dapat menulis kas langsung');
do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('cash-receipts', '20000000-0000-0000-0000-000000000001/not-owner.pdf');
    raise exception 'A non-owner admin must not upload cashbook receipts.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select pass('Admin non-owner tidak dapat mengunggah bukti kas');

select public.set_invoice_status(
  '20000000-0000-0000-0000-000000000001',
  (select id from public.invoices where title = 'Iuran A1'),
  'paid'::public.invoice_status
);
select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select ok((select status = 'paid' and paid_at is not null
  from public.invoices where title = 'Iuran A1'),
  'Konfirmasi invoice menandai lunas dan mengisi waktu pembayaran');
select is((select count(*) from public.cash_transactions
  where invoice_id = (select id from public.invoices where title = 'Iuran A1')
    and type = 'income' and amount = 100000 and created_by = '10000000-0000-0000-0000-000000000011'),
  1::bigint, 'RPC mencatat kas invoice dengan admin yang mengonfirmasi');
select public.set_invoice_status(
  '20000000-0000-0000-0000-000000000001',
  (select id from public.invoices where title = 'Iuran A1'),
  'unpaid'::public.invoice_status
);
select is((select count(*) from public.cash_transactions
  where invoice_id = (select id from public.invoices where title = 'Iuran A1')),
  0::bigint, 'Koreksi invoice menghapus entri kas dalam RPC yang sama');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select is(
  public.link_community_member('20000000-0000-0000-0000-000000000001', 'coach-new@test.invalid', 'coach')::text,
  '10000000-0000-0000-0000-000000000010',
  'Admin menautkan akun terdaftar sebagai pelatih komunitasnya'
);
select is((select count(*) from public.memberships where community_id = '20000000-0000-0000-0000-000000000001' and user_id = '10000000-0000-0000-0000-000000000010' and role = 'coach'), 1::bigint, 'Akun tertaut mendapat peran pelatih');
do $$
begin
  begin
    perform public.link_community_member('20000000-0000-0000-0000-000000000001', 'coach-new@test.invalid', 'admin');
    raise exception 'Community admins must not grant the admin role through member linking.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select pass('RPC penautan tidak dapat membuat admin komunitas');
do $$
begin
  begin
    update public.communities set status = 'active'
    where id = '20000000-0000-0000-0000-000000000001';
    raise exception 'A community admin must not change subscription fields.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select pass('Admin komunitas tidak dapat mengubah status langganan');
select is((select count(*) from public.students), 2::bigint, 'Admin A hanya membaca peserta komunitas A');
select is((select count(*) from public.curricula), 1::bigint, 'Kurikulum hanya terlihat di komunitas admin');
select is((select count(*) from public.subscription_plans), 3::bigint, 'Paket aktif dapat dibaca admin komunitas');
insert into public.subscription_plan_requests (community_id, requested_plan, requested_by)
values ('20000000-0000-0000-0000-000000000001', 'komunitas', (select auth.uid()));
select is((select count(*) from public.subscription_plan_requests), 1::bigint, 'Admin komunitas dapat mengajukan paketnya');
insert into storage.objects (bucket_id, name)
values ('community-logos', '20000000-0000-0000-0000-000000000001/audit.webp');
select is((select count(*) from storage.objects where bucket_id = 'community-logos' and name like '20000000-0000-0000-0000-000000000001/%'), 1::bigint, 'Policy Storage mengizinkan admin mengunggah logo komunitas sendiri');
do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('community-logos', '20000000-0000-0000-0000-000000000002/not-ours.webp');
    raise exception 'Community admin must not upload logos to another community.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pass('Policy Storage menolak unggahan logo lintas komunitas');
select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select is((select count(*) from public.children), 2::bigint, 'Orang tua membaca profil semua anak miliknya');
select is((select count(*) from public.child_health_info), 1::bigint, 'Orang tua hanya membaca info kesehatan anaknya');
select is((select count(*) from public.registrations), 0::bigint, 'Orang tua hanya membaca registrasi miliknya');
do $$
begin
  perform public.submit_registration(
    '30000000-0000-0000-0000-000000000002',
    '50000000-0000-0000-0000-000000000001',
    '[{"consent_type":"activity","accepted":true,"terms_version":"v1","terms_text":"Izin ikut kegiatan."},{"consent_type":"injury_risk","accepted":true,"terms_version":"v1","terms_text":"Memahami risiko cedera."},{"consent_type":"media","accepted":true,"terms_version":"v1","terms_text":"Izin dokumentasi."}]'::jsonb,
    'regular'
  );
  perform public.submit_registration(
    '30000000-0000-0000-0000-000000000002',
    '50000000-0000-0000-0000-000000000002',
    '[{"consent_type":"activity","accepted":true,"terms_version":"v1","terms_text":"Izin ikut kegiatan."},{"consent_type":"injury_risk","accepted":true,"terms_version":"v1","terms_text":"Memahami risiko cedera."},{"consent_type":"media","accepted":true,"terms_version":"v1","terms_text":"Izin dokumentasi."}]'::jsonb,
    'regular'
  );
end;
$$;
select is((select status::text from public.registrations where child_id = '50000000-0000-0000-0000-000000000001'), 'pending_payment', 'Kuota memberi slot pembayaran pertama');
select is((select status::text from public.registrations where child_id = '50000000-0000-0000-0000-000000000002'), 'waitlisted', 'Kelas penuh menempatkan anak berikutnya di waitlist');
select is((select count(*) from public.consents), 6::bigint, 'Setiap pendaftaran menyimpan tiga snapshot consent');
select is((select count(*) from public.registrations), 2::bigint, 'Orang tua hanya melihat dua registrasi miliknya, bukan anak orang tua lain');
select is((select count(*) from public.children where owner_user_id = (select auth.uid())), 2::bigint, 'Profil anak milik orang tua tersimpan global');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select is((select count(*) from public.students), 1::bigint, 'Coach hanya membaca peserta di kelasnya');
select is((select count(*) from public.invoices), 0::bigint, 'Coach tidak membaca tagihan');
do $$
begin
  begin
    update public.students set birth_date = date '2020-01-01'
    where id = '40000000-0000-0000-0000-000000000001';
    raise exception 'A coach must not change sensitive student fields.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select pass('Coach tidak dapat mengubah data sensitif peserta');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000008', true);
select is((select count(*) from public.children where id = '50000000-0000-0000-0000-000000000001'), 0::bigint, 'Pelatih tidak melihat anak sebelum ada kelas aktifnya');
select is((select count(*) from public.child_health_info where child_id = '50000000-0000-0000-0000-000000000001'), 0::bigint, 'Pelatih lain tidak membaca info kesehatan');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select is((select count(*) from public.students), 1::bigint, 'Orang tua hanya membaca anaknya');
update public.students set name = 'Nama diubah orang tua'
where id = '40000000-0000-0000-0000-000000000001';
select is((select name from public.students where id = '40000000-0000-0000-0000-000000000001'), 'Peserta A1', 'Orang tua tidak dapat mengubah data anak');
select is((select count(*) from public.invoices), 1::bigint, 'Orang tua hanya membaca tagihan anaknya');
select is((select count(*) from public.coach_notes), 1::bigint, 'Orang tua hanya membaca catatan yang terlihat');
insert into storage.objects (bucket_id, name)
select 'payment-proofs', community_id::text || '/' || id::text || '/receipt.pdf'
from public.registrations where child_id = '50000000-0000-0000-0000-000000000001';
do $$
begin
  perform public.attach_payment_proof(
    (select id from public.registrations where child_id = '50000000-0000-0000-0000-000000000001'),
    (select community_id::text || '/' || id::text || '/receipt.pdf' from public.registrations where child_id = '50000000-0000-0000-0000-000000000001')
  );
end;
$$;
select is((select status::text from public.registrations where child_id = '50000000-0000-0000-0000-000000000001'), 'pending_verification', 'Bukti bayar mengubah status ke menunggu verifikasi');
select is((select count(*) from storage.objects where bucket_id = 'payment-proofs'), 1::bigint, 'Orang tua dapat membaca bukti bayar miliknya');
do $$
begin
  begin
    update public.consents set terms_text = 'diubah' where child_id = '50000000-0000-0000-0000-000000000001';
    raise exception 'Consent rows must be append-only.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pass('Consent tidak dapat diubah');
do $$
begin
  begin
    delete from public.consents where child_id = '50000000-0000-0000-0000-000000000001';
    raise exception 'Consent rows must not be deleted.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pass('Consent tidak dapat dihapus');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000007', true);
select is((select count(*) from public.students), 2::bigint, 'Akun orang tua lintas komunitas hanya melihat anaknya di masing-masing komunitas');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000006', true);
do $$
begin
  perform public.submit_registration(
    '30000000-0000-0000-0000-000000000003',
    '50000000-0000-0000-0000-000000000003',
    '[{"consent_type":"activity","accepted":true,"terms_version":"v1","terms_text":"Izin ikut kegiatan."},{"consent_type":"injury_risk","accepted":true,"terms_version":"v1","terms_text":"Memahami risiko cedera."},{"consent_type":"media","accepted":true,"terms_version":"v1","terms_text":"Izin dokumentasi."}]'::jsonb,
    'regular'
  );
end;
$$;
select is((select count(*) from public.registrations), 1::bigint, 'Orang tua B hanya melihat registrasi miliknya');
select is((select count(*) from public.child_health_info), 1::bigint, 'Orang tua B tidak melihat info kesehatan orang tua A');
do $$
begin
  perform public.submit_registration(
    '30000000-0000-0000-0000-000000000004',
    '50000000-0000-0000-0000-000000000003',
    '[{"consent_type":"activity","accepted":true,"terms_version":"v1","terms_text":"Izin ikut kegiatan."},{"consent_type":"injury_risk","accepted":true,"terms_version":"v1","terms_text":"Memahami risiko cedera."},{"consent_type":"media","accepted":true,"terms_version":"v1","terms_text":"Izin dokumentasi."}]'::jsonb,
    'regular'
  );
end;
$$;
select is((select status::text from public.registrations r join public.classes c on c.id = r.class_id where c.name = 'Kelas Gratis B'), 'active', 'Kelas gratis langsung mengaktifkan anak jika kuota tersedia');
select is((select count(*) from public.enrollments e join public.students s on s.id = e.student_id where s.child_id = '50000000-0000-0000-0000-000000000003' and e.class_id = '30000000-0000-0000-0000-000000000004'), 1::bigint, 'Pendaftaran gratis langsung membuat enrollment');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select is((select count(*) from public.registrations), 2::bigint, 'Orang tua A tidak dapat melihat registrasi orang tua B');
select is((select count(*) from public.children), 2::bigint, 'Orang tua A tidak dapat melihat profil anak orang tua B');
select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select is((select count(*) from public.registrations), 2::bigint, 'Admin A tidak melihat registrasi komunitas B');
do $$
begin
  begin
    perform public.approve_registration((select id from public.registrations where child_id = '50000000-0000-0000-0000-000000000003'));
    raise exception 'An admin must not approve registration for another community.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select pass('Admin komunitas A tidak dapat menyetujui registrasi komunitas B');
do $$
begin
  perform public.approve_registration((select id from public.registrations where child_id = '50000000-0000-0000-0000-000000000001'));
end;
$$;
select is((select status::text from public.registrations where child_id = '50000000-0000-0000-0000-000000000001'), 'active', 'Admin menyetujui bukti bayar dan mengaktifkan pendaftaran');
select is((select count(*) from public.enrollments e join public.students s on s.id = e.student_id where s.child_id = '50000000-0000-0000-0000-000000000001' and e.community_id = '20000000-0000-0000-0000-000000000001'), 1::bigint, 'Persetujuan membuat Rider dan enrollment dalam komunitas yang sama');
select is((select count(*) from public.child_health_info where child_id = '50000000-0000-0000-0000-000000000003'), 0::bigint, 'Admin komunitas A tidak membaca info kesehatan anak komunitas B');
select is((select count(*) from storage.objects where bucket_id = 'payment-proofs'), 1::bigint, 'Admin komunitas dapat membaca bukti bayar registrasi komunitasnya');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000008', true);
select is((select count(*) from public.child_health_info where child_id = '50000000-0000-0000-0000-000000000001'), 1::bigint, 'Pelatih kelas terdaftar dapat membaca info kesehatan anaknya');
select is((select count(*) from public.registrations where status = 'active'), 1::bigint, 'Pelatih hanya membaca pendaftaran aktif di kelasnya');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
do $$
begin
  begin
    insert into public.enrollments (community_id, student_id, class_id)
    values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002');
    raise exception 'Class capacity must reject manual over-enrollment.';
  exception when check_violation then null;
  end;
end;
$$;
select pass('Enrollment manual ditolak jika kelas sudah penuh');
do $$
begin
  begin
    update public.classes set capacity = 0 where id = '30000000-0000-0000-0000-000000000002';
    raise exception 'Capacity must not be reduced below occupied seats.';
  exception when check_violation then null;
  end;
end;
$$;
select pass('Kapasitas kelas tidak dapat diturunkan di bawah slot terpakai');
do $$
begin
  perform public.cancel_registration((select id from public.registrations where child_id = '50000000-0000-0000-0000-000000000001'));
end;
$$;
select is(public.promote_from_waitlist((select id from public.registrations where child_id = '50000000-0000-0000-0000-000000000002'))::text, 'pending_payment', 'Admin mempromosikan urutan pertama waitlist setelah slot tersedia');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
do $$
begin
  begin
    perform public.submit_registration(
      '30000000-0000-0000-0000-000000000002',
      '50000000-0000-0000-0000-000000000002',
      '[{"consent_type":"activity","accepted":true,"terms_version":"v1","terms_text":"Izin ikut kegiatan."},{"consent_type":"injury_risk","accepted":true,"terms_version":"v1","terms_text":"Memahami risiko cedera."},{"consent_type":"media","accepted":true,"terms_version":"v1","terms_text":"Izin dokumentasi."}]'::jsonb,
    'regular'
    );
    raise exception 'A child may only have one open registration per class.';
  exception when unique_violation then null;
  end;
end;
$$;
select pass('Anak tidak dapat mendaftar dua kali ke kelas yang sama');

set local role anon;
select is((select count(*) from public.get_public_community('komunitas-a')), 1::bigint, 'Anon dapat membaca profil komunitas yang disetujui');
select ok((select classes::text not like '%coach_user_id%' and classes::text not like '%parent_user_id%' from public.get_public_community('komunitas-a')), 'RPC publik hanya mengembalikan field kelas yang aman');
reset role;

reset role;
select pg_catalog.set_config('request.jwt.claim.sub', '', true);
update public.communities set status = 'expired' where id = '20000000-0000-0000-0000-000000000001';
update public.communities set status = 'suspended' where id = '20000000-0000-0000-0000-000000000002';

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
update public.invoices set status = 'paid' where title = 'Iuran A1';
select is((select status::text from public.invoices where title = 'Iuran A1'), 'unpaid', 'Komunitas expired menolak perubahan');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
select is((select count(*) from public.subscription_plan_requests), 0::bigint, 'Admin komunitas B tidak membaca permintaan paket komunitas A');
select is((select count(*) from public.registrations), 0::bigint, 'Admin komunitas B tidak membaca registrasi komunitas A');
do $$
begin
  begin
    perform public.link_community_member('20000000-0000-0000-0000-000000000001', 'coach-new@test.invalid', 'coach');
    raise exception 'A community admin must not link members to a different community.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
select pass('Admin komunitas B tidak dapat menautkan anggota ke komunitas A');
select is((select count(*) from public.communities), 0::bigint, 'Komunitas suspended tidak terlihat bagi anggota');

select pg_catalog.set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', true);
select ok(public.create_community('Komunitas Uji', 'komunitas-uji') is not null, 'RPC membuat komunitas');
select is((select count(*) from public.memberships m join public.communities c on c.id = m.community_id where c.slug = 'komunitas-uji' and m.user_id = (select auth.uid()) and m.role = 'admin'), 1::bigint, 'Pembuat otomatis menjadi admin');
select is((select trial_ends_at - trial_started_at from public.communities where slug = 'komunitas-uji'), interval '30 days', 'Trial dimulai 30 hari');

reset role;
do $$
begin
  begin
    insert into public.students (community_id, parent_user_id, child_id, name)
    values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003',
      '50000000-0000-0000-0000-000000000003', 'Tautan anak lintas wali');
    raise exception 'Student child link must match the parent owner.';
  exception when check_violation then null;
  end;
end;
$$;
select pass('Tautan Rider ke profil anak menolak pemilik yang berbeda');
do $$
begin
  begin
    insert into public.registrations (community_id, class_id, child_id, registered_by, status)
    values ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
      '50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000006', 'waitlisted');
    raise exception 'Registration class and community must match.';
  exception when check_violation then null;
  end;
end;
$$;
select pass('Trigger menolak pendaftaran dengan kelas dari komunitas lain');
do $$
begin
  begin
    insert into public.students (community_id, parent_user_id, name)
    values (
      '20000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000006',
      'Peserta tanpa tautan sah'
    );
    raise exception 'A parent from another community must not be linked to this student.';
  exception when check_violation then
    null;
  end;
end;
$$;
select pass('Akun orang tua harus menjadi anggota komunitas yang sama');
do $$
begin
  begin
    insert into public.enrollments (community_id, student_id, class_id)
    values (
      '20000000-0000-0000-0000-000000000001',
      '40000000-0000-0000-0000-000000000001',
      '30000000-0000-0000-0000-000000000003'
    );
    raise exception 'Tenant integrity trigger did not reject a cross-community enrollment.';
  exception when check_violation then
    null;
  end;
end;
$$;
select pass('Relasi lintas komunitas ditolak');

select * from finish();
rollback;
