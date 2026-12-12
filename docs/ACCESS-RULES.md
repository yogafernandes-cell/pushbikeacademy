# ACCESS-RULES.md — Aturan Akses (RLS)

Dokumen ini dasar pembuatan policy RLS di migrasi 0002. Prinsip utama: **tolak dulu, izinkan seperlunya**. Tidak ada akses untuk pengguna yang belum login (anon).

Kode aksi: **R** = baca, **C** = tambah, **U** = ubah, **D** = hapus, **–** = tidak boleh.

## Peran
- **Super Admin:** ada di `platform_admins`. Akses penuh ke semua komunitas.
- **admin / coach / parent:** dari `memberships`, berlaku **per komunitas**. Satu pengguna bisa berbeda peran di komunitas berbeda.

## Fungsi bantu (dibuat di migrasi, dipakai semua policy)
- `is_platform_admin()`: apakah pengguna saat ini Super Admin.
- `is_member(community_id)` dan `has_role(community_id, role)`.
- `is_parent_of(student_id)`: ada hubungan `student_guardians` untuk pengguna saat ini dan pengguna masih anggota berperan `parent` di komunitas yang sama.
- `coaches_student(student_id)`: anak itu terdaftar di kelas yang diampu pengguna saat ini.
- `coaches_class(class_id)`: kelas ditugaskan ke Coach saat ini atau sesi kelas mencatatnya sebagai coach pengganti.
- `community_writable(community_id)`: komunitas `trial` hanya dapat ditulis sebelum `trial_ends_at`; komunitas `active` dapat ditulis jika `subscription_ends_at` NULL (komunitas aktif lama) atau belum lewat. Dipakai untuk semua operasi tulis.
- Komunitas dengan `archived_at` terisi tidak dapat dibaca atau ditulis anggotanya; Super Admin tetap dapat mengakses dan memulihkan.
- `link_community_member(community_id, email, role)`: admin komunitas menautkan akun yang sudah terdaftar sebagai `coach` atau `parent`; tidak dapat membuat Super Admin.
- `update_coach_member_details(community_id, coach_user_id, gender, origin_community_name)`: hanya admin komunitas yang masih bisa menulis dapat memperbarui gender profil coach dan komunitas asal pada keanggotaannya. Gender dapat dibaca mengikuti aturan baca profil anggota; komunitas asal hanya dapat dibaca melalui keanggotaan komunitasnya.
- `create_attendance_checkin_code(community_id, class_id)`: coach yang ditugaskan ke kelas atau admin komunitas membuat QR sesi hari ini; kode acak hanya dikembalikan sekali dan kedaluwarsa maksimal dua jam.
- `get_attendance_checkin_students(checkin_code)` dan `submit_attendance_checkin(checkin_code, student_id)`: wali yang sudah login hanya melihat Rider tertaut dan terdaftar di kelas sesi yang sama. Fungsi pencatatan memeriksa ulang kode, hubungan wali, pendaftaran kelas, tanggal sesi, dan status komunitas; wali tidak mendapat izin tulis langsung ke tabel absensi.
- `get_community_training_coaches(community_id)`: admin, Coach, dan wali yang menjadi anggota komunitas dapat melihat nama Coach komunitas untuk memilih atau mengenali penanggung jawab jadwal. Fungsi hanya mengembalikan ID dan nama Coach dalam komunitas yang dapat dibaca.
- QR latihan memakai `create_community_training_checkin_code(training_id)`, yang hanya dapat dipanggil admin atau Coach penanggung jawab saat jadwal berlangsung; jadwal lama tanpa penanggung jawab tetap dapat dikelola Coach komunitas. `get_community_training_checkin_students(checkin_code)` dan `submit_community_training_checkin(checkin_code, student_id)` hanya membuka Rider aktif yang RSVP ikut dan tertaut ke wali yang sedang masuk. Check-in QR otomatis menulis status Hadir; fungsi terjadwal mencatat Alpa untuk peserta yang belum scan dua jam setelah mulai. Tabel kode dan hasil QR tidak dapat diakses langsung; RSVP wali memakai `respond_to_community_training`, sedangkan hak tulis langsung peserta dibatasi ke `field_category`.
- Undangan akun baru hanya boleh diproses di server setelah memeriksa sesi admin komunitas dan status komunitas. Supabase service-role key hanya berada di environment server dan tidak boleh dikirim ke browser.
- Logo dikompres menjadi WebP lalu disimpan di bucket publik `community-logos`: URL gambar dapat dibaca publik, tetapi upload dan hapus file dibatasi melalui RLS Storage ke admin komunitas yang masih dapat menulis di komunitas tersebut. File harus berada di folder ID komunitasnya sendiri.
- Foto profil anak disimpan dalam bucket privat `child-photos` setelah dikompres ke WebP di browser. Unggah, ubah, dan hapus hanya diizinkan untuk pemilik profil; baca dibatasi ke pemilik, wali tertaut, serta admin/Coach komunitas terkait. `register_guardian_rider` memeriksa akun terverifikasi, nomor WhatsApp, publikasi pendaftaran komunitas, dan kepemilikan profil, lalu membuat membership, Rider, dan relasi wali secara atomik tanpa membuat pendaftaran/enrollment kelas. `register_guardian_rider_with_details` juga memvalidasi jenis kelamin, menyimpan catatan medis, dan menyalin nomor darurat dari profil wali yang sedang masuk dalam transaksi yang sama.
Fungsi `security definer` memakai `search_path` terkunci dan tidak boleh membocorkan data. `link_existing_parent_to_student` memakai hak pemanggil (`security invoker`) dan memanggil fungsi RPC yang memvalidasi admin serta komunitas.
- Persetujuan Super Admin untuk pendaftaran mandiri tidak menjadi syarat pemakaian klub Trial. Owner meminta approval melalui `request_public_registration_approval`; hanya permintaan eksplisit yang dapat ditinjau melalui `review_public_registration_request`. Setelah disetujui, owner membuka pendaftaran mandiri secara terpisah.

## Aturan global
1. **Mode baca-saja:** jika komunitas `expired` atau `suspended`, semua operasi C/U/D oleh admin, coach, dan parent **ditolak**. Baca tetap boleh (kecuali `suspended`: hanya Super Admin).
2. **Template (`community_id` NULL):** boleh dibaca semua pengguna login; C/U/D hanya Super Admin.
3. Pengguna hanya melihat baris dari komunitas yang dia anggotai.
4. Penulisan selalu mewajibkan `community_writable(community_id)`.

## Matriks per tabel

| Tabel | Super Admin | admin | coach | parent |
|---|---|---|---|---|
| `profiles` | R U | R (anggota komunitasnya) | R (miliknya sendiri) | R U (miliknya sendiri) |
| `push_subscriptions` | R C U D (perangkat akun sendiri) | R C U D (perangkat akun sendiri) | R C U D (perangkat akun sendiri) | R C U D (perangkat akun sendiri) |
| `push_notification_outbox`, `push_notification_deliveries` | – | – | – | – |
| `platform_admins` | R C D | – | – | – |
| `communities` | R C U D (hapus permanen hanya lewat RPC nama-terkonfirmasi; review pendaftaran wali lewat RPC) | R U (hanya nama, logo, settings; permintaan approval pendaftaran wali lewat RPC owner; arsip lewat fungsi khusus) | R | R |
| `storage.objects` (bucket `community-logos`) | – | C D (folder komunitas sendiri, saat komunitas dapat ditulis) | – | – |
| `memberships` | R C U D | R C U D (komunitasnya; tidak boleh membuat Super Admin) | R (miliknya) | R (miliknya) |
| `curricula` | R C U | R C U (komunitasnya) | R | R |
| `subscription_plans` | R | R | R | R |
| `subscription_plan_requests` | R U (melalui fungsi review) | R C (komunitasnya) | – | – |
| `levels`, `skills`, `indicators` | R C U D | R C U D (komunitasnya) | R | R |
| `students` | R C U | R C U | R U (hanya anak di kelasnya; kolom terbatas) | R (hanya anaknya) |
| `children` | R | R (Rider komunitasnya) | R (Rider di kelasnya) | R (profil sendiri dan Rider tertaut), U (profil sendiri) |
| `storage.objects` (bucket `child-photos`) | – | R (Rider komunitasnya) | R (Rider di kelasnya) | R C U D (foto profil sendiri; baca juga foto Rider tertaut) |
| `student_guardians` | R C U D | R C U D (komunitasnya) | â€“ | R (hanya relasi akun sendiri) |
| `classes` | R C U D | R C U D | R (kelasnya) | R (kelas anaknya) |
| `enrollments` | R C U D | R C U D | R (kelasnya) | R (anaknya) |
| `sessions` | R C U D | R C U D | R C U (kelasnya) | R (kelas anaknya) |
| `attendances` | R C U D | R C U D | R C U (kelasnya atau sesi pengganti yang ditetapkan) | R (anaknya), C (hanya lewat check-in QR) |
| `community_trainings` | R | R C U | R C U (jadwal yang ditugaskan; jadwal lama tanpa Coach tetap terlihat) | R |
| `community_training_participants` | R | R U (`field_category` saja; roster lewat RPC) | R U (`field_category` pada jadwal yang ditugaskan; absensi lewat QR) | R (Rider sendiri; RSVP melalui RPC) |
| `community_training_checkin_codes`, `community_training_checkins` | – | – (fungsi/RPC terkontrol) | – (fungsi/RPC terkontrol) | – (fungsi/RPC terkontrol) |
| `coaching_clinics`, `coaching_clinic_guest_coaches` | â€“ | R C U (klinik komunitas penyelenggara) | â€“ | R (klinik terbit; akun wali dapat melihat tautan lintas komunitas) |
| `coaching_clinic_registrations` | â€“ | R (klinik host) | â€“ | R C U (profil anak milik sendiri; pendaftaran/batal melalui RPC) |
| `coaching_clinic_results` | â€“ | R C U (host); R (komunitas tujuan bila wali memberi izin) | R C U (clinic yang menugaskannya) | R (hasil anak sendiri) |
| `coaching_clinic_materials`, `coaching_clinic_indicators` | â€“ | R C U (host) | R C U (clinic yang menugaskannya, sebelum nilai pertama) | â€“ |
| `coaching_clinic_indicator_results` | â€“ | R C U (host); R (komunitas tujuan bila wali memberi izin) | R C U (clinic yang menugaskannya) | R (hasil anak sendiri) |
| `coaching_clinic_report_shares` | â€“ | â€“ | â€“ | R C U (izin milik sendiri melalui RPC) |
| `community_inventory`, `inventory_loans`, `community_borrowed_items` | â€“ | R C U D | R C U D | â€“ |
| `race_events` | â€“ | R C U D | R C U D | R |
| `invoices` | R C U D | R C U D | – | R (anaknya) |
| `invoice_payments` | – | R C (komunitasnya; C melalui RPC) | – | R C (tagihan anak sendiri; C melalui RPC) |
| `storage.objects` (bucket `invoice-proofs`) | R | R D (baca saat komunitas dapat dibaca; hapus saat dapat ditulis) | – | R C D (tagihan anak sendiri; tambah/hapus saat komunitas dapat ditulis) |
| `cash_transactions` | – | R C U D (admin komunitas; perubahan langsung hanya untuk transaksi manual; transaksi invoice dikelola melalui RPC) | – | – |
| `storage.objects` (bucket `cash-receipts`) | – | R C D (admin komunitas; tulis saat komunitas aktif) | – | – |
| `assessment_results` | R C U D | R C U D | R C U D (anak di kelasnya; D hanya miliknya) | R (anaknya) |
| `coach_notes` | R C U D | R C U D | R C U D (anak di kelasnya; U dan D hanya miliknya) | R (anaknya, **hanya** `visible_to_parent = true`) |
| `exercises` | R C U D | R C U D | R C U D (komunitasnya) | R |
| `exercise_recommendations` | R C U D | R C U D | R C U D (anak di kelasnya; U dan D hanya miliknya) | R (anaknya) |

## Aturan khusus
- Menu sidebar dan navigasi HP hanya membantu menemukan halaman sesuai peran; aturan route, server action, dan RLS tetap menjadi pembatas akses sebenarnya.
- **Orang tua** hanya melihat Rider yang terhubung melalui `student_guardians`; akses tidak berasal dari sekadar mengetahui ID Rider. Mereka tidak melihat daftar Rider komunitas, tagihan anak lain, atau catatan dengan `visible_to_parent = false`.
- Profil anggota lain hanya dapat dibaca admin dan coach yang berbagi komunitas dengannya; wali hanya dapat membaca profil akunnya sendiri. `student_guardians` tetap menampilkan hanya relasi wali yang sedang masuk, dan perubahan relasi admin ditolak saat komunitas hanya-baca.
- Bukti invoice disimpan privat. Admin hanya dapat membacanya selama komunitas masih dapat dibaca; penghapusan admin dan tambah/hapus bukti oleh wali mensyaratkan komunitas masih dapat ditulis. Tautan file privat yang diterbitkan aplikasi berlaku 15 menit.
- Bukti cicilan memakai folder komunitas/invoice yang sama dengan bukti invoice lama. Wali hanya dapat mengirim pembayaran untuk Rider tertaut; `submit_invoice_payment`, `confirm_invoice_payment`, `reject_invoice_payment`, dan `record_invoice_payment` memeriksa peran, komunitas, status invoice, saldo, dan integritas ledger. Tabel cicilan mengaktifkan RLS; perubahan status hanya melalui RPC.
- Transaksi kas yang terkait invoice tidak dapat diedit atau dihapus langsung. Koreksi status invoice menggunakan `set_invoice_status` agar catatan pembayaran dan Buku Kas tetap sinkron. Baris lama yang akun kasnya tidak diketahui tetap NULL, bukan diklasifikasikan otomatis.
- Coach hanya dapat membaca dan mengubah data Rider yang terdaftar di kelas yang ditugaskan kepadanya atau sesi yang mencatatnya sebagai coach pengganti. Hanya admin yang dapat mengelola struktur kurikulum dan membaca direktori profil anggota.
- Orang tua dapat melihat semua undangan latihan komunitas, tetapi hanya melihat dan mengubah RSVP Rider yang tertaut ke akunnya. Check-in QR hanya mengizinkan wali yang masuk mencatat Hadir bagi Rider aktif miliknya yang RSVP ikut. Admin/coach melihat roster melalui RPC dan hanya mengatur kategori lapangan; status Hadir berasal dari scan dan Alpa berasal dari proses terjadwal setelah dua jam. Wali tidak memiliki izin tulis langsung untuk kehadiran.
- Setiap jadwal baru memiliki satu Coach penanggung jawab dari komunitasnya. Coach hanya mengelola jadwal dan roster yang ditugaskan kepadanya; admin dapat memilih atau mengganti Coach. Wali dapat melihat nama Coach yang ditugaskan. Jadwal lama tanpa penugasan tetap terlihat bagi semua Coach sampai admin menetapkannya.
- Coaching Clinic lintas komunitas berbeda dari jadwal latihan komunitas. Admin host menerbitkan klinik dan mencatat coach tamu sebagai nama/keahlian, bukan akun anggota. Wali login memilih profil anak miliknya untuk mendaftar; kapasitas penuh menempatkan Rider di daftar tunggu dan pembatalan mempromosikan antrean terlama. Materi dan rubrik khusus clinic dapat dikelola admin host atau coach tamu Google yang aktif ditugaskan ke klinik tersebut, lalu terkunci setelah nilai pertama disimpan.
- Admin komunitas host dan coach tamu yang aktif ditugaskan dapat mengelola materi/rubrik klinik; izin coach tamu hanya berlaku untuk clinic yang ditugaskan dan hilang jika akses dicabut. Setelah penilaian indikator pertama tersimpan, rubrik dikunci. Admin host dan akun Google coach tamu yang email terverifikasinya cocok dengan penugasan dapat melihat roster clinic, mencatat kehadiran, memberi nilai rubrik, dan mengisi laporan. Coach tamu hanya dapat mengakses clinic yang menugaskannya melalui RPC khusus; akun itu tidak ditambahkan ke `memberships` dan tidak dapat mengakses fitur komunitas lain. Email undangan dan aktivasi dikirim melalui Supabase Auth; sistem hanya mengirim ulang setelah admin host meminta. Pengiriman ke alamat di luar tim proyek memerlukan SMTP/email provider hosted yang dikonfigurasi. Host dan coach tamu hanya menerima nama serta usia turunan Rider, bukan tanggal lahir atau catatan kesehatan. Wali yang memiliki profil anak mengonfirmasi sendiri tautan ke Rider komunitas asal yang sudah ditautkan ke akun wali melalui `student_guardians`.
- Materi, indikator, pilihan nilai, dan hasil rubrik klinik tetap terpisah dari kurikulum komunitas serta `assessment_results`. Wali memberi atau mencabut izin berbagi laporan dan nilai indikator untuk satu klinik dan satu komunitas; admin/coach komunitas tujuan dapat melihatnya hanya pada Rider yang masih ditautkan ke profil anak yang sama. Semua tabel klinik mengaktifkan RLS, hak akses tabel langsung dicabut, dan operasi memakai RPC yang memvalidasi akun, tenant, serta izin.
- Check-in QR untuk absensi kelas hanya menerima sesi tanggal hari ini. Kode lama dicabut ketika QR baru dibuat untuk sesi yang sama; foto QR tetap memerlukan login wali dan hanya mengizinkan Rider tertaut yang terdaftar di kelas.
- Data Rider tidak dihapus permanen. Admin dan Super Admin menonaktifkan Rider dengan `is_active = false`.
- Orang tua tidak dapat mengubah data operasional komunitas. Pengecualian khusus Coaching Clinic: mereka dapat mendaftar/membatalkan profil anak miliknya, mengonfirmasi tautan ke Rider yang sudah mengundang mereka, serta memberi/mencabut izin berbagi laporan klinik melalui RPC.
- Relasi `student_guardians` hanya boleh menghubungkan Rider dengan akun berperan `parent` pada komunitas yang sama. `students.parent_user_id` dipertahankan sebagai tautan utama lama; RLS memakai `student_guardians`.
- **Coach** hanya mengakses anak yang terdaftar di kelas yang dia ampu. (Asumsi, lihat bagian konfirmasi.)
- **Pendaftar komunitas baru:** pengguna yang membuat komunitas mandiri otomatis jadi `admin` lewat fungsi database khusus. Saat Super Admin membuat klub, fungsi `create_platform_community` hanya mengizinkan Super Admin dan menambahkan email admin yang ditunjuk sebagai admin pertama; akun Super Admin tidak ditambahkan ke `memberships`.
- Jatah trial tersimpan di `community_trial_claims`. Tabel ini memakai RLS tanpa akses langsung pengguna; pembuatan komunitas dan pemeriksaan ketersediaan dilakukan melalui fungsi database.
- Pengunjung publik hanya membaca kolom tampilan paket aktif melalui `get_public_subscription_plans()`; tabel `subscription_plans` tetap tidak dapat dibaca langsung oleh `anon`.
- **Autentikasi akun:** pengguna membuat akun dan masuk melalui Google OAuth. Data identitas tetap dikelola Supabase Auth dan profil/peran komunitas tetap berada di database aplikasi.
- Langganan push terikat ke `auth.uid()` dan dikelola pengguna pada perangkatnya sendiri. Antrean dan hasil pengiriman hanya dapat diakses server dispatch dengan service-role; service-role tidak pernah dikirim ke browser. Penerima dijabarkan melalui relasi wali–Rider dan membership `parent` dalam komunitas yang sama.
- **Pelatih dan wali:** admin dapat menautkan akun Google yang sudah ada. Untuk akun baru, server mengirim undangan setelah memastikan pemanggil adalah admin komunitas dan komunitas masih bisa ditulis; peran pelatih ditambahkan di halaman Anggota, sedangkan wali ditambahkan bersama hubungan ke Rider di formulir Rider. Satu Rider dapat punya beberapa wali dan satu wali dapat terhubung ke beberapa Rider. Penugasan pelatih ke kelas tetap dikelola di halaman Kelas. Penerima mengonfirmasi undangan email lalu masuk dengan Google memakai alamat email yang sama.
- Penambahan role `parent` dan hubungan wali–Rider dilakukan atomik lewat `link_existing_parent_to_student`; kegagalan menautkan Rider tidak meninggalkan membership baru yang terpisah.
- Status undangan wali tersimpan per pasangan wali–Rider; status diterima ditentukan dari konfirmasi email Auth. Undangan yang belum dikonfirmasi dapat dikirim ulang. Tautan WhatsApp membuka halaman masuk Google dengan tujuan progres Rider.
- **Pengelolaan anggota:** admin dapat membaca anggota komunitas dan mencabut satu peran keanggotaannya. Pencabutan parent melepas tautan Rider; pencabutan coach melepas penugasan kelas. Pencabutan tidak menghapus akun Auth atau riwayat. Admin tidak dapat mencabut akses sendiri atau menghapus admin terakhir. Tautan aktivasi baru hanya dikirim untuk anggota coach/parent yang belum terverifikasi.
- **Tautan RacePushbike (nanti):** `students.racepushbike_rider_id` hanya boleh diisi atas persetujuan orang tua.
- Kolom sensitif (`communities.status`, `trial_ends_at`, `plan`) hanya bisa diubah Super Admin atau fungsi sistem.
- Arsip komunitas dilakukan melalui fungsi server yang memeriksa admin komunitas atau Super Admin. Pemulihan hanya dapat dilakukan Super Admin.
- Penghapusan permanen komunitas hanya lewat `delete_community(community_id, expected_name)`, yang memeriksa Super Admin dan kecocokan nama di database, mempertahankan audit event serta klaim trial, dan menghapus data tenant. File Storage dibersihkan server-side sebelum pemanggilan RPC penghapusan permanen; akses ini tidak memakai client browser.
- Semua admin komunitas dapat membaca dan mengelola Buku Kas serta bukti transaksi kas. Pengaturan komunitas dan langganan tetap khusus owner.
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
13. Coach hanya dapat membuat kode QR untuk kelas yang ditugaskan padanya; admin komunitas dapat membuat kode untuk kelas komunitasnya. Kode baru mencabut kode sesi sebelumnya dan kedaluwarsa maksimal dua jam.
14. Wali dengan QR aktif hanya dapat melihat dan mencatat hadir untuk Rider aktif yang tertaut ke akunnya dan terdaftar di kelas sesi itu. Wali lain, Rider yang tidak tertaut, kelas lain, tanggal lain, atau komunitas hanya-baca tidak dapat melakukan check-in.

## Asumsi yang perlu dikonfirmasi
- Coach hanya melihat anak di kelasnya (bukan semua anak di klub).
- Admin boleh mengubah profil klub tapi tidak status langganan.
- Orang tua tidak bisa mengedit data anak sendiri di MVP (perubahan lewat admin).
