# DATABASE.md — Skema dan Kamus Data

Database: Supabase (Postgres). Migrasi skema awal ada di `supabase/migrations/20261029135906_core_schema.sql`.
Policy RLS ada di `supabase/migrations/20261029135908_access_policies.sql`.
Pembatasan baca/hapus bukti invoice mengikuti status komunitas di `supabase/migrations/20261209140000_harden_invoice_proof_storage_access.sql`.
Arsip indikator ditambahkan di `supabase/migrations/20261030170000_add_indicator_archiving.sql`.
Template kurikulum awal ditambahkan di `supabase/migrations/20261030180000_seed_pushbike_curriculum_templates.sql`; dasar riset ada di `docs/CURRICULUM-TEMPLATE.md`.
Paket kurikulum komunitas ditambahkan di `supabase/migrations/20261129090000_create_community_curricula.sql`.
Paket langganan, permintaan paket, dan arsip komunitas ditambahkan di `supabase/migrations/20261129120000_community_settings_subscriptions_archive.sql`.
Bucket logo komunitas dan policy Storage ditambahkan di `supabase/migrations/20261129140000_community_logo_storage.sql`.
Harga paket langganan (`monthly_price_idr` dan `regular_monthly_price_idr`) ditambahkan di `supabase/migrations/20261130031000_subscription_plan_pricing.sql`.
Durasi pengajuan paket 1/3/6/12 bulan, snapshot harga, dan masa akhir langganan berbayar ditambahkan di `supabase/migrations/20261203150000_subscription_duration_and_expiry.sql`.
Gender profil dan komunitas asal coach per keanggotaan ditambahkan di `supabase/migrations/20261205110000_add_coach_profile_details.sql`.
Paket harga publik untuk landing dibaca melalui `get_public_subscription_plans()`; trial tanpa biaya di kelas dan promosi waitlist ditangani oleh `supabase/migrations/20261203090000_align_trial_and_public_plan_pricing.sql`.
Latihan komunitas per tanggal, RSVP per Rider, kategori lapangan, dan kehadiran ditambahkan di `supabase/migrations/20261203130000_community_training_events.sql`.
Coach penanggung jawab per latihan komunitas, pembatasan akses roster ke Coach yang ditugaskan, dan direktori Coach aman per komunitas ditambahkan di `supabase/migrations/20261207140000_assign_community_training_coach.sql`.
Check-in QR per jadwal, pencatatan Hadir oleh wali, dan Alpa otomatis dua jam setelah jadwal mulai ditambahkan di `supabase/migrations/20261209150000_community_training_qr_attendance.sql`.
Pembaruan invoice beserta entri kas atomik ditambahkan di `supabase/migrations/20261206160000_restore_cashbook_owner_access_and_atomic_invoice_posting.sql`; akses Buku Kas untuk semua admin komunitas menggantikan policy owner-only melalui `supabase/migrations/20261207130000_community_admin_cashbook_access.sql`.
Metadata transaksi kas, akun kas, hubungan Rider, serta riwayat pembayaran/cicilan invoice ditambahkan di `supabase/migrations/20261212010000_financial_report_filters_and_installments.sql`. Riwayat invoice berstatus lunas dimigrasikan sebagai satu pembayaran historis; akun kas lama tetap tidak diketahui.
Penautan akun wali yang sudah ada ke role `parent` dan Rider dilakukan atomik melalui `link_existing_parent_to_student` di `supabase/migrations/20261212020000_atomic_parent_guardian_link.sql`; jika relasi wali gagal, perubahan membership ikut dibatalkan.
Langganan push per akun/perangkat, antrean notifikasi, penerima yang dibatasi tenant, pengingat jadwal satu jam sebelumnya, dan job Supabase Cron ditambahkan di `supabase/migrations/20261213000000_push_notifications.sql`.
Hubungan banyak-ke-banyak wali–Rider, status undangan per hubungan, dan fungsi akses wali ditambahkan di `supabase/migrations/20261206110000_parent_guardian_links_and_invitations.sql`.
Pembatasan baca profil wali dan penegakan mode hanya-baca untuk perubahan relasi wali ditambahkan di `supabase/migrations/20261206130000_harden_guardian_profile_access.sql`.
Check-in absensi kelas melalui QR wali ditambahkan di `supabase/migrations/20261206140000_guardian_qr_attendance_checkin.sql`; kode mentah tidak disimpan dan tabel kode QR tidak dapat dibaca langsung oleh pengguna.
Penghapusan permanen komunitas oleh Super Admin dengan konfirmasi nama dan audit log ditambahkan di `supabase/migrations/20261207120000_delete_community_platform_admin.sql`; data tenant dihapus, tetapi akun Auth, profil anak milik wali, klaim trial, dan audit event tetap dipertahankan. File bucket klub dihapus server-side sebelum RPC penghapusan permanen.
Batas akses Coach ke kelas yang ditugaskan, sesi pengganti, Rider, dan foto privat diperketat di `supabase/migrations/20261206150000_limit_coach_access_to_assigned_classes.sql`.
Jatah satu trial komunitas per akun dan pencatatan pemakaiannya di `community_trial_claims` ditambahkan di `supabase/migrations/20261203110000_limit_trial_community_to_one_per_account.sql`.
Provisioning klub oleh Super Admin melalui email admin pertama ditambahkan di `supabase/migrations/20261207100000_platform_admin_community_provisioning.sql`; klub memakai trial standar 30 hari dan tidak mengurangi jatah trial Super Admin.
Pengajuan pembukaan pendaftaran mandiri wali oleh owner, status pengajuan, dan review Super Admin ditambahkan di `supabase/migrations/20261208100000_public_registration_approval_requests.sql`; status komunitas Trial tetap dapat digunakan tanpa persetujuan ini.
Pencarian komunitas untuk pendaftaran publik menerima slug atau ID komunitas melalui RPC aman `get_public_community()` di `supabase/migrations/20261213010000_public_registration_lookup_by_id.sql`; data hanya dibuka untuk pendaftaran yang disetujui dan aktif.
Profil Rider tanpa kelas, tautan wali per komunitas, foto WebP global yang privat, serta daftar Rider wali ditambahkan di `supabase/migrations/20261213020000_guardian_rider_onboarding.sql`. `get_public_community()` juga mengembalikan ID komunitas agar alur pendaftaran slug dapat menetapkan workspace dengan benar.
Panggilan Rider opsional per komunitas dan RPC pendaftaran wali yang menyimpannya secara atomik ditambahkan di `supabase/migrations/20261213030000_student_nickname.sql`. Pendaftaran wali menyimpan gender laki-laki/perempuan, catatan medis opsional, dan nomor darurat dari profil wali melalui RPC `register_guardian_rider_with_details` di `supabase/migrations/20261213070000_guardian_rider_details.sql`. Saat membuat Rider manual, form admin memakai nomor wali utama yang dipilih jika nomor profil tersedia; nomor darurat Rider lama dipertahankan saat diedit.
Coaching Clinic lintas komunitas, pendaftaran Rider berbasis profil anak global, kehadiran, laporan coach tamu, tautan Rider yang dikonfirmasi wali, dan izin berbagi laporan per komunitas ditambahkan di `supabase/migrations/20261208110000_coaching_clinic_events.sql`.
Aktivasi akses coach tamu melalui pencocokan akun Google, penugasan akses per clinic, halaman kerja coach, dan pencabutan akses ditambahkan di `supabase/migrations/20261209100000_coaching_clinic_guest_coach_access.sql`.
Materi, indikator, rubrik penilaian per clinic, nilai indikator per Rider, dan tampilan hasil yang dibagikan wali ditambahkan di `supabase/migrations/20261209120000_coaching_clinic_assessment_indicators.sql`.
Akses coach tamu yang ditugaskan untuk membuat/mengubah rubrik clinic sebelum nilai indikator pertama tersimpan ditambahkan di `supabase/migrations/20261209130000_allow_assigned_coaches_to_manage_clinic_rubrics.sql`.
Kolom profil tambahan Rider dan bucket foto privat `student-photos` ditambahkan di `supabase/migrations/20261130033000_student_profile_fields_and_photos.sql`.
Aturan akses ada di `docs/ACCESS-RULES.md`, aturan bisnis di `docs/BUSINESS-RULES.md`.

## Prinsip desain
1. **Multi-tenant satu database.** Setiap tabel data klub punya kolom `community_id` (NOT NULL). Kolom ini sengaja diulang di tabel anak (absensi, nilai, dll.) agar aturan RLS sederhana dan cepat, tanpa join berantai.
   - Pengecualian yang disengaja: data Coaching Clinic lintas komunitas dimiliki `host_community_id` atau terhubung ke clinic/registrasi yang memilikinya. Relasi izin berbagi juga mencatat `community_id` tujuan. Semua tabel ini memakai RLS, hak akses langsung dicabut, dan data dibuka hanya melalui RPC ter-scope.
2. **Template bawaan:** `levels`, `skills`, `indicators`, `exercises` boleh `community_id = NULL`. Artinya template platform, hanya Super Admin yang boleh mengubah. Klub memakai template dengan **menyalin** isinya ke komunitasnya (salinan punya `community_id` sendiri).
   - Tabel `curricula` menyimpan satu paket bernama per komunitas. Level komunitas terhubung melalui `levels.curriculum_id`; template platform tidak memakai paket. Admin membuat paket kosong dari halaman kurikulum bila komunitas belum memilikinya; level lama dipertahankan dalam paket "Kurikulum utama". Satu level platform beserta turunan skill dan indikatornya tetap satu template.
   - Super Admin ditetapkan manual di `platform_admins`; belum ada UI untuk menetapkan akun Super Admin.
3. **Konsistensi tenant:** baris anak harus satu `community_id` dengan induknya (misal `indicators.community_id` = `skills.community_id`). Setiap relasi `student_guardians` harus menghubungkan Rider dan akun wali dari komunitas yang sama; fungsi akses wali memakai relasi ini dan keanggotaan `parent`. `students.parent_user_id` dipertahankan sebagai tautan utama lama dan disinkronkan selama transisi.
4. **Tanpa hapus permanen untuk Rider:** pakai `students.is_active = false`.
5. Semua tabel memakai UUID.

## Tabel

### Akun dan komunitas
| Tabel | Isi | Catatan |
|---|---|---|
| `profiles` | Profil pengguna (`id` = `auth.users.id`), `full_name`, `phone`, `gender` opsional | Dibuat otomatis saat pengguna mendaftar; gender coach dapat diisi admin komunitas |
| `platform_admins` | Daftar Super Admin platform | Diisi manual oleh pemilik platform |
| `communities` | Komunitas: `name`, `slug`, `status`, `plan`, `trial_started_at`, `trial_ends_at`, `subscription_ends_at`, `settings`, `archived_at`, `approved_at`, `public_registration_requested_at`, `public_registration_rejected_at`, `public_registration_enabled` | `slug` unik; arsip mempertahankan data; `subscription_ends_at` NULL mempertahankan komunitas aktif lama tanpa batas waktu. Klub Trial dapat dipakai tanpa approval publik; timestamp pengajuan hanya untuk membuka pendaftaran mandiri wali. |
| `community_trial_claims` | Catatan satu kali pemakaian trial per akun | Satu baris per akun; klaim tetap berlaku setelah komunitas trial diarsipkan atau menjadi berbayar. RLS aktif; akses hanya melalui fungsi database. |
| `memberships` | Keanggotaan: `user_id`, `community_id`, `role`, `origin_community_name` opsional untuk coach | Satu pengguna bisa banyak komunitas, dan boleh punya lebih dari satu peran; komunitas asal berlaku untuk coach di komunitas tujuan ini |
| `subscription_plans` | Katalog paket, batas Rider/pelatih, `monthly_price_idr`, `regular_monthly_price_idr` | Landing membaca paket aktif melalui `get_public_subscription_plans()`; katalog dan harga dikelola di database |
| `subscription_plan_requests` | Permintaan paket, `duration_months` (1/3/6/12), snapshot harga bulanan, dan keputusan manual | Admin komunitas membuat; Super Admin menyetujui/menolak; persetujuan menambah masa aktif dari tanggal akhir yang masih berlaku atau dari saat ini |
| `push_subscriptions` | Endpoint push dan kunci browser milik satu akun | Setiap pengguna hanya dapat membaca dan mengelola langganan perangkat miliknya; tabel tidak menyimpan isi notifikasi |
| `push_notification_outbox` | Antrean event jadwal, tagihan, pembayaran, dan pengingat | Dibuat trigger database; berisi `community_id`, tipe event, dan ID sumber; tidak dapat diakses langsung pengguna |
| `push_notification_deliveries` | Status pengiriman per langganan perangkat | Menyimpan status, jumlah percobaan, waktu percobaan ulang, dan kode error; hanya worker server yang mengelola |

### Kurikulum
| Tabel | Isi | Catatan |
|---|---|---|
| `curricula` | Paket kurikulum bernama per komunitas | Admin komunitas dapat membuat dan mengubah paket; penghapusan belum tersedia di UI |
| `levels` | Level: `name`, `sort_order`, `pass_rule` | `curriculum_id` menghubungkan level komunitas ke paket; level template bernilai NULL. `pass_rule` default `{"type":"all_indicators"}` |
| `skills` | Skill di dalam level | |
| `indicators` | Indikator di dalam skill: `type`, `unit`, `direction`, `target`, `config`, `is_archived` | Indikator arsip tetap menyimpan riwayat dan tidak dipakai untuk penilaian baru |

### Rider, kelas, absensi
| Tabel | Isi |
|---|---|
| `students` | Rider (anak): `name`, `nickname` (panggilan opsional per komunitas), `birth_date`, `gender`, `photo_path`, `emergency_contact_name`, `emergency_contact_phone`, `medical_notes`, `plate_number`, `parent_user_id` (tautan utama lama), `current_level_id`, `racepushbike_rider_id`, `is_active` |
| `children` | Profil anak global milik wali: `owner_user_id`, `full_name`, `birth_date`, `gender`, `photo_path`, `archived_at`; satu profil dapat ditautkan ke satu Rider per komunitas melalui `students.child_id` |
| `student_guardians` | Hubungan wali–Rider: `community_id`, `student_id`, `parent_user_id`; satu Rider dapat punya beberapa wali dan satu wali dapat terhubung ke beberapa Rider. `invite_sent_at`, `invite_expires_at`, dan `invited_by` menyimpan status undangan untuk pasangan itu. |
| `classes` | Kelompok kelas: `coach_user_id`, `name`, `schedule`, `location`, `capacity`, `is_active`; nonaktif menyembunyikan kelompok dari daftar aktif tanpa menghapus riwayat |
| `enrollments` | Rider terdaftar di kelas (unik per anak dan kelas) |
| `sessions` | Pertemuan kelas pada tanggal tertentu (unik per kelas dan tanggal) |
| `attendances` | Absensi per pertemuan per anak (unik per pertemuan dan anak) |
| `attendance_checkin_codes` | Hash kode QR sesi yang kedaluwarsa dalam dua jam; hanya fungsi database yang dapat membuat atau memvalidasinya |
| `community_trainings` | Latihan komunitas satu kali dengan waktu, lokasi, detail, status pembatalan, dan satu `coach_user_id` penanggung jawab; sesi lampau tetap menjadi riwayat |
| `community_training_participants` | RSVP per sesi per Rider dan kategori lapangan bebas; hak tulis status kehadiran langsung dicabut |
| `community_training_checkin_codes` | Hash QR check-in singkat untuk satu jadwal latihan; hanya RPC yang dapat membuat dan memvalidasi kode |
| `community_training_checkins` | Status Hadir hasil scan wali dan status Alpa hasil proses terjadwal; terpisah dari tabel RSVP |

### Coaching Clinic lintas komunitas
| Tabel | Isi | Catatan |
|---|---|---|
| `coaching_clinics` | Acara clinic milik komunitas penyelenggara: judul, lokasi, waktu, batas pendaftaran, kapasitas, status | Admin menerbitkan tautan yang dapat dipakai wali dari komunitas lain |
| `coaching_clinic_guest_coaches` | Nama, email Google, keahlian/bio, akun yang ditautkan, waktu aktivasi, dan waktu pencabutan akses | Coach eksternal tidak menjadi membership komunitas; akun Google dengan email terverifikasi yang cocok hanya berhak atas clinic yang menugaskannya |
| `coaching_clinic_registrations` | Pendaftaran profil `children`, status daftar/tunggu/batal, dan kehadiran | Satu profil anak hanya dapat terdaftar sekali per klinik; daftar tunggu dipromosikan saat ada pembatalan |
| `coaching_clinic_results` | Ringkasan, kekuatan, fokus berikutnya, dan latihan rumah | Terpisah dari `assessment_results`; tidak mengubah level atau kurikulum komunitas |
| `coaching_clinic_materials` | Materi/topik khusus satu clinic | Dikelola admin host atau coach tamu aktif yang ditugaskan sebelum penilaian indikator dimulai; bukan materi kurikulum komunitas |
| `coaching_clinic_indicators` | Indikator pengamatan dan 2–5 label nilai untuk satu materi clinic | Didefinisikan per clinic; tidak memakai tabel indikator kurikulum; rubrik dikunci setelah nilai pertama |
| `coaching_clinic_indicator_results` | Nilai rubrik dan catatan per pendaftaran per indikator | Menyimpan label pilihan sebagai snapshot; bukan `assessment_results` dan tidak mengubah level |
| `coaching_clinic_report_shares` | Izin berbagi laporan untuk pasangan klinik, Rider lokal, dan komunitas tujuan | Dibuat/dicabut wali pemilik profil anak; tautan Rider harus tetap menunjuk profil anak tersebut |

Semua tabel Coaching Clinic mengaktifkan RLS dan tidak memberi akses tabel langsung ke `anon` maupun `authenticated`. Operasi memakai RPC dengan pemeriksaan peran, pemilik profil anak, komunitas, dan izin wali. Host dan coach tamu yang ditugaskan hanya menerima nama dan usia turunan pada roster; tanggal lahir dan `child_health_info` tidak dikirim. Coach tamu tidak menerima akses ke halaman/data komunitas lainnya.

### Inventaris dan event
| Tabel | Isi |
|---|---|
| `community_inventory` | Stok alat komunitas dan kondisinya |
| `inventory_loans` | Peminjaman alat inventaris kepada Rider atau peminjam lain, termasuk tanggal pinjam dan kembali |
| `community_borrowed_items` | Barang yang dipinjam atau disewa komunitas, termasuk nama, jumlah, tanggal pinjam/kembali, acara atau sumber, dan catatan |
| `race_events` | Agenda event/lomba komunitas |
| `cash_transactions` | Pemasukan/pengeluaran komunitas: kategori, nominal, tanggal, bukti, `cash_account` (`cash`, `bank`, `ewallet`; NULL untuk catatan lama yang tidak diketahui), kegiatan, nomor bukti, Rider, penginput, invoice, dan cicilan invoice. Entri yang dibuat dari cicilan tidak dapat diedit atau dihapus langsung. |

Catatan: `memberships` mengatur keanggotaan akun dan perannya di komunitas (`admin`, `coach`, atau `parent`). Skema saat ini belum punya status member/non-member untuk Rider. `students.is_active` hanya menandai Rider aktif atau nonaktif.
`communities.archived_at` menyimpan waktu arsip yang bisa dipulihkan. Penghapusan permanen hanya melalui `delete_community(uuid, text)` dengan role Super Admin dan nama yang cocok; fungsi menghapus consent, pendaftaran, hasil penilaian, level/kurikulum, lalu menghapus baris komunitas agar data turunan tenant ikut cascade. Klaim trial menjadi tidak terkait komunitas, audit event tetap ada tanpa target FK, dan akun/profil anak milik wali tidak dihapus.
Logo disimpan sebagai WebP di bucket publik `community-logos`, pada folder berdasarkan ID komunitas. Aplikasi menerima PNG, JPEG, atau WebP hingga 20 MB sebelum mengompresnya; file hasil maksimal 2 MB. URL logo dapat dibuka publik; hanya admin komunitas yang aktif dan dapat menulis yang boleh mengunggah atau menghapus file.

### Iuran
| Tabel | Isi |
|---|---|
| `invoices` | Tagihan: `title`, `amount` (rupiah, bilangan bulat), `due_date`, `status`, `paid_at`, `created_at` (dasar filter periode tagihan) |
| `invoice_payments` | Cicilan tagihan: `amount`, `payment_date`, akun kas, kegiatan, nomor bukti, lampiran privat, status `pending`/`confirmed`/`rejected`, alasan penolakan, penginput, pemeriksa, dan waktu konfirmasi. Setiap pembayaran terhubung ke invoice dan komunitas yang sama. |

### Penilaian dan latihan
| Tabel | Isi |
|---|---|
| `assessment_results` | Hasil penilaian per anak per indikator, dengan `value_num`, `value_text`, `condition_note`, `assessed_at` |
| `coach_notes` | Catatan pelatih; `visible_to_parent` menentukan apakah ortu boleh melihat |
| `exercises` | Pustaka latihan: `dosage`, `min_age`, `max_age`, tautan opsional ke `indicator_id` |
| `exercise_recommendations` | Rekomendasi pelatih untuk anak: dari pustaka (`exercise_id`) atau bebas (`custom_text`) |

Pengiriman push dijalankan oleh route server `/api/push/dispatch`, dipanggil tiap menit oleh Supabase Cron melalui `pg_net`. URL endpoint dan secret dispatch disimpan di Supabase Vault; kunci VAPID dan service-role tetap di environment server.

## Kamus data

**`communities.status`:** `trial` (masa percobaan), `active` (berlangganan), `expired` (trial habis, mode baca-saja), `suspended` (dibekukan Super Admin).

**`memberships.role`:** `admin`, `coach`, `parent`. Super Admin platform tidak lewat tabel ini, tapi lewat `platform_admins`.

**`indicators.type`:**
| type | Cara dinilai | Disimpan di `assessment_results` |
|---|---|---|
| `score` | Skor angka (rentang di `config`, misal min 1 max 5) | `value_num` |
| `checklist` | Bisa / belum bisa | `value_num` = 1 atau 0 |
| `rubric` | Tahapan berlabel (urutan dan label di `config.levels`) | `value_num` = nomor tahap (1 dst), `value_text` = label saat dinilai |
| `measured` | Angka terukur (jarak, waktu, jumlah) | `value_num`, satuan dari `indicators.unit` |

**`indicators.direction`:** `higher_better` atau `lower_better`. Ini **pengaturan**, tidak boleh ditebak dari satuan. Contoh: sprint (meter) dan push di roller (detik) sama-sama `higher_better`; lari lintasan (detik) bisa `lower_better`.

**`indicators.is_archived`:** `false` berarti aktif. `true` menyimpan riwayat, menyembunyikan indikator dari input penilaian baru, dan mengeluarkannya dari hitungan progres level.

**`indicators.target`:** nilai yang dianggap tercapai. Untuk `rubric`, isinya nomor tahap target. Untuk `checklist`, 1.

**`indicators.config` (contoh):**
- score: `{"min":1,"max":5}`
- rubric: `{"levels":["Belum muncul","Mulai berkembang","Berkembang","Sangat baik"]}`
- measured: `{"condition":"di roller"}` (kondisi tes bawaan, opsional)

**`levels.pass_rule`:** aturan naik level, lihat `BUSINESS-RULES.md`.

**`attendances.status`:** `present`, `excused` (izin), `sick`, `absent` (alpa).

**`invoices.status`:** `unpaid`, `paid`, `void`. Status "terlambat" **dihitung** jika invoice belum void, sisa tagihan masih ada, dan `due_date` lewat.

**Pembayaran invoice:** jumlah yang terbayar adalah total `invoice_payments.amount` berstatus `confirmed`. Status sebagian dihitung dari jumlah tersebut; bukti wali berstatus `pending` tidak menambah kas sampai admin mengonfirmasi. Setiap konfirmasi membuat satu `cash_transactions` dan hanya dapat dilakukan sekali per cicilan.

## Perubahan dari ERD sebelumnya
- Tabel baru: `profiles` dan `platform_admins`.
- `community_id` ditambahkan ke semua tabel anak (enrollments, sessions, attendances, invoices, assessment_results, coach_notes, exercise_recommendations) demi RLS yang sederhana.
- `skills` dan `indicators` juga punya `community_id` (boleh NULL untuk template).

## Hal yang belum ada (sengaja)
Langganan platform berbayar, event/lomba terintegrasi, dan tabel koneksi RacePushbike. Kolom `students.racepushbike_rider_id` disiapkan untuk koneksi nanti.

## Catatan untuk agent
- Draf SQL harus divalidasi dengan `supabase db reset` sebelum dipakai. Jika ada kesalahan, perbaiki dan laporkan perubahannya.
- Policy RLS dibuat di migrasi terpisah (0002) mengikuti `ACCESS-RULES.md`. Tidak boleh ada tabel di schema `public` tanpa RLS aktif.
- Jangan mengubah skema di luar migrasi.
