# PRD — Pushbike Academy

## Ringkasan
Sistem web untuk mengelola akademi/klub pushbike: Rider, kelas, absensi, iuran, penilaian skill, dan progres anak yang bisa dilihat orang tua kapan saja. Satu platform dipakai banyak komunitas (multi-tenant).

## Masalah yang diselesaikan
Klub umumnya memakai grup WhatsApp, Excel, dan catatan manual: sulit menagih iuran, absensi tercecer, dan perkembangan anak tidak terdokumentasi.

## Peran
- **Super Admin** (pemilik platform): atur komunitas, trial, template bawaan.
- **Admin komunitas:** atur klub, pelatih, Rider, kelas, iuran, kurikulum.
- **Pelatih:** absensi, penilaian dengan melihat kurikulum komunitas, catatan, rekomendasi latihan.
- **Orang tua:** lihat jadwal, kehadiran, tagihan, progres, dan rekomendasi latihan anaknya. Satu akun bisa punya beberapa anak dan bergabung ke beberapa komunitas.

## Model bisnis
- Komunitas baru mendapat **trial gratis 30 hari**, lalu berlangganan.
- Setiap akun hanya dapat memakai trial gratis untuk **satu komunitas**; jatah tidak kembali setelah trial berakhir atau komunitas pindah ke paket berbayar.
- Setelah trial habis: mode baca-saja (data tidak dihapus).
- MVP: pembayaran langganan dikonfirmasi manual oleh Super Admin.

## Prinsip produk
1. **Kurikulum custom per komunitas.** Level, skill, dan indikator diatur klub sendiri, dengan template bawaan yang bisa disalin dan diedit.
2. **Tipe indikator:** skor angka, ceklis, rubrik bertahap, angka terukur (satuan, arah bagus, kondisi tes, target). Contoh: sprint (jarak, makin jauh makin bagus), push di roller (waktu, makin lama makin bagus).
3. **Cepat di lapangan.** Absensi dan input nilai oleh pelatih harus bisa dilakukan dengan sedikit ketukan di HP.
4. **Progres otomatis untuk ortu.** Status level dan grafik tren (dengan garis target) diperbarui otomatis secara berkala setelah nilai dimasukkan. Rapor dapat dicetak atau disimpan sebagai PDF melalui dialog cetak browser.
5. **Rekomendasi latihan di rumah** adalah satu arah dari pelatih ke ortu, tanpa pelacakan.

## Arah visual komunitas
- Tampilan mobile-first memakai kanvas krem hangat, kartu putih, hijau hutan untuk aksi utama, amber untuk ajakan bertindak, dan coral untuk penanda aktif.
- Teks kecil harus tetap terbaca, kontrol sentuh memiliki tinggi minimum 44 px, serta navigasi bawah memberi ruang untuk safe area perangkat.
- Input nilai uang menggunakan pemisah ribuan titik sesuai format Indonesia; nilai yang dikirim ke database tetap bilangan rupiah tanpa pemisah.
- Pola visual diterapkan ke beranda Admin/Coach/Wali, Progres Rider, Keuangan, Jadwal Latihan, Daftar Rider, halaman komunitas lain, dan beranda Super Admin. Ringkasan dan daftar memakai data akun/komunitas yang sebenarnya; form sekunder diringkas agar daftar utama lebih mudah dilihat di HP.
- Formulir tambah/tambah admin komunitas dibuka sebagai modal agar daftar tetap menjadi konteks kerja; validasi dan penyimpanan memakai alur yang sama.
- Aksi buat, simpan, kirim, dan perubahan status menampilkan dialog konfirmasi berhasil atau gagal; pesan inline tetap tersedia sebagai konteks pada formulir.
- Font mengutamakan Poppins bila tersedia di perangkat, lalu memakai sans-serif sistem sebagai cadangan.

## Fitur per fase
**Fase 1: Fondasi**
- Login, komunitas, role, isolasi data antar komunitas, trial 30 hari.

**Fase 2: Operasional harian**
- Data Rider (anak dan orang tua), kelas dan jadwal, pendaftaran ke kelas.
- Wali dengan nomor WhatsApp dapat membuat atau memilih profil anak global, menautkannya sebagai Rider aktif ke komunitas melalui tautan admin, memilih jenis kelamin laki-laki/perempuan, mengisi panggilan Rider opsional dan catatan medis opsional, serta menambahkan foto yang dikompres menjadi WebP. Nomor kontak darurat Rider memakai nomor WhatsApp wali. Admin menentukan kelas melalui roster; kartu Rider di dashboard wali membuka progres.
- Latihan komunitas per tanggal: admin membuat undangan dan memilih satu Coach penanggung jawab dari komunitas; Coach pembuat otomatis menjadi penanggung jawab; wali mengonfirmasi keikutsertaan Rider; kehadiran dicatat otomatis saat wali memindai QR; Rider yang RSVP ikut tetapi tidak scan menjadi Alpa dua jam setelah jadwal mulai.
- Aplikasi dapat dipasang sebagai PWA di Android dan iOS yang mendukung; pengguna mengatur izin push per perangkat. Wali menerima pemberitahuan saat jadwal dibuat/diubah, pengingat satu jam sebelum latihan, tagihan baru, serta keputusan pembayaran.
- Absensi per pertemuan.
- Iuran: tagihan, pembayaran bertahap, bukti pembayaran yang dikonfirmasi admin, riwayat cicilan, filter periode pembuatan/status/tunggakan/Rider/bukti, dan ekspor CSV mengikuti filter aktif.
- Kas komunitas: tambah pemasukan/pengeluaran dengan akun kas, kegiatan, Rider, nomor bukti, dan lampiran; ringkasan saldo, cetak/simpan PDF melalui dialog cetak browser, serta CSV berisi nama komunitas, periode, waktu ekspor, filter aktif, dan ringkasan nominal.
- Daftar Rider dapat diekspor ke CSV sesuai pencarian dan filter, termasuk tanggal lahir, wali, kontak darurat, serta catatan medis.
- Inventaris alat komunitas, peminjaman alat kepada Rider, dan catatan barang yang dipinjam atau disewa komunitas untuk event.

**Fase 3: Kurikulum dan progres**
- Kurikulum (level, skill, indikator) dan template bawaan.
- Penilaian oleh pelatih, catatan pelatih (bisa disembunyikan dari ortu dan diisi dengan dikte suara pada browser yang mendukung).
- Halaman progres ortu: status level, grafik tren, rekor pribadi, riwayat.
- Rekomendasi latihan di rumah.
- Cetak atau simpan rapor sebagai PDF melalui dialog cetak browser.

Catatan implementasi MVP:
- Super Admin mengelola template melalui halaman Template platform. Satu level platform beserta skill dan indikatornya adalah satu template.
- Seluruh pengguna membuat akun dan masuk melalui Google OAuth dengan satu tombol "Lanjutkan dengan Google". Undangan email dipakai untuk aktivasi/verifikasi; pengguna lalu masuk menggunakan akun Google dengan alamat yang sama.
- Super Admin mengelola semua komunitas melalui halaman Atur komunitas: status, tanggal akhir trial, dan label paket. Aktivasi paket memerlukan konfirmasi pembayaran manual; permintaan paket mendukung durasi 1, 3, 6, atau 12 bulan dan membatasi penulisan setelah masa berlangganan berakhir.
- Super Admin dapat menambahkan klub dengan menunjuk email admin pertama. Sistem mengundang akun baru atau mengirim tautan masuk ke akun yang sudah ada; Super Admin tidak menjadi admin/owner klub dan jatah trial pribadinya tidak terpakai.
- Beranda Super Admin menampilkan total komunitas, Rider aktif, serta pembayaran SaaS yang tercatat pada bulan berjalan; antrean hanya memuat pengajuan pembukaan pendaftaran wali, langganan berakhir, dan permintaan paket. Navigasi menyediakan Beranda, Klub, Paket, Tagihan, dan Atur.
- Klub Trial dapat langsung dipakai adminnya. Owner mengajukan persetujuan Super Admin hanya jika ingin membuka pendaftaran mandiri bagi wali; setelah disetujui, owner tetap memilih kapan pendaftaran dibuka.
- Harga paket pada landing dibaca dari `subscription_plans` dan dapat diubah Super Admin. Pembayaran serta permintaan paket tetap dikonfirmasi manual; komunitas diarsipkan tanpa menghapus data.
- Tombol Trial pada landing memulai pembuatan akun/komunitas Trial. Tombol Komunitas dan Akademi membawa pilihan paket melewati daftar/masuk; pemilik yang sudah punya komunitas langsung menuju Langganan dengan paket terpilih. Jika belum punya komunitas dan jatah trial masih tersedia, komunitas Trial dibuat lebih dulu lalu pengajuan paket dibuka. Jika ada beberapa komunitas milik akun, akun memilih komunitas tujuan. Paket baru aktif setelah pembayaran dikonfirmasi Super Admin.
- Admin komunitas dapat mengubah nama, mengunggah atau menghapus logo PNG/JPG/WebP (dikompres otomatis menjadi WebP, maksimal 20 MB sebelum kompresi dan 2 MB setelahnya), nomor WhatsApp, dan lokasi latihan. Gambar logo dapat dilihat publik; hanya admin komunitas yang dapat mengelola file.
- Paket awal: Trial tanpa batas Rider/pelatih selama 30 hari; Komunitas maksimal 50 Rider dan 5 pelatih; Akademi maksimal 200 Rider dan 20 pelatih. Admin mengajukan paket dan durasi, Super Admin mengonfirmasi pembayaran dan aktivasi secara manual.
- Batas paket diperiksa database saat menambah atau mengaktifkan Rider dan saat menambahkan pelatih. Penurunan paket ditolak jika jumlah aktif melewati batas.
- Admin komunitas atau Super Admin dapat mengarsipkan komunitas. Anggota kehilangan akses, tetapi data tetap tersimpan; hanya Super Admin dapat memulihkan komunitas.
- Migrasi seed menyiapkan empat template platform berbasis kemampuan. Setiap level adalah template terpisah; admin komunitas dapat menyalin dan menyesuaikannya.
- Admin komunitas dapat membuat satu paket kurikulum bernama dari nol; template platform sepenuhnya opsional. Paket berisi level, skill, dan indikator. Level komunitas yang sudah ada masuk ke paket "Kurikulum utama" saat migrasi.
- Admin dan pelatih dapat mengelola catatan dan rekomendasi latihan. Catatan internal tidak tampil ke orang tua.
- Admin dapat menambahkan atau menautkan akun pelatih dari halaman Anggota. Admin dapat mengisi gender coach secara opsional dan komunitas asal coach sebagai teks bebas; komunitas yang sedang dibuka menjadi komunitas tujuannya. Akun lama ditautkan dengan email, sedangkan alamat baru menerima undangan untuk aktivasi lalu masuk dengan Google. Penugasan pelatih ke kelas tetap dikelola pada halaman Kelas. Undangan memakai Supabase Admin API dari server.
- Admin dapat melihat nama, email, peran, dan status akun anggota di halaman Anggota; admin dapat mencabut peran komunitas tanpa menghapus akun atau riwayat. Pencabutan wali melepas tautan Rider; pencabutan pelatih melepas penugasan kelas. Tautan aktivasi baru dapat dikirim untuk akun pelatih atau wali yang belum terverifikasi.
- Saat menambah atau mengubah Rider, admin dapat menautkan beberapa akun wali yang sudah ada. Admin juga dapat mengundang wali baru lewat email; undangan terikat ke Rider dan setelah aktivasi membuka progres Rider tersebut. Satu wali dapat terhubung ke beberapa Rider.
- Orang tua dapat memilih Rider untuk melihat jadwal kelas dan riwayat kehadiran; pertemuan tanpa absensi tampil sebagai belum dicatat.
- Latihan komunitas dibuat per tanggal, terpisah dari kelas/kelompok tetap. Wali hanya melihat dan mengubah RSVP Rider yang terhubung ke akunnya. Saat latihan dimulai, admin atau Coach penanggung jawab menampilkan QR; wali yang sudah RSVP Ikut memindai QR untuk mencatat Rider sebagai Hadir. RSVP Ikut yang tidak scan menjadi Alpa otomatis dua jam setelah waktu mulai. Admin/coach melihat hasil scan dan menetapkan kategori lapangan, tanpa menandai kehadiran satu per satu. Sesi yang waktunya lewat masuk ke riwayat otomatis; sesi dibatalkan tanpa menghapus RSVP. Undangan dapat dibagikan manual ke WhatsApp.
- Coaching Clinic dapat diterbitkan admin sebagai kegiatan lintas komunitas dan dibagikan melalui tautan. Admin atau coach tamu yang ditugaskan dapat membuat materi, indikator, dan pilihan nilai khusus untuk klinik itu sebelum penilaian pertama; coach tamu juga menilai peserta dan menambahkan catatan/laporan. Wali mendaftarkan profil anak miliknya, mengonfirmasi tautan Rider komunitas asal, lalu secara eksplisit memilih komunitas tujuan untuk berbagi laporan dan nilai indikator. Hasil klinik terpisah dari kurikulum komunitas dan tidak menaikkan level Rider.
- Coach tamu dicatat dengan nama dan email Google, lalu sistem mengirim email undangan untuk membuka halaman Coaching Clinic. Coach harus masuk melalui Google dengan alamat yang sama; sistem memberi akses hanya pada clinic yang menugaskannya. Akunnya tidak menjadi anggota komunitas penyelenggara. Admin dapat mengirim ulang email, mencabut, atau mengaktifkan kembali akses per clinic. Pengiriman bergantung pada SMTP/email provider yang dikonfigurasi di Supabase Auth.
- Kelompok kelas yang tidak dipakai dapat dinonaktifkan. Daftar admin menyembunyikannya secara default, tetapi Rider, enrollment, dan riwayat tetap tersimpan dan kelompok dapat diaktifkan kembali.
- Setelah login, pengguna dengan beberapa konteks akses dapat memilih mode Super Admin, Admin, Coach, atau Orang tua/Wali dan komunitas yang dituju. Pilihan peran komunitas tetap aktif saat berpindah halaman, menu hanya menampilkan akses dalam mode terpilih, dan pengguna dapat memilih "Ganti peran / komunitas" untuk beralih. Akun dengan satu konteks langsung masuk ke halaman awalnya.
- Setelah masuk ke komunitas, navigasi menampilkan menu samping sesuai peran yang sedang dipilih. Akun dapat membuka "Ganti peran / komunitas" untuk berpindah; menu tidak menggabungkan tujuan dari peran lain. Di HP, navigasi menyediakan pintasan bawah dan menu lengkap.
- Beranda admin komunitas menampilkan saldo kas komunitas, status pelunasan tagihan bulan berjalan, tindakan yang masih perlu ditangani (pendaftaran, bukti transfer, tunggakan, undangan, dan latihan hari ini), serta pintasan ke jadwal, buku kas, iuran, Rider, dan progres. Semua admin komunitas dapat mengelola kas; pengaturan dan langganan tetap khusus owner. Angka ringkasan dibaca dari database; menu lengkap tetap tersedia lewat navigasi komunitas.
- Halaman Keuangan mempertahankan header merek saat halaman digulir. Filter kas menyediakan hari ini, minggu ini, bulan ini, bulan lalu, tahun ini, rentang khusus, jenis, kategori, akun kas, kegiatan, Rider, penginput, pencarian, bukti, dan batas nominal. Saldo adalah saldo seluruh riwayat; total pemasukan/pengeluaran, daftar, cetak, dan CSV mengikuti filter aktif.
- Halaman Iuran memfilter waktu pembuatan tagihan dengan periode yang sama. Admin dapat mencatat pembayaran langsung atau memeriksa bukti cicilan wali; pembayaran terkonfirmasi otomatis menjadi transaksi pemasukan di Buku Kas. Filter mencakup status lunas/belum/sebagian/menunggu, umur tunggakan, status Rider, Rider, pencarian, dan lampiran.
- Jadwal Latihan mempertahankan bar merek saat halaman digulir, menampilkan sesi terdekat, navigasi bulan dengan hitungan sesi nyata, dan filter kategori dari jawaban peserta. Kartu menampilkan Coach penanggung jawab, RSVP wali, bagikan undangan lewat WhatsApp, pembatalan, dan pencatatan kehadiran.
- Undangan wali per Rider menampilkan status Terkirim, Diterima, atau Kedaluwarsa, dengan aksi kirim ulang. Admin dapat membagikan tautan progres Rider melalui WhatsApp; wali baru mengonfirmasi undangan email lalu masuk dengan Google memakai alamat yang diundang. Satu Rider dapat memiliki lebih dari satu wali, dan satu wali dapat memiliki beberapa Rider.
- Beranda admin menghitung undangan wali per Rider yang belum dikonfirmasi, ditambah undangan coach yang belum dikonfirmasi.
- Beranda coach menampilkan sesi yang sudah dibuka hari ini dan kelas yang ditugaskan kepadanya, dengan pintasan ke absensi dan penilaian.
- Coach dapat membuat QR untuk sesi kelas hari ini; QR berlaku maksimal dua jam dan diganti saat coach membuat QR baru. Wali harus masuk, lalu hanya dapat mencatat hadir untuk Rider aktif yang tertaut ke akunnya dan terdaftar di kelas sesi tersebut.
- Penilaian cepat coach mengelompokkan indikator berdasarkan skill untuk satu Rider dan menyimpan beberapa nilai sekaligus sesuai tipe dan aturan indikator komunitas.
- Check-in QR memerlukan koneksi internet aktif. Penyimpanan luring dan sinkronisasi otomatis belum termasuk.
- Rekomendasi dapat memakai pustaka latihan komunitas atau teks bebas. Pustaka dapat membatasi usia Rider.
- Rapor dapat memfilter penilaian, catatan, dan rekomendasi berdasarkan rentang tanggal. Pengguna memilih “Simpan sebagai PDF” pada dialog cetak browser.
- Admin dan Coach dapat mengekspor rapor progres ke CSV. Penilaian, catatan, dan rekomendasi mengikuti Rider serta rentang tanggal; data lomba mengikuti isi rapor.
- Indikator berpenilaian dapat diarsipkan; riwayat tetap tampil dan indikator tidak menerima penilaian baru.
- Admin dapat menduplikasi level beserta skill dan indikator aktifnya, atau menduplikasi skill/indikator pada halaman kurikulum. Hasil salinan dapat diedit mandiri.

**Ditunda (setelah MVP)**
- Pembayaran otomatis dan notifikasi WhatsApp otomatis (MVP: tombol yang membuka WhatsApp dengan pesan siap kirim).
- Koneksi ke RacePushbike.com (rider ID, hasil lomba, daftar race). Kolom `racepushbike_rider_id` di data Rider disiapkan dari awal.

## Kriteria sukses MVP
Satu komunitas bisa: mendaftar dan mendapat trial, memasukkan Rider dan kelas, melakukan absensi, menagih iuran, menilai Rider dengan kurikulumnya sendiri, dan orang tua bisa melihat progres anaknya. Tidak ada kebocoran data antar komunitas.

## Asumsi yang perlu dikonfirmasi
- Anak tidak punya login sendiri; semua akses lewat akun orang tua.
- Kategori usia dan jumlah level bersifat bebas per komunitas.
- Detail alur undangan wali dapat dikonfirmasi berdasarkan proses operasional tiap komunitas.
- Hosting dan deploy belum ditentukan.
