# Audit Codebase Pushbike Academy

**Tanggal audit:** 6 Desember 2026
**Cakupan:** modul komunitas, alur Admin/Coach/wali/Rider, route Next.js, skema dan migrasi Supabase, policy RLS, integrasi, dan tes.
**Metode:** tinjauan statis source code dan migrasi. Koneksi Supabase lokal tidak tersedia; database produksi tidak diperiksa langsung. Status migration yang benar-benar telah diterapkan di project Supabase belum dapat dipastikan.

## 1. Ringkasan eksekutif

- Fondasi multi-komunitas cukup kuat: data tenant memakai community ID atau relasi tenant, dan 40 tabel publik yang didefinisikan migrasi mengaktifkan RLS.
- Admin, Coach, dan wali sudah punya alur dan navigasi berbeda; QR wali, undangan email, RSVP, iuran manual, inventaris, dan kurikulum tersambung ke Supabase.
- Risiko tertinggi: policy tulis Kas Komunitas menyebut semua admin, sementara halaman dan policy baca membatasi owner; admin non-owner dapat mencoba menulis lewat API.
- Bug alur: tombol Setujui tampil untuk pendaftaran pending_payment, tetapi RPC database hanya menerima pending_verification.
- Tes RLS yang ada tertinggal dari skema sekarang: tes mengharapkan 24 tabel dan memakai signature RPC lama; belum bisa dijalankan karena Supabase lokal tidak aktif.
- Tagihan dan dashboard umumnya memakai data nyata, tetapi tidak ada penagihan bulanan otomatis/payment gateway; pencatatan invoice ke kas bukan operasi atomik.
- Integrasi API RacePushbike tidak ditemukan; ID Rider hanya kolom siap pakai dan hasil lomba masih diinput manual.
- Lint dan typecheck lulus. Audit ini statis, belum membuktikan alur end-to-end terhadap Supabase aktif.

## 2. Peta proyek

### Struktur dan route

| Area | Route/folder | Halaman/komponen utama |
|---|---|---|
| Akun dan ruang kerja | /, /login, /register, /dashboard, /complete-profile, /children | src/app, auth-form.tsx, children-manager.tsx |
| Pendaftaran kelas | /communities/[communityId]/register | class-registration-form.tsx |
| Beranda komunitas | /communities/[communityId] | Statistik, tindakan, aksi cepat, navigasi per peran |
| Operasional | /communities/[communityId]/students, /members, /registrations, /classes | student-manager, community-member-link-form, registration-admin-manager, class-manager |
| Latihan dan evaluasi | /training, /attendance, /attendance/[classId], /assessments, /coaching, /curriculum, /progress, /races | Komponen sesi, QR, penilaian, catatan, progres, hasil lomba |
| Administrasi | /inventory, /billing, /cashbook, /announcements, /coaches, /settings, /subscription | Manajer aset, tagihan, kas, pengumuman, rekap dan langganan |
| Absensi wali | /communities/[communityId]/check-in | guardian-attendance-checkin.tsx |
| Platform | /platform/communities, /plans, /billing, /announcements, /audit-logs, /exercises, /templates | Area Super Admin |
| Server/integrasi | src/app/actions, src/lib/supabase, src/proxy.ts | Server actions dan Supabase SSR/client/admin |

Tidak ditemukan API route route.ts di src/app. Banyak operasi browser memakai Supabase client langsung; Auth Admin API memakai server action.

### Model data

Migrasi mendefinisikan 40 tabel schema public. Semua 40 ditemukan mengaktifkan RLS pada sumber migrasi.

| Kelompok | Tabel dan atribut inti |
|---|---|
| Akun dan komunitas | profiles (nama, telepon, gender); platform_admins; communities (nama, slug, status, plan, trial/langganan, arsip); memberships (user, komunitas, role, asal coach); community_trial_claims |
| Paket | subscription_plans (batas max_riders/coach, harga); subscription_plan_requests (durasi, snapshot harga, keputusan); platform_subscription_payments |
| Rider/wali | students (data Rider, level, status, guardian utama lama); student_guardians (relasi banyak wali dan timestamp undangan); children; child_health_info; registrations; consents |
| Kelas/latihan | classes; enrollments; sessions; attendances; attendance_checkin_codes; community_trainings; community_training_participants |
| Kurikulum/penilaian | curricula; levels; skills; indicators; assessment_results; coach_notes; exercises; exercise_recommendations |
| Keuangan | invoices; cash_transactions |
| Aset/event | community_inventory; inventory_loans; community_borrowed_items; race_events; race_results |
| Komunikasi/audit | announcements; platform_announcements; platform_audit_logs |

Tabel community_trial_claims dan attendance_checkin_codes sengaja tidak dapat dibaca/ditulis langsung oleh role client: RLS aktif, hak tabel dicabut, akses melalui RPC. Template levels, skills, indicators, dan exercises bisa memiliki community_id NULL sebagai data platform bersama; ini pengecualian yang disengaja.

Migrasi terbaru menurut nama/tanggal adalah supabase/migrations/20261206150000_limit_coach_access_to_assigned_classes.sql. Ada 36 file migration. Ini keadaan repository; apakah semuanya sudah diterapkan ke Supabase hosted tidak diketahui.

### Environment dan integrasi

- Auth, database, storage menggunakan Supabase melalui @supabase/ssr dan Supabase JS. Login pengguna memakai Google OAuth; email tetap digunakan untuk undangan/aktivasi.
- Nama env yang dirujuk: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY atau NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL. .env.local diabaikan Git; nilainya tidak dibaca.
- SUPABASE_SERVICE_ROLE_KEY digunakan oleh src/lib/supabase/admin.ts yang bertanda server-only. Pemakaian ditemukan di server page/action untuk undangan dan lookup Auth, bukan komponen client.
- Undangan memakai Supabase Auth inviteUserByEmail atau email OTP untuk konfirmasi. Setelah aktivasi, pengguna diarahkan masuk dengan Google memakai alamat yang sama. Pengiriman email bergantung konfigurasi SMTP/email provider Supabase.
- Tidak ditemukan SDK/endpoint Resend, Stripe/payment gateway, WhatsApp API, atau RacePushbike. WhatsApp membuka tautan wa.me; bukti pembayaran memakai Supabase Storage.

## 3. Status setiap menu komunitas

Status menilai UI dan persistensi dasar dalam kode, bukan verifikasi database produksi. Bukti utama adalah route di src/app/communities/[communityId] dan komponen terkait.

| Menu | Status | Tabel/penyimpanan | Peran | Catatan |
|---|---|---|---|---|
| Pendaftaran | [Sebagian] | children, registrations, consents, classes, profiles, invoices, bukti Storage | Wali mendaftar; Admin menindaklanjuti | Form tersambung ke RPC submit_registration, menyimpan consent dan mengikat anak/kelas. Gratis reguler dapat aktif otomatis; trial menunggu verifikasi; pendaftaran berbayar menunggu pembayaran; kelas penuh masuk waitlist. Bug: tombol Setujui di src/components/registration-admin-manager.tsx tampil untuk pending_payment dan pending_verification, sedangkan approve_registration pada migration 20261129150000 hanya menerima pending_verification. BUSINESS-RULES.md menyebut pendaftaran tetap perlu persetujuan admin secara umum; perlu diselaraskan. |
| Rider | [Sebagian] | students, profiles, memberships, student_guardians, classes, enrollments, student-photos | Admin; Coach kelas terkait; wali anak tertaut | Profil/data nyata tersedia. src/app/communities/[communityId]/students/page.tsx membaca subscription_plans.max_students, sementara skema dan trigger memakai max_riders; angka kuota UI berpotensi salah/kosong. |
| Coach & Wali | [Sebagian] | memberships, profiles, student_guardians, auth.users via server | Admin; akun undangan menjadi Coach/wali | Penautan peran dan relasi per Rider nyata; undangan email, kirim ulang dan WhatsApp ada. Status “diterima” disimpulkan dari auth.users.email_confirmed_at, bukan event penerimaan invite per komunitas/Rider. |
| Kelas | [Selesai] | classes, enrollments, students, profiles | Admin mengelola; Coach kelas terkait; wali melihat kelas anak | Jadwal/lokasi kelas adalah atribut teks. Tidak ditemukan pembuatan sesi otomatis dari jadwal teks. |
| Latihan komunitas / Jadwal Latihan | [Selesai] | community_trainings, community_training_participants, students | Admin/Coach; wali RSVP anak | Waktu/lokasi, pembatalan, RSVP, kehadiran, dan share WhatsApp tersedia. Ini event komunitas terpisah dari sesi kelas sessions. |
| Absensi | [Selesai] | sessions, attendances, attendance_checkin_codes, enrollments, students | Coach/admin; wali check-in Rider tertaut | Absensi manual dan QR ada. Constraint unik (session_id, student_id); default DB present. Form manual tidak otomatis menandai seluruh roster hadir. Tidak ditemukan offline queue/sync. |
| Penilaian | [Selesai] | assessment_results, students, indicators, skills, levels | Admin/Coach; wali baca progres anak | Hasil tersimpan per indikator dan terkait kurikulum; level sekarang ditetapkan manual. |
| Catatan dan latihan / Catatan Coach | [Selesai] | coach_notes, exercises, exercise_recommendations, students | Admin/Coach; wali hanya catatan visible | Catatan dan rekomendasi tersimpan; akses wali dikendalikan visible_to_parent. |
| Kurikulum | [Selesai] | curricula, levels, skills, indicators, exercises | Admin mengelola; Coach membaca | Struktur dan template ada di database; komunitas dapat mengubah data sendiri. |
| Progres Rider | [Selesai] | students, assessment_results, indicators, levels, coach_notes, recommendations, attendances, race_results | Admin/Coach; wali anak tertaut | Laporan memakai data tersimpan; current_level_id tidak dinaikkan otomatis. |
| Riwayat Lomba | [Sebagian] | race_events, race_results, students | Admin/Coach; wali lihat progres | Event dan hasil dapat dicatat; API RacePushbike tidak ditemukan, hasil lomba bisa manual. |
| Inventaris | [Selesai] | community_inventory, inventory_loans | Admin/Coach sesuai halaman | Data inventaris dan peminjaman internal nyata. |
| Dipinjam komunitas / Peminjaman | [Selesai] | community_borrowed_items | Admin | Tab peminjaman barang dari/untuk komunitas tersambung ke database. |
| Pengumuman | [Selesai] | announcements, platform_announcements | Admin menulis; anggota membaca sesuai scope | Data nyata, policy kelas/wali tersedia. Notifikasi otomatis tidak ditemukan. |
| Iuran | [Sebagian] | invoices, students, profiles, invoice-proofs | Admin membuat/konfirmasi; wali lihat/bayar manual | Bisa membuat tagihan tunggal/massal, unggah bukti transfer, konfirmasi admin. Tidak ada penagihan berkala atau gateway. Saat invoice ditandai paid, client lalu meng-upsert cash transaction; error upsert tidak diperiksa dan dua langkah tidak atomik. |
| Kas Komunitas | [Sebagian] | cash_transactions, cash-receipts | UI dan policy baca owner-only | Halaman memeriksa owner, tetapi migration 20261203120000 membuat policy INSERT/UPDATE/DELETE bagi admin umum. Hak database dan akses UI tidak selaras; dibahas di keamanan. |
| Rekap Coach | [Sebagian] | memberships, profiles, classes, sessions, attendances, assessment_results | Admin; Coach rekap dirinya | Berbasis data operasional; audit statis tidak memastikan semua metrik cocok dengan definisi kerja yang disepakati. |
| Pengaturan komunitas | [Selesai] | communities, community-logos | Owner komunitas; Super Admin | Nama/pengaturan/logo tersimpan. Owner utama dipilih dari admin dengan membership terawal. |
| Paket / Langganan | [Sebagian] | communities, subscription_plans, subscription_plan_requests, platform_subscription_payments | Admin mengajukan; Super Admin memutuskan | Harga, durasi, snapshot, keputusan manual dan expiry dimodelkan; pembayaran paket masih manual, tanpa gateway. |

## 4. Alur per peran: yang bisa dan belum

### Admin komunitas

**Bisa:** memilih workspace, mengelola Rider, Coach/wali, kelas, pendaftaran, sesi, absensi, penilaian, catatan, kurikulum, aset, pengumuman dan invoice; mengajukan paket. Owner komunitas memiliki kas, pengaturan dan langganan.

**Terbatas:** admin non-owner tidak mendapat menu kas/settings/langganan; beberapa operasi keuangan di database tidak mengikuti batas owner pada UI. Penagihan dan verifikasi manual; alur pendaftaran gratis/berbayar perlu konsisten.

### Coach

**Bisa:** role, beranda “Sesi hari ini”, navigasi terpisah, kelas yang ditugaskan, daftar absensi/QR, penilaian, catatan/rekomendasi, kurikulum/progres, inventaris dan pengumuman. Migration terbaru membatasi kelas/sesi/Rider sesuai penugasan atau substitusi.

**Belum:** tidak mengelola anggota, tagihan, kas, atau pengaturan komunitas. Policy profil terbaru memberi Coach akses ke profil sendiri, tidak ke direktori profil seluruh anggota. Offline belum tersedia.

### Wali

**Bisa:** login sendiri; mengelola profil anak; mendaftar anak ke kelas terbuka; membaca jadwal, progres, tagihan dan pengumuman; RSVP latihan; unggah bukti transfer; ajukan izin/sakit; scan QR sesi dari kamera browser untuk memilih dan check-in anak yang tertaut.

**Terbatas:** hanya Rider tertaut dan terdaftar di kelas yang dapat check-in/diakses. Email aktivasi dikirim Supabase Auth. WhatsApp membagikan tautan/pesan, bukan pengiriman API. Status diterima bukan event penerimaan undangan unik.

### Rider

Belum ada peran/login Rider mandiri. Rider adalah record di students; akun pengguna terkait adalah wali, admin, atau Coach dengan akses sesuai scope.

## 5. Fitur spesifik

| Pertanyaan | Jawaban | Bukti/keadaan |
|---|---|---|
| Status undangan terkirim/diterima/kedaluwarsa | Sebagian | student_guardians menyimpan invite_sent_at, invite_expires_at, invited_by. UI/resend ada; “diterima” memakai email confirmation akun, bukan acceptance undangan spesifik. |
| Undangan terikat ke Rider | Ya | Relasi pasangan student_id dan parent_user_id; form memilih Rider. |
| Satu wali banyak anak | Ya | Skema many-to-many dan query wali mendukung banyak Rider. |
| Satu Rider dua wali | Ya | student_guardians, set_student_guardians dan add_student_guardian. |
| Kirim ulang dan WhatsApp | Ya, terbatas | Server action Supabase Auth dapat kirim ulang; WA lewat wa.me, bukan API. |
| Tagihan bulanan otomatis | Tidak | invoice-manager.tsx membuat tagihan manual tunggal/massal; tidak ada scheduler ditemukan. |
| Metode bayar | Sebagian | Transfer manual dan unggah bukti; gateway tidak ditemukan. |
| Verifikasi pembayaran oleh admin | Ya | Admin dapat menandai lunas; pendaftaran punya bukti dan transisi status. |
| Pembayaran otomatis masuk Kas | Sebagian | Client update invoice lalu upsert cash_transactions. Bukan transaksi atomik; error upsert tidak diperiksa. |
| Sesi terbentuk otomatis dari jadwal | Tidak | classes.schedule berupa teks; community_trainings adalah event manual bertanggal. |
| Lokasi, pembatalan, RSVP, WhatsApp | Ya | community_trainings memiliki detail waktu/lokasi/cancelled_at; participant menyimpan RSVP; WA share ada. |
| Absensi unik per sesi/Rider | Ya | sessions unik per class_id/session_date; attendances unik per session_id/student_id. |
| Default hadir | Sebagian | DB default present, tetapi UI manual tidak otomatis mengisi seluruh daftar menjadi hadir; QR menandai Rider terpilih. |
| Offline absensi | Tidak ditemukan | Tidak ditemukan antrean lokal atau sync offline. |
| Penilaian–Kurikulum–Progres terhubung | Sebagian besar ya | assessment_results terkait indikator/level dan membentuk progres; current_level_id tetap manual. |
| Kartu statistik nyata dan bisa diketuk | Ya | Dashboard menghitung DB dan link ke daftar rider/pendaftaran/iuran/absensi. |
| Hitungan Hadir 7 hari | Sebagian | Filter memakai attendances.created_at, bukan session_date; sesi lama yang baru dicatat bisa masuk hitungan minggu ini. |
| RacePushbike ID/API | Tidak | Kolom students.racepushbike_rider_id ada; integrasi/sinkronisasi tidak ditemukan, input hasil manual tersedia. |

## 6. Keamanan multi-tenant

### Sedang — tulis Kas tidak konsisten dengan owner-only

Halaman /communities/[communityId]/cashbook memeriksa isCommunityOwner dan memberi 404 untuk admin non-owner. Migration 20261202013500 awalnya membatasi transaksi ke owner. Migration berikutnya 20261203120000 mengganti policy INSERT, UPDATE, DELETE cash_transactions menjadi membership admin + community writable. Policy SELECT tetap owner-only.

**Dampak yang dapat dipastikan dari policy:** admin aktif non-owner memenuhi policy INSERT untuk transaksi di komunitasnya walau halaman kas tidak terbuka. Policy UPDATE/DELETE juga tertulis untuk admin umum; apakah operasi update/delete dapat memengaruhi baris dengan policy baca owner-only perlu diuji di database aktif. Ini inkonsistensi hak dan integritas dalam tenant yang sama, bukan bukti akses antar-komunitas.

**Reproduksi aman di staging:** login sebagai admin komunitas non-owner; pastikan halaman kas 404; gunakan JWT akun itu untuk mencoba INSERT cash_transactions dengan community_id komunitasnya. Berdasarkan policy source, INSERT seharusnya lolos selama komunitas writable. Jangan lakukan eksperimen di production.

Bukti: src/app/communities/[communityId]/cashbook/page.tsx; supabase/migrations/20261202013500_community_owner_restricted_access.sql; supabase/migrations/20261203120000_enforce_read_only_cashbook_and_registration_type.sql.

### Rendah/sedang — suite uji RLS ketinggalan

supabase/tests/rls_test.sql memakai plan(67), mengecek 24 tabel publik dan memanggil submit_registration dengan signature lama. Migrasi repo mendefinisikan 40 tabel dan RPC aktif menerima parameter registration_type. Ini mengurangi kepercayaan pada tes regresi sampai diselaraskan.

**Reproduksi:** jalankan Supabase lokal db reset dan supabase test db; periksa assertion jumlah tabel dan signature fungsi. Belum dijalankan karena Supabase lokal tidak aktif.

### Cakupan isolasi

- Source migrasi menunjukkan RLS aktif pada 40 tabel publik; tidak ditemukan migrasi yang menonaktifkan RLS.
- Tidak ditemukan tabel tanpa policy yang dapat dipakai client. community_trial_claims dan attendance_checkin_codes memiliki RLS aktif, hak client dicabut, dan fungsi DB sebagai jalur akses khusus.
- Sebagian besar data klub memiliki community_id; baris turunan yang tidak punya tenant ID sendiri terhubung ke parent tenant-scoped. Template NULL merupakan data platform.
- student_guardians memvalidasi Rider dan wali berada pada komunitas sama. private.is_parent_of menggunakan relasi guardian dan membership parent.
- Policy parent untuk Rider, attendance, invoices, hasil penilaian, catatan visible, bukti iuran dan foto memeriksa link ke anak. Guardian tambahan menggunakan helper yang sama.
- Migration Coach terbaru membatasi baca kelas/sesi/Rider dengan penugasan/substitusi. Migration profil terakhir memberi Coach profilnya sendiri, dan direktori profil anggota untuk admin.
- Service-role key berada di server-only admin client. Server action undangan memeriksa admin sebelum Auth Admin API.
- Tidak ditemukan bukti statis IDOR wali atau admin komunitas A dapat mengakses data B. Ini belum sama dengan tes live memakai dua akun wali dan dua komunitas. Database production tidak diperiksa langsung.

## 7. Kesiapan komunitas baru

**Sudah tersedia:** route membuat komunitas dan RPC create_community; pembuat menjadi admin; trial dibatasi per akun; paket dan batas Rider/Coach ada; template kurikulum tersimpan; data tenant di-scope oleh RLS. Tidak ditemukan logika runtime yang mengunci aplikasi ke Kancang Run Bike.

**Hal yang menghalangi setup mandiri penuh:**

1. Keputusan langganan/aktivasi berbayar masih manual oleh Super Admin.
2. Checklist onboarding untuk melengkapi profil komunitas, kelas, kurikulum, Coach, dan aturan iuran tidak ditemukan.
3. Direktori komunitas publik/pencarian slug tidak ditemukan; form daftar menggunakan communityId/link langsung. RPC get_public_community(slug) tidak tampak dipanggil route.
4. UI kuota Rider membaca max_students, bukan max_riders.
5. Tidak ada tagihan berkala, pengingat terjadwal, gateway pembayaran, atau integrasi RacePushbike.
6. Migration 20261205120000_assign_primary_account_kancang_admin.sql menulis UUID akun dan slug kancang-run-bike sebagai migration akses satu kali. Itu pengecualian untuk data akun/lingkungan, bukan cabang kode runtime.
7. Template kurikulum tersedia sebagai data seed; perlu konfirmasi bahwa template pushbike cukup netral untuk komunitas pelanggan berbeda.

## 8. Kualitas teknis

- Loading, error, dan empty state tersedia di banyak halaman, tetapi query error kadang diterjemahkan menjadi data kosong atau pesan umum. Belum diaudit visual setiap halaman.
- Lint lulus: npm run lint. Typecheck lulus: npm run typecheck.
- package.json tidak mendefinisikan script test. Tes DB ada di supabase/tests/rls_test.sql dan belum dijalankan karena koneksi Supabase lokal ke 127.0.0.1:54322 gagal.
- Browser/device test, izin kamera, deliverability email, PWA offline, dan akses database hosted belum diuji.
- Bottom navigation layout komunitas memakai env(safe-area-inset-bottom); safe area iPhone sudah ditangani pada source.
- Dashboard memakai query database, kartu statistik bisa diketuk, empty state Rider pertama ada, serta blok Perlu tindakan dan Aksi cepat. Progres dan Riwayat Lomba punya tab profil Rider.
- Area duplikasi: halaman komunitas berulang melakukan pemeriksaan auth/community dan mapping query; belum ada pengukuran duplikasi otomatis.
- Consent media/foto saat ini wajib bersama consent aktivitas dan risiko cedera. Perlu validasi produk/legal apakah izin publikasi seharusnya dapat ditolak terpisah.
- Bug terlihat: tombol Setujui juga untuk pending_payment; kuota UI max_students; statistik hadir berdasarkan waktu input, bukan tanggal sesi.

## 9. Rekomendasi prioritas

| # | Tugas | Ukuran | Dampak | File/area |
|---|---|---|---|---|
| 1 | Samakan policy kas dengan keputusan owner-vs-admin; tambah tes akun admin non-owner | M | Tinggi: cegah penulisan kas lewat API yang tidak sesuai halaman | Migration cashbook, cashbook page, cash_transactions RLS |
| 2 | Selaraskan transisi pending_payment dan pending_verification; rapikan teks dan aturan bisnis pendaftaran | M | Tinggi: mencegah pendaftaran macet/salah disetujui | registration-admin-manager, migration pendaftaran, docs/BUSINESS-RULES.md |
| 3 | Ganti max_students menjadi max_riders dan validasi batas kuota end-to-end | S | Tinggi: angka paket dan manajemen Rider konsisten | students/page.tsx, subscription migrations |
| 4 | Jadikan perubahan invoice-paid dan cash transaction satu RPC/transaksi DB; tampilkan error yang terjadi | M | Tinggi: mencegah invoice lunas tanpa kas | invoice-manager.tsx, migration RPC baru |
| 5 | Perbarui rls_test.sql untuk 40 tabel/signature terbaru; tambah skenario dua wali, admin non-owner, dan dua tenant | M | Tinggi: bukti isolasi dan deteksi regresi | supabase/tests/rls_test.sql |
| 6 | Tentukan arti status undangan diterima dan tambah per relasi jika perlu | M | Sedang: status undangan akurat untuk admin | community-members.ts, dashboard, student_guardians |
| 7 | Hitung “Hadir 7 hari” dengan tanggal sesi bila yang dimaksud waktu latihan | S | Sedang: statistik sesuai aktivitas lapangan | community page dan query absensi |
| 8 | Putuskan apakah jadwal kelas berulang perlu membuat sessions otomatis; dokumentasikan beda jadwal kelas dan event komunitas | S/M | Sedang: satu sumber kebenaran jadwal | classes, sessions, community_trainings |
| 9 | Rancang invoice bulanan dan pengingat setelah aturan jatuh tempo, idempotency, dan kanal disepakati | L | Sedang/tinggi: kurangi pekerjaan admin | Billing, scheduler/server action, provider |
| 10 | Putuskan API RacePushbike, pemetaan ID, persetujuan wali, dan aturan sinkronisasi | L | Sedang: kurangi input hasil manual | racepushbike_rider_id, race_results |
| 11 | Tambah onboarding checklist dan setup awal tenant baru | M | Tinggi: aktivasi komunitas pelanggan | communities/new, dashboard, template |
| 12 | Uji kamera QR, PWA, dan layout pada iOS/Android serta jaringan lapangan | M | Sedang: memastikan alur lapangan nyata | guardian-attendance-checkin, layout komunitas |

## 10. Pertanyaan terbuka untuk pemilik produk

1. Apakah semua pendaftaran reguler perlu persetujuan admin, termasuk kelas gratis? Atau gratis langsung aktif, trial menunggu verifikasi, dan yang berbayar menunggu pembayaran?
2. Apakah admin selain owner boleh menambah/menghapus transaksi kas?
3. “Diterima” pada undangan berarti akun email terverifikasi, berhasil login, atau menyetujui undangan khusus Rider?
4. Apakah consent foto/video harus wajib atau boleh ditolak terpisah dari persetujuan ikut kegiatan?
5. “Hadir 7 hari” dihitung dari tanggal sesi atau waktu absensi direkam?
6. Tagihan bulanan berdasarkan semua Rider aktif, kelas, atau biaya yang ditentukan per Rider?
7. Perlu tidak sesi kelas otomatis dari schedule, selain event latihan komunitas manual?
8. Apakah tersedia API RacePushbike dan izin wali untuk sinkronisasi, atau ID manual cukup sementara?
9. Apakah absensi offline dibutuhkan? Apakah form manual perlu menandai semua hadir secara default?
10. Apakah pengelola memiliki proses pembayaran langganan di luar aplikasi yang akan tetap manual?

## Batas audit

Semua temuan berasal dari source repository per 6 Desember 2026. Migration aktif, data production, SMTP/deliverability, role hosted, tes RLS live, dan keamanan Storage di project hosted tidak dapat dipastikan tanpa akses project/akun pengujian. Tidak ada secret atau data production yang dibaca.

## Tindak lanjut perbaikan Prioritas 1

Temuan awal di atas menggambarkan kondisi sebelum perbaikan berikut diterapkan di repository:

1. Policy tulis transaksi kas dan bukti kas dikembalikan ke owner komunitas, sesuai pemeriksaan halaman kas.
2. Tombol persetujuan pendaftaran hanya tampil pada status `pending_verification`.
3. UI kuota Rider membaca `subscription_plans.max_riders`.
4. RPC `set_invoice_status` mengubah status invoice dan membuat/menghapus entri kas dalam satu transaksi database. Client memanggil RPC itu dan menampilkan kegagalan; pembersihan bukti invoice batal tetap langkah Storage terpisah.
5. Tes RLS mengharapkan 40 tabel, memakai signature terbaru `submit_registration`, dan mencakup owner/non-owner kas serta pencatatan kas invoice atomik.

Lint dan typecheck lulus setelah perubahan. Tes SQL belum berjalan: Supabase CLI tidak dapat menghubungkan Docker engine lokal, dan engine tidak siap setelah percobaan 60 detik. Tidak ada tes yang dijalankan pada project hosted.
