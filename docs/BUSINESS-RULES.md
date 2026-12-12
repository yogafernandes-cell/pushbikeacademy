# BUSINESS-RULES.md — Aturan Bisnis

Aturan di sini tidak kelihatan dari skema database tapi wajib diikuti. Bagian bertanda **(asumsi)** perlu dikonfirmasi pemilik produk.

## 1. Komunitas, trial, dan langganan
1. Komunitas baru dibuat dengan `status = trial`, `trial_started_at = sekarang`, `trial_ends_at = +30 hari`.
2. Pengguna yang membuat komunitas mandiri otomatis menjadi `admin` komunitas itu. Jika Super Admin menambahkan klub dari panel platform, email admin klub yang ditunjuk menerima undangan dan menjadi admin pertama; Super Admin tidak menjadi anggota/owner klub.
3. Setelah `trial_ends_at` lewat dan belum berlangganan, status menjadi `expired`: **mode baca-saja**. Data tidak dihapus.
4. Super Admin dapat: memperpanjang trial, mengubah status ke `active` (setelah konfirmasi pembayaran manual), atau `suspended`.
5. Komunitas aktif lama dengan `subscription_ends_at = NULL` tidak punya batas waktu sampai tanggal langganan dicatat. Paket baru dapat diminta untuk 1, 3, 6, atau 12 bulan; total dihitung dari harga bulanan dikali durasi tanpa diskon durasi.
6. Setelah pembayaran dikonfirmasi Super Admin, masa aktif paket bertambah dari tanggal akhir langganan yang masih berlaku atau dari waktu persetujuan jika sudah kedaluwarsa. Setelah tanggal akhir terlewati, komunitas tetap dapat dibaca tetapi seluruh penulisan anggota ditolak hingga paket diperpanjang.
7. Pengingat trial H-7, H-3, H-1 kepada admin komunitas: ditunda setelah MVP. Sementara itu, tampilkan **banner sisa hari trial** di aplikasi.
8. Perpanjangan dari `expired` ke `trial` atau `active` memulihkan akses tulis seketika.
9. Paket awal: `trial` tanpa batas Rider/pelatih; `komunitas` maksimal 50 Rider aktif dan 5 pelatih; `akademi` maksimal 200 Rider aktif dan 20 pelatih.
   - **Harga per komunitas per bulan** (bukan per anak):
     - `trial`: **Rp 0** (30 hari gratis)
     - `komunitas`: **Rp 99.000/bulan** (harga promo) — harga normal Rp 149.000/bulan
     - `akademi`: **Rp 249.000/bulan** (harga promo) — harga normal Rp 349.000/bulan
   - Harga promo berlaku saat ini; harga normal berlaku setelah promo berakhir.
   - Kolom database: `subscription_plans.monthly_price_idr` (harga aktif/promo) dan `subscription_plans.regular_monthly_price_idr` (harga normal, dicoret di UI).
   - Konfirmasi pembayaran manual oleh Super Admin. Tidak ada pembayaran otomatis di MVP.
   - Landing membaca harga dan batas paket aktif dari `subscription_plans`; harga tidak disalin sebagai angka tetap di kode landing.
10. Admin komunitas mengajukan paket dan durasi. Super Admin mengonfirmasi pembayaran manual sebelum permintaan disetujui dan paket menjadi aktif; aktivasi manual dari panel Super Admin juga harus memilih durasi. Tidak ada pembayaran otomatis. Paket yang sama boleh diminta untuk memperpanjang langganan.
11. Paket dengan batas lebih rendah hanya dapat diaktifkan jika jumlah Rider aktif dan pelatih tidak melewati batasnya.
12. Komunitas yang diarsipkan tidak dapat diakses anggotanya, tetapi semua data disimpan dan Super Admin dapat memulihkannya. Super Admin juga dapat menghapus komunitas secara permanen setelah mengetik nama yang persis; ini menghapus data operasional, file klub, dan catatan pembayaran paket komunitas. Akun login wali/admin dan profil anak yang dimiliki wali tetap ada. Audit penghapusan dan klaim trial tetap dipertahankan. Tindakan ini tidak dapat dibatalkan.
13. Setiap akun hanya mendapat satu kali trial gratis untuk membuat satu komunitas. Jatah tetap terpakai setelah trial berakhir, komunitas diarsipkan, atau paketnya ditingkatkan.
14. Klub yang dibuat Super Admin tetap mendapat trial 30 hari, tetapi tidak memakai `community_trial_claims` milik Super Admin.
15. Tombol paket berbayar pada landing menyimpan pilihan `komunitas` atau `akademi` melewati daftar/masuk. Jika akun punya satu komunitas yang owner-nya, langsung buka halaman Langganan dengan pilihan itu terpilih; jika punya beberapa, minta akun memilih komunitas. Jika belum punya komunitas, buat komunitas Trial terlebih dahulu selama jatah trial tersedia, lalu lanjutkan ke pengajuan paket. Admin yang bukan owner meminta owner komunitas mengajukan paket. Paket tetap menunggu konfirmasi pembayaran manual Super Admin.
16. Komunitas Trial dapat langsung dipakai dan dikelola adminnya tanpa persetujuan platform. Pendaftaran mandiri wali terpisah: owner mengirim pengajuan dari Pendaftaran Masuk, Super Admin menyetujui atau menolak, lalu owner membuka pendaftaran setelah disetujui. Penolakan dapat diajukan ulang. Beranda Super Admin hanya menampilkan pengajuan yang masih menunggu; klub yang belum meminta persetujuan tidak masuk antrean.

## 2. Peran dan keanggotaan
**Autentikasi akun:** seluruh pengguna membuat akun dan masuk melalui Google OAuth. Tautan undangan email mengonfirmasi undangan, lalu mengarahkan penerima untuk masuk dengan akun Google yang memakai alamat email yang sama. Aplikasi tidak menyediakan login atau pembuatan akun dengan kata sandi.

1. Satu akun boleh punya peran berbeda di komunitas berbeda, dan lebih dari satu peran di satu komunitas (misal coach sekaligus parent).
2. Orang tua dapat memiliki beberapa anak dan bergabung ke beberapa komunitas.
3. Anak tidak punya akun login; semua akses lewat akun orang tua.
4. Admin dapat menautkan akun Google wali yang sudah ada atau mengundang wali baru saat membuat Rider. Admin dapat menautkan atau mengundang pelatih dari halaman Anggota, lalu mencatat gender opsional dan nama komunitas asal secara bebas pada keanggotaan coach itu. Penulisan komunitas asal hanya mengubah keanggotaan di komunitas yang sedang dibuka. Penerima undangan mengonfirmasi email, lalu masuk dengan Google menggunakan alamat yang sama. Tautan aktivasi yang kedaluwarsa dapat dikirim ulang untuk akun yang belum terverifikasi.
5. Admin dapat mencabut peran anggota di komunitas. Pencabutan wali melepas tautan ke Rider; pencabutan pelatih melepas penugasan kelas. Akun Auth dan riwayat tetap tersimpan. Admin tidak dapat mencabut perannya sendiri atau menghapus admin terakhir komunitas.
6. Orang tua perlu akun Google terverifikasi dan nomor WhatsApp sebelum mendaftar. Tautan admin membuka pendaftaran Rider ke komunitas; Rider langsung aktif tanpa persetujuan satu per satu. Admin menentukan kelas dan memasukkan Rider ke roster kelas.
7. **Alur utama Rider baru:** wali masuk dengan Google dan mengisi nomor WhatsApp, lalu memilih profil anak yang sudah ada atau membuat profil baru. Wali wajib memilih jenis kelamin laki-laki atau perempuan; catatan medis bersifat opsional. Rider baru memakai nomor WhatsApp wali sebagai nomor kontak darurat. Pendaftaran mandiri membuat Rider di komunitas tanpa membuat enrollment kelas. Admin menentukan kelas melalui roster. Satu profil global hanya membuat satu Rider per komunitas, dan RPC pendaftaran dapat diulang tanpa membuat duplikat.
8. Foto Rider bersifat opsional, dikompres ke WebP di browser, dan disimpan privat pada profil anak global. Foto hanya dapat dibaca pemilik profil, wali yang tertaut, serta admin/Coach pada komunitas yang menautkan Rider.
9. Panggilan Rider bersifat opsional dan disimpan per Rider per komunitas. Jika tidak diisi, aplikasi menampilkan nama lengkap.
10. **Tambah Rider manual oleh admin** hanya untuk data lama atau membantu wali yang terkendala. Admin memeriksa Pendaftaran Masuk lebih dulu agar tidak membuat data ganda, lalu menautkan akun wali yang ada atau mengundang wali. Jenis kelamin wajib dipilih sebagai laki-laki atau perempuan. Saat membuat Rider, jika wali utama yang dipilih memiliki nomor terdaftar, nomor itu menjadi kontak darurat; admin dapat mengisi nomor manual jika tidak tersedia. Nomor kontak Rider lama tidak ditimpa otomatis saat diedit. Tanpa wali tertaut, data Rider tidak terlihat dari akun wali. Coach tidak membuat Rider; Rider tidak memiliki akun login sendiri.
11. Setelah login, akun dengan beberapa konteks akses memilih Super Admin, Admin, Coach, atau Orang tua/Wali beserta komunitasnya. Akun dengan satu konteks langsung diarahkan ke halaman awal konteks tersebut. Pilihan ini tidak mengubah role atau hak akses.

### Pendaftaran kelas dan Free Trial
Pendaftaran mandiri kelas/Free Trial tidak digunakan dalam alur Rider baru; admin menentukan dan mengatur kelas melalui roster. Aturan status berikut tetap berlaku untuk pendaftaran yang sudah tercatat.
1. Jenis pendaftaran (`regular` atau `trial`) ditetapkan saat permintaan dibuat dan tidak dapat diubah sesudahnya.
2. Pendaftaran `trial` tidak meminta pembayaran, meskipun kelas reguler memiliki biaya.
3. Trial yang mendapat kapasitas masuk ke verifikasi admin; trial saat kelas penuh masuk daftar tunggu. Saat dipromosikan, trial tetap tidak meminta pembayaran.
4. Pendaftaran reguler berbayar menunggu pembayaran; setelah wali mengirim bukti, pendaftaran masuk verifikasi admin. Admin hanya menyetujui status `pending_verification`.
5. Pendaftaran reguler gratis langsung aktif jika kapasitas tersedia. Kelas penuh menempatkan pendaftaran pada daftar tunggu.

## 3. Kurikulum
1. Struktur: Level → Skill → Indikator. Semua diatur admin komunitas.
2. **Template bawaan** dikelola Super Admin. Saat klub memilih template, sistem **menyalin** level, skill, dan indikatornya ke komunitas itu. Perubahan template sesudahnya tidak memengaruhi salinan klub.
   - Saat ini satu level platform dan seluruh skill serta indikator turunannya dihitung sebagai satu template. Admin menyalin template itu ke paket kurikulum komunitasnya; template platform tidak mengelompokkan beberapa level dalam satu pilihan.
   - Admin komunitas dapat membuat satu paket kurikulum kosong bernama sendiri, lalu menyusun level, skill, dan indikator tanpa memakai template. Template hanya opsi untuk menyalin level ke paket itu.
3. Admin dapat menduplikasi level beserta skill dan indikator aktif, skill beserta indikator aktif, atau satu indikator. Hasil salinan tidak membawa riwayat penilaian.
4. **Penguncian:** jika sebuah indikator sudah punya hasil penilaian, kolom `type`, `unit`, dan `direction` **tidak boleh diubah** (ubah nama dan target masih boleh, dengan peringatan bahwa status lama akan dihitung ulang). Untuk perubahan besar, buat indikator baru dan arsipkan yang lama.
5. Indikator yang sudah punya hasil tidak boleh dihapus permanen. Gunakan `is_archived = true`; riwayat tetap tampil, indikator tidak menerima penilaian baru, dan indikator arsip tidak dihitung untuk progres level.

## 4. Indikator dan penilaian
1. Tipe: `score`, `checklist`, `rubric`, `measured` (lihat `DATABASE.md`).
2. **Arah bagus** ditentukan `indicators.direction`, bukan satuannya. Contoh: sprint jarak dan push di roller (waktu) sama-sama `higher_better`.
3. Nilai terbaru suatu indikator = hasil dengan `assessed_at` paling baru untuk anak itu.
4. **Status indikator** (dihitung, tidak disimpan):
   - **Tercapai:** nilai terbaru memenuhi target. `higher_better`: nilai ≥ target. `lower_better`: nilai ≤ target. Checklist: nilai 1. Rubrik: nomor tahap ≥ target.
   - **Hampir:** belum tercapai tapi sudah mencapai ≥ 80% dari target (`higher_better`) atau ≤ 125% dari target (`lower_better`). **(asumsi: ambang 80% bisa diatur per komunitas nanti)**
   - **Belum:** sisanya, termasuk belum pernah dinilai.
5. **Rekor pribadi (PR):** nilai terbaik anak per indikator mengikuti arahnya (nilai tertinggi untuk `higher_better`, terendah untuk `lower_better`). Saat nilai baru memecahkan rekor, tampilkan penanda "Rekor baru!".
6. Koreksi: pelatih dapat mengubah atau menghapus penilaian yang dia buat; admin dapat mengubah semua. Perubahan memengaruhi perhitungan status dan rekor.
7. Satu pertemuan boleh menghasilkan beberapa nilai untuk indikator yang sama (misal beberapa percobaan sprint); semuanya disimpan, dan yang terbaru jadi nilai terbaru.

## 5. Level anak
1. `students.current_level_id` adalah level anak saat ini.
2. **Progres menuju level berikutnya** = jumlah indikator aktif **tercapai** di level saat ini ÷ jumlah semua indikator aktif di level itu. Indikator arsip tidak dihitung.
3. `pass_rule` default `all_indicators`: semua indikator aktif harus tercapai. Aturan lain (misal persentase minimal, atau kehadiran minimal) menyusul sebagai opsi.
4. **Kenaikan level tidak otomatis.** Sistem hanya menampilkan "memenuhi syarat naik level"; pelatih atau admin yang mengonfirmasi, lalu `current_level_id` berpindah ke level dengan `sort_order` berikutnya. **(asumsi)**
5. Setelah naik level, indikator level sebelumnya tetap tersimpan sebagai riwayat.

## 6. Absensi
1. Pelatih membuat/membuka pertemuan (`sessions`) untuk kelasnya pada suatu tanggal, lalu menandai tiap anak: `present`, `excused`, `sick`, `absent`.
2. Anak yang belum ditandai dianggap **belum dicatat**, bukan alpa.
3. **Persentase kehadiran** = `present` ÷ (semua pertemuan yang tercatat untuk anak itu). Izin dan sakit tidak dihitung hadir. **(asumsi: izin/sakit tetap dihitung sebagai pertemuan)**
4. Kelompok kelas yang tidak dipakai dapat dinonaktifkan dengan `classes.is_active = false`. Ini menyembunyikan kelompok dari daftar aktif; data Rider, enrollment, dan riwayat tidak dihapus. Kelompok dapat diaktifkan kembali.

### Latihan komunitas
1. Admin atau coach membuat latihan satu kali dengan tanggal/waktu WIB, lokasi, dan informasi untuk wali. Latihan terbuka untuk wali dan Rider dalam komunitas tersebut, tanpa bergantung pada enrollment kelas tetap.
2. Wali dapat menjawab `Ikut` atau `Tidak ikut` untuk Rider yang ditautkan ke akunnya. Jawaban dapat diubah sampai waktu mulai; Rider nonaktif tidak dapat mendaftar.
3. Saat latihan berlangsung, admin atau Coach penanggung jawab menampilkan QR yang berlaku sampai dua jam setelah waktu mulai. Wali yang masuk, memiliki hubungan guardian dengan Rider, dan sudah RSVP `attending` dapat scan untuk mencatat `present`; satu scan hanya berlaku untuk Rider milik akun wali tersebut. QR tidak menerima check-in untuk Rider yang tidak RSVP ikut atau setelah masa berlaku habis.
4. Dua jam setelah jadwal mulai, proses terjadwal mencatat `absent` untuk setiap Rider yang RSVP `attending` tetapi belum scan. Latihan yang dibatalkan tidak menerima check-in dan tidak menghasilkan Alpa otomatis. Label `absent` ditampilkan sebagai **Alpa**.
5. Admin/coach menetapkan kategori lapangan bebas per sesi, tetapi kehadiran tidak lagi ditandai satu per satu. Daftar peserta menampilkan jumlah RSVP ikut, yang sudah hadir, yang belum scan, serta status hasil akhirnya.
6. Setelah waktu mulai lewat, sesi berpindah dari daftar mendatang ke riwayat secara otomatis. Detail sesi lampau tidak dapat diubah atau dihapus. Sesi mendatang dapat dibatalkan dengan mempertahankan RSVP.
7. Undangan dapat dibagikan secara manual ke WhatsApp. Tidak ada pesan WhatsApp otomatis.
8. Admin memilih satu Coach aktif dari komunitas sebagai penanggung jawab setiap jadwal baru dan dapat mengganti penugasan pada jadwal mendatang. Coach yang membuat jadwal otomatis menjadi penanggung jawabnya sendiri. Coach hanya dapat melihat dan mengelola jadwal serta roster yang ditugaskan kepadanya; wali dapat melihat nama Coach pada jadwal. Jadwal lama yang belum memiliki Coach tetap terlihat oleh seluruh Coach sampai admin menugaskannya.

### Pemberitahuan push
1. Wali yang tertaut ke Rider aktif dan memiliki role `parent` menerima push saat jadwal latihan dibuat, diubah, atau dibatalkan. Pengingat dikirim satu jam sebelum jadwal kepada semua wali terkait, tanpa bergantung pada RSVP.
2. Wali menerima push saat tagihan baru dibuat untuk Rider tertaut dan saat pengajuan pembayaran disetujui atau ditolak.
3. Push dikirim hanya ke perangkat yang sudah mengaktifkan izin. Pengaturan berlaku per perangkat; pengguna dapat menonaktifkannya tanpa mengubah akses akun.
4. Push membuka halaman jadwal atau iuran yang sesuai. WhatsApp tetap manual dan tidak digunakan untuk pengiriman notifikasi.
5. Push pada iPhone/iPad memerlukan iOS/iPadOS 16.4 atau lebih baru dan aplikasi sudah ditambahkan ke Layar Utama.

### Coaching Clinic lintas komunitas
1. Admin komunitas penyelenggara menerbitkan clinic berisi judul, waktu, lokasi, kapasitas opsional, batas daftar opsional, dan coach tamu beserta email Google-nya. Admin atau coach tamu aktif yang ditugaskan dapat membuat materi, indikator pengamatan, petunjuk penilaian, dan 2–5 label tingkat nilai untuk setiap indikator, hanya untuk clinic itu. Rubrik tersebut milik clinic dan tidak mengubah paket kurikulum komunitas. Coach masuk dengan Google memakai alamat yang didaftarkan. Sistem mencocokkan email terverifikasi dan memberi akses hanya pada clinic yang menugaskannya. Coach tidak menjadi anggota komunitas penyelenggara. Email undangan dikirim melalui Supabase Auth sehingga butuh SMTP/email provider yang aktif untuk alamat di luar anggota tim proyek.
2. Wali masuk dengan Google, memilih profil anak global miliknya, lalu mendaftar melalui tautan clinic. Kapasitas penuh menempatkan Rider di daftar tunggu; pembatalan pendaftar terdaftar mempromosikan peserta tunggu paling lama.
3. Admin penyelenggara atau coach tamu yang ditugaskan melihat roster seperlunya (nama dan usia turunan), mencatat hadir/tidak hadir, memberi nilai setiap indikator dengan pilihan rubrik clinic, dan menambahkan catatan. Mereka juga dapat mengisi ringkasan, kekuatan, fokus latihan, serta saran latihan rumah. Admin atau coach yang ditugaskan dapat mengubah rubrik sebelum nilai indikator pertama disimpan; setelah itu rubrik dikunci agar hasil peserta tetap konsisten. Coach tamu hanya dapat membuka clinic yang menugaskannya; tanggal lahir dan catatan kesehatan tidak dibagikan. Admin dapat mengirim ulang email/menyalin teks undangan, mengaktifkan kembali akses, atau mencabut akses clinic.
4. Setelah komunitas asal mengundang akun wali itu ke Rider, wali secara manual memilih profil anak yang cocok untuk menautkan identitas Rider. Sistem tidak mencocokkan otomatis hanya dari nama atau tanggal lahir.
5. Wali secara terpisah memilih apakah laporan dan nilai indikator setiap clinic boleh dibaca admin/coach komunitas asal. Izin dapat dicabut. Komunitas asal hanya menerima data yang dibagikan dan tautan Rider harus masih mengarah ke profil anak yang sama.
6. Hasil Coaching Clinic bukan `assessment_results`, tidak memakai indikator kurikulum komunitas, dan tidak mengubah level Rider. Materi, indikator, rubrik, dan hasil tersimpan sebagai riwayat klinik terpisah.

## 7. Iuran
1. Admin membuat tagihan per anak (judul, jumlah dalam rupiah, jatuh tempo).
2. Pembayaran dapat dicatat bertahap. Wali mengirim nominal, akun kas, dan bukti; baris tetap `pending` sampai admin mengonfirmasi atau menolaknya.
3. Admin dapat mencatat pembayaran langsung atau mengonfirmasi cicilan. Setiap pembayaran terkonfirmasi membuat satu pemasukan Buku Kas dan dihitung terhadap saldo invoice. Status `paid` hanya tercapai saat total pembayaran terkonfirmasi mencapai jumlah tagihan; pembayaran parsial ditampilkan sebagai status hasil perhitungan.
4. Status invoice yang disimpan tetap `unpaid`, `paid`, atau `void`. **Terlambat** dihitung dari sisa tagihan yang belum lunas dan tanggal jatuh tempo yang lewat; umur tunggakan dihitung dari jatuh tempo.
5. Periode laporan iuran memakai tanggal `created_at` invoice, bukan tanggal jatuh tempo atau pembayaran. Filter tanggal khusus memakai tanggal WIB.
6. Pembayaran lama berstatus lunas dimigrasikan sebagai satu pembayaran historis. Akun kas transaksi lama dibiarkan tidak diketahui.
7. Orang tua hanya melihat tagihan anaknya. Pengingat WhatsApp membuka pesan siap kirim berisi sisa tagihan; pesan tidak dikirim otomatis.
8. Semua admin komunitas dapat melihat Buku Kas. Transaksi invoice tidak dapat diedit atau dihapus langsung; koreksi menjadi belum lunas menandai pembayaran terkait sebagai ditolak dan menghapus entri kasnya. Pengaturan komunitas dan langganan tetap dikelola owner komunitas.

### Kas komunitas
1. Filter periode: hari ini, minggu ini (Senin sampai hari ini), bulan ini, bulan lalu, tahun ini, dan rentang tanggal khusus; tanggal mengikuti `Asia/Jakarta`.
2. Filter transaksi: jenis, kategori, akun kas, kegiatan/event, Rider, penginput, pencarian keterangan/nomor bukti, lampiran, dan rentang nominal.
3. Akun kas tersedia `cash`, `bank`, dan `ewallet`. Riwayat sebelum fitur ini tidak diberi akun secara otomatis.
4. Total pemasukan/pengeluaran, daftar, cetak, dan CSV mengikuti filter aktif. Saldo kas tetap menghitung seluruh riwayat komunitas.

## 8. Catatan pelatih dan rekomendasi latihan
1. Catatan pelatih punya penanda `visible_to_parent`. Default **terlihat**; pelatih dapat menyembunyikannya (catatan internal).
2. **Rekomendasi latihan di rumah** adalah satu arah dari pelatih ke orang tua. Tidak ada pelacakan, centang selesai, atau unggah video.
3. Rekomendasi dapat berasal dari pustaka (`exercises`) atau teks bebas, boleh ditautkan ke indikator.
4. Pustaka dapat difilter berdasarkan usia anak (dari `birth_date`) memakai `min_age` dan `max_age`.
5. Di bagian rekomendasi, selalu tampilkan catatan keamanan tetap: latihan sebaiknya didampingi orang tua dan disesuaikan dengan kondisi anak.

## 9. Tampilan progres orang tua
1. Grafik dan nilai diperbarui otomatis setelah data penilaian tersimpan.
2. Urutan: status level, daftar skill (status mini), grafik tren per indikator dengan garis target, rekor dan riwayat.
3. Grafik menyesuaikan tipe: garis untuk angka (`score`, `measured`), tahapan untuk `rubric`, centang untuk `checklist`.
4. **Rapor PDF** dibuat dari semua data atau rentang tanggal pilihan, tanpa alur persetujuan.

## 10. Privasi data anak
1. Hanya simpan data yang diperlukan. Jangan menulis data pribadi ke log aplikasi.
2. Tautan ke sistem lain (RacePushbike) hanya atas persetujuan orang tua.
3. Data Rider tidak dihapus permanen oleh admin di MVP; gunakan `is_active = false`.

## 11. Inventaris dan barang pinjaman komunitas
1. Admin komunitas dan coach dapat mencatat stok alat serta peminjaman alat kepada Rider atau peminjam lain.
2. Admin komunitas dan coach dapat mencatat barang yang dipinjam atau disewa atas nama komunitas, misalnya untuk event, dengan nama barang, jumlah, tanggal pinjam, acara/sumber, dan catatan opsional.
3. Pengembalian menutup catatan pinjaman dengan tanggal kembali; riwayat tetap tersimpan.

## Asumsi yang perlu dikonfirmasi (ringkasan)
- Cara orang tua menautkan akun ke anak (undangan/kode dari admin).
- Ambang status "hampir" (80%).
- Kenaikan level dikonfirmasi manual, bukan otomatis.
- Izin dan sakit tetap dihitung sebagai pertemuan pada persentase kehadiran.
