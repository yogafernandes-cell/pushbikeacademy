# DATABASE.md — Skema dan Kamus Data

Database: Supabase (Postgres). Migrasi skema awal ada di `supabase/migrations/20261029135906_core_schema.sql`.
Policy RLS ada di `supabase/migrations/20261029135908_access_policies.sql`.
Arsip indikator ditambahkan di `supabase/migrations/20261030170000_add_indicator_archiving.sql`.
Template kurikulum awal ditambahkan di `supabase/migrations/20261030180000_seed_pushbike_curriculum_templates.sql`; dasar riset ada di `docs/CURRICULUM-TEMPLATE.md`.
Paket kurikulum komunitas ditambahkan di `supabase/migrations/20261129090000_create_community_curricula.sql`.
Paket langganan, permintaan paket, dan arsip komunitas ditambahkan di `supabase/migrations/20261129120000_community_settings_subscriptions_archive.sql`.
Bucket logo komunitas dan policy Storage ditambahkan di `supabase/migrations/20261129140000_community_logo_storage.sql`.
Harga paket langganan (`monthly_price_idr` dan `regular_monthly_price_idr`) ditambahkan di `supabase/migrations/20261130031000_subscription_plan_pricing.sql`.
Paket harga publik untuk landing dibaca melalui `get_public_subscription_plans()`; trial tanpa biaya di kelas dan promosi waitlist ditangani oleh `supabase/migrations/20261203090000_align_trial_and_public_plan_pricing.sql`.
Latihan komunitas per tanggal, RSVP per Rider, kategori lapangan, dan kehadiran ditambahkan di `supabase/migrations/20261203130000_community_training_events.sql`.
Jatah satu trial komunitas per akun dan pencatatan pemakaiannya di `community_trial_claims` ditambahkan di `supabase/migrations/20261203110000_limit_trial_community_to_one_per_account.sql`.
Kolom profil tambahan Rider dan bucket foto privat `student-photos` ditambahkan di `supabase/migrations/20261130033000_student_profile_fields_and_photos.sql`.
Aturan akses ada di `docs/ACCESS-RULES.md`, aturan bisnis di `docs/BUSINESS-RULES.md`.

## Prinsip desain
1. **Multi-tenant satu database.** Setiap tabel data klub punya kolom `community_id` (NOT NULL). Kolom ini sengaja diulang di tabel anak (absensi, nilai, dll.) agar aturan RLS sederhana dan cepat, tanpa join berantai.
2. **Template bawaan:** `levels`, `skills`, `indicators`, `exercises` boleh `community_id = NULL`. Artinya template platform, hanya Super Admin yang boleh mengubah. Klub memakai template dengan **menyalin** isinya ke komunitasnya (salinan punya `community_id` sendiri).
   - Tabel `curricula` menyimpan satu paket bernama per komunitas. Level komunitas terhubung melalui `levels.curriculum_id`; template platform tidak memakai paket. Admin membuat paket kosong dari halaman kurikulum bila komunitas belum memilikinya; level lama dipertahankan dalam paket "Kurikulum utama". Satu level platform beserta turunan skill dan indikatornya tetap satu template.
   - Super Admin ditetapkan manual di `platform_admins`; belum ada UI untuk menetapkan akun Super Admin.
3. **Konsistensi tenant:** baris anak harus satu `community_id` dengan induknya (misal `indicators.community_id` = `skills.community_id`). `students.parent_user_id` juga harus anggota berperan `parent` pada komunitas yang sama. Dijaga lewat trigger atau pengecekan di fungsi yang menyalin/membuat data. Wajib ada tes untuk ini.
4. **Tanpa hapus permanen untuk Rider:** pakai `students.is_active = false`.
5. Semua tabel memakai UUID.

## Tabel

### Akun dan komunitas
| Tabel | Isi | Catatan |
|---|---|---|
| `profiles` | Profil pengguna (`id` = `auth.users.id`), `full_name`, `phone` | Dibuat otomatis saat pengguna mendaftar |
| `platform_admins` | Daftar Super Admin platform | Diisi manual oleh pemilik platform |
| `communities` | Komunitas: `name`, `slug`, `status`, `plan`, `trial_started_at`, `trial_ends_at`, `settings`, `archived_at` | `slug` unik; arsip mempertahankan data |
| `community_trial_claims` | Catatan satu kali pemakaian trial per akun | Satu baris per akun; klaim tetap berlaku setelah komunitas trial diarsipkan atau menjadi berbayar. RLS aktif; akses hanya melalui fungsi database. |
| `memberships` | Keanggotaan: `user_id`, `community_id`, `role` | Satu pengguna bisa banyak komunitas, dan boleh punya lebih dari satu peran |
| `subscription_plans` | Katalog paket, batas Rider/pelatih, `monthly_price_idr`, `regular_monthly_price_idr` | Landing membaca paket aktif melalui `get_public_subscription_plans()`; katalog dan harga dikelola di database |
| `subscription_plan_requests` | Permintaan perubahan paket dan keputusan manual | Admin komunitas membuat; Super Admin menyetujui/menolak |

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
| `students` | Rider (anak): `name`, `birth_date`, `gender`, `photo_path`, `emergency_contact_name`, `emergency_contact_phone`, `medical_notes`, `plate_number`, `parent_user_id`, `current_level_id`, `racepushbike_rider_id`, `is_active` |
| `classes` | Kelompok kelas: `coach_user_id`, `name`, `schedule`, `location`, `capacity`, `is_active`; nonaktif menyembunyikan kelompok dari daftar aktif tanpa menghapus riwayat |
| `enrollments` | Rider terdaftar di kelas (unik per anak dan kelas) |
| `sessions` | Pertemuan kelas pada tanggal tertentu (unik per kelas dan tanggal) |
| `attendances` | Absensi per pertemuan per anak (unik per pertemuan dan anak) |
| `community_trainings` | Latihan komunitas satu kali dengan waktu, lokasi, detail, dan status pembatalan; sesi lampau tetap menjadi riwayat |
| `community_training_participants` | RSVP per sesi per Rider, kategori lapangan bebas, dan status kehadiran; wali hanya dapat membaca data Rider miliknya |

### Inventaris dan event
| Tabel | Isi |
|---|---|
| `community_inventory` | Stok alat komunitas dan kondisinya |
| `inventory_loans` | Peminjaman alat inventaris kepada Rider atau peminjam lain, termasuk tanggal pinjam dan kembali |
| `community_borrowed_items` | Barang yang dipinjam atau disewa komunitas, termasuk nama, jumlah, tanggal pinjam/kembali, acara atau sumber, dan catatan |
| `race_events` | Agenda event/lomba komunitas |
| `cash_transactions` | Pemasukan dan pengeluaran komunitas, termasuk kategori, nominal, tanggal, bukti transaksi, dan kaitan ke tagihan |

Catatan: `memberships` mengatur keanggotaan akun dan perannya di komunitas (`admin`, `coach`, atau `parent`). Skema saat ini belum punya status member/non-member untuk Rider. `students.is_active` hanya menandai Rider aktif atau nonaktif.
`communities.archived_at` menyimpan waktu arsip. Baris komunitas dan seluruh data turunannya tidak dihapus; anggota kehilangan akses sampai Super Admin memulihkan komunitas.
Logo disimpan sebagai WebP di bucket publik `community-logos`, pada folder berdasarkan ID komunitas. Aplikasi menerima PNG, JPEG, atau WebP hingga 20 MB sebelum mengompresnya; file hasil maksimal 2 MB. URL logo dapat dibuka publik; hanya admin komunitas yang aktif dan dapat menulis yang boleh mengunggah atau menghapus file.

### Iuran
| Tabel | Isi |
|---|---|
| `invoices` | Tagihan: `title`, `amount` (rupiah, bilangan bulat), `due_date`, `status`, `paid_at` |

### Penilaian dan latihan
| Tabel | Isi |
|---|---|
| `assessment_results` | Hasil penilaian per anak per indikator, dengan `value_num`, `value_text`, `condition_note`, `assessed_at` |
| `coach_notes` | Catatan pelatih; `visible_to_parent` menentukan apakah ortu boleh melihat |
| `exercises` | Pustaka latihan: `dosage`, `min_age`, `max_age`, tautan opsional ke `indicator_id` |
| `exercise_recommendations` | Rekomendasi pelatih untuk anak: dari pustaka (`exercise_id`) atau bebas (`custom_text`) |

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

**`invoices.status`:** `unpaid`, `paid`, `void`. Status "terlambat" **dihitung** (`unpaid` dan `due_date` lewat), tidak disimpan.

## Perubahan dari ERD sebelumnya
- Tabel baru: `profiles` dan `platform_admins`.
- `community_id` ditambahkan ke semua tabel anak (enrollments, sessions, attendances, invoices, assessment_results, coach_notes, exercise_recommendations) demi RLS yang sederhana.
- `skills` dan `indicators` juga punya `community_id` (boleh NULL untuk template).

## Hal yang belum ada (sengaja)
Langganan platform berbayar, pengumuman, notifikasi, event/lomba, dan tabel koneksi RacePushbike. Kolom `students.racepushbike_rider_id` disiapkan untuk koneksi nanti.

## Catatan untuk agent
- Draf SQL harus divalidasi dengan `supabase db reset` sebelum dipakai. Jika ada kesalahan, perbaiki dan laporkan perubahannya.
- Policy RLS dibuat di migrasi terpisah (0002) mengikuti `ACCESS-RULES.md`. Tidak boleh ada tabel di schema `public` tanpa RLS aktif.
- Jangan mengubah skema di luar migrasi.
