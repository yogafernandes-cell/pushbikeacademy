# ACCESS-RULES.md — Aturan Akses (RLS)

Dokumen ini dasar pembuatan policy RLS di migrasi 0002. Prinsip utama: **tolak dulu, izinkan seperlunya**. Tidak ada akses untuk pengguna yang belum login (anon).

Kode aksi: **R** = baca, **C** = tambah, **U** = ubah, **D** = hapus, **–** = tidak boleh.

## Peran
- **Super Admin:** ada di `platform_admins`. Akses penuh ke semua komunitas.
- **admin / coach / parent:** dari `memberships`, berlaku **per komunitas**. Satu pengguna bisa berbeda peran di komunitas berbeda.

## Fungsi bantu (dibuat di migrasi, dipakai semua policy)
- `is_platform_admin()`: apakah pengguna saat ini Super Admin.
- `is_member(community_id)` dan `has_role(community_id, role)`.
- `is_parent_of(student_id)`: `students.parent_user_id` = pengguna saat ini.
- `coaches_student(student_id)`: anak itu terdaftar di kelas yang diampu pengguna saat ini.
- `community_writable(community_id)`: status komunitas `trial` atau `active` dan `trial_ends_at` belum lewat (kecuali status `active`). Dipakai untuk semua operasi tulis.
- Komunitas dengan `archived_at` terisi tidak dapat dibaca atau ditulis anggotanya; Super Admin tetap dapat mengakses dan memulihkan.
- `link_community_member(community_id, email, role)`: admin komunitas menautkan akun yang sudah terdaftar sebagai `coach` atau `parent`; tidak dapat membuat Super Admin.
- Undangan akun baru hanya boleh diproses di server setelah memeriksa sesi admin komunitas dan status komunitas. Supabase service-role key hanya berada di environment server dan tidak boleh dikirim ke browser.
- Logo dikompres menjadi WebP lalu disimpan di bucket publik `community-logos`: URL gambar dapat dibaca publik, tetapi upload dan hapus file dibatasi melalui RLS Storage ke admin komunitas yang masih dapat menulis di komunitas tersebut. File harus berada di folder ID komunitasnya sendiri.
Semua fungsi ditandai `security definer` dengan `search_path` terkunci, dan tidak boleh membocorkan data.

## Aturan global
1. **Mode baca-saja:** jika komunitas `expired` atau `suspended`, semua operasi C/U/D oleh admin, coach, dan parent **ditolak**. Baca tetap boleh (kecuali `suspended`: hanya Super Admin).
2. **Template (`community_id` NULL):** boleh dibaca semua pengguna login; C/U/D hanya Super Admin.
3. Pengguna hanya melihat baris dari komunitas yang dia anggotai.
4. Penulisan selalu mewajibkan `community_writable(community_id)`.

## Matriks per tabel

| Tabel | Super Admin | admin | coach | parent |
|---|---|---|---|---|
| `profiles` | R U | R (anggota komunitasnya) | R (anggota komunitasnya) | R U (miliknya sendiri) |
| `platform_admins` | R C D | – | – | – |
| `communities` | R C U (arsip/pulih, tanpa hapus permanen) | R U (hanya nama, logo, settings; arsip lewat fungsi khusus) | R | R |
| `storage.objects` (bucket `community-logos`) | – | C D (folder komunitas sendiri, saat komunitas dapat ditulis) | – | – |
| `memberships` | R C U D | R C U D (komunitasnya; tidak boleh membuat Super Admin) | R (miliknya) | R (miliknya) |
| `curricula` | R C U | R C U (komunitasnya) | R | R |
| `subscription_plans` | R | R | R | R |
| `subscription_plan_requests` | R U (melalui fungsi review) | R C (komunitasnya) | – | – |
| `levels`, `skills`, `indicators` | R C U D | R C U D (komunitasnya) | R | R |
| `students` | R C U | R C U | R U (hanya anak di kelasnya; kolom terbatas) | R (hanya anaknya) |
| `classes` | R C U D | R C U D | R (kelasnya) | R (kelas anaknya) |
| `enrollments` | R C U D | R C U D | R (kelasnya) | R (anaknya) |
| `sessions` | R C U D | R C U D | R C U (kelasnya) | R (kelas anaknya) |
| `attendances` | R C U D | R C U D | R C U (kelasnya) | R (anaknya) |
| `community_trainings` | R | R C U | R C U | R |
| `community_training_participants` | R | R U (komunitasnya) | R U (komunitasnya) | R C U (Rider sendiri; hanya RSVP) |
| `community_inventory`, `inventory_loans`, `community_borrowed_items` | â€“ | R C U D | R C U D | â€“ |
| `race_events` | â€“ | R C U D | R C U D | R |
| `invoices` | R C U D | R C U D | – | R (anaknya) |
| `assessment_results` | R C U D | R C U D | R C U D (anak di kelasnya; D hanya miliknya) | R (anaknya) |
| `coach_notes` | R C U D | R C U D | R C U D (anak di kelasnya; U dan D hanya miliknya) | R (anaknya, **hanya** `visible_to_parent = true`) |
| `exercises` | R C U D | R C U D | R C U D (komunitasnya) | R |
| `exercise_recommendations` | R C U D | R C U D | R C U D (anak di kelasnya; U dan D hanya miliknya) | R (anaknya) |

## Aturan khusus
- Menu sidebar dan navigasi HP hanya membantu menemukan halaman sesuai peran; aturan route, server action, dan RLS tetap menjadi pembatas akses sebenarnya.
- **Orang tua** tidak pernah melihat data anak lain, daftar Rider komunitas, tagihan anak lain, atau catatan dengan `visible_to_parent = false`.
- Orang tua dapat melihat semua undangan latihan komunitas, tetapi hanya melihat dan mengubah RSVP Rider yang tertaut ke akunnya. Admin/coach dapat melihat daftar peserta dan mengatur kategori lapangan serta kehadiran; nama peserta untuk roster coach hanya dibuka melalui fungsi database yang memeriksa peran dan komunitas.
- Data Rider tidak dihapus permanen. Admin dan Super Admin menonaktifkan Rider dengan `is_active = false`.
- **Orang tua tidak boleh mengubah** apa pun selain profilnya sendiri (MVP).
- `students.parent_user_id` hanya boleh menunjuk akun dengan peran `parent` pada komunitas yang sama.
- **Coach** hanya mengakses anak yang terdaftar di kelas yang dia ampu. (Asumsi, lihat bagian konfirmasi.)
- **Pendaftar komunitas baru:** pengguna yang membuat komunitas otomatis jadi `admin` komunitas itu, lewat fungsi database khusus (bukan insert langsung ke `memberships`).
- Jatah trial tersimpan di `community_trial_claims`. Tabel ini memakai RLS tanpa akses langsung pengguna; pembuatan komunitas dan pemeriksaan ketersediaan dilakukan melalui fungsi database.
- Pengunjung publik hanya membaca kolom tampilan paket aktif melalui `get_public_subscription_plans()`; tabel `subscription_plans` tetap tidak dapat dibaca langsung oleh `anon`.
- **Pelatih dan wali:** admin dapat menautkan akun yang sudah ada. Untuk akun baru, server mengirim undangan setelah memastikan pemanggil adalah admin komunitas dan komunitas masih bisa ditulis; peran pelatih ditambahkan di halaman Kelas, sedangkan peran wali ditambahkan sekaligus dengan hubungan ke Rider di formulir Rider. Pengguna membuat kata sandi sendiri dari tautan undangan.
- **Pengelolaan anggota:** admin dapat membaca anggota komunitas dan mencabut satu peran keanggotaannya. Pencabutan parent melepas tautan Rider; pencabutan coach melepas penugasan kelas. Pencabutan tidak menghapus akun Auth atau riwayat. Admin tidak dapat mencabut akses sendiri atau menghapus admin terakhir. Tautan aktivasi baru hanya dikirim untuk anggota coach/parent yang belum terverifikasi.
- **Tautan RacePushbike (nanti):** `students.racepushbike_rider_id` hanya boleh diisi atas persetujuan orang tua.
- Kolom sensitif (`communities.status`, `trial_ends_at`, `plan`) hanya bisa diubah Super Admin atau fungsi sistem.
- Arsip komunitas dilakukan melalui fungsi server yang memeriksa admin komunitas atau Super Admin. Pemulihan hanya dapat dilakukan Super Admin.
- Batas Rider dan pelatih diperiksa trigger database; perubahan paket diproses Super Admin melalui fungsi review dan konfirmasi manual.

## Tes wajib (checklist kebocoran antar komunitas)
Siapkan data uji: komunitas A dan B, masing-masing punya admin, coach, parent, anak, kelas, nilai, tagihan, catatan. Satu pengguna lagi jadi parent di A dan B.
1. Admin A tidak bisa membaca/mengubah satu baris pun milik B di semua tabel.
2. Coach A tidak bisa melihat anak di kelas coach lain pada komunitas yang sama.
3. Parent A hanya melihat anaknya sendiri; anak lain di A tidak terlihat.
4. Parent tidak melihat `coach_notes` dengan `visible_to_parent = false`.
5. Parent tidak bisa melihat tagihan anak lain; coach tidak bisa melihat tagihan sama sekali.
6. Komunitas `expired`: semua penulisan ditolak, pembacaan tetap boleh. `suspended`: hanya Super Admin yang bisa membaca.
7. Admin tidak bisa mengubah `status`, `trial_ends_at`, atau `plan` komunitasnya.
8. Pengguna anon tidak bisa membaca atau menulis apa pun.
9. Pengguna yang jadi parent di A dan B: data A dan B tidak tercampur di satu tampilan, dan hanya melihat anaknya masing-masing.
10. Template bisa dibaca semua, tapi hanya Super Admin yang bisa mengubahnya; menyalin template ke komunitas menghasilkan baris dengan `community_id` komunitas itu.
11. Mencoba menyisipkan baris anak dengan `community_id` berbeda dari induknya harus gagal.
12. Admin hanya dapat membaca/membuat/mengubah paket kurikulum di komunitasnya; level komunitas harus terhubung ke paket pada komunitas yang sama.

## Asumsi yang perlu dikonfirmasi
- Coach hanya melihat anak di kelasnya (bukan semua anak di klub).
- Admin boleh mengubah profil klub tapi tidak status langganan.
- Orang tua tidak bisa mengedit data anak sendiri di MVP (perubahan lewat admin).
