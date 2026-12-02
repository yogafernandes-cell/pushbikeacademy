# PRD — Pushbike Academy

## Ringkasan
Sistem web untuk mengelola akademi/klub pushbike: Rider, kelas, absensi, iuran, penilaian skill, dan progres anak yang bisa dilihat orang tua kapan saja. Satu platform dipakai banyak komunitas (multi-tenant).

## Masalah yang diselesaikan
Klub umumnya memakai grup WhatsApp, Excel, dan catatan manual: sulit menagih iuran, absensi tercecer, dan perkembangan anak tidak terdokumentasi.

## Peran
- **Super Admin** (pemilik platform): kelola komunitas, trial, template bawaan.
- **Admin komunitas:** kelola klub, pelatih, Rider, kelas, iuran, kurikulum.
- **Pelatih:** absensi, penilaian, catatan, rekomendasi latihan.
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

## Fitur per fase
**Fase 1: Fondasi**
- Login, komunitas, role, isolasi data antar komunitas, trial 30 hari.

**Fase 2: Operasional harian**
- Data Rider (anak dan orang tua), kelas dan jadwal, pendaftaran ke kelas.
- Latihan komunitas per tanggal: admin/coach membuat undangan untuk wali dalam satu komunitas; wali mengonfirmasi keikutsertaan Rider; kategori lapangan ditetapkan untuk sesi tersebut.
- Absensi per pertemuan.
- Iuran: tagihan, status lunas/belum (konfirmasi manual).
- Kas komunitas: catat pemasukan/pengeluaran, saldo, ringkasan bulanan, dan bukti transaksi.
- Inventaris alat komunitas, peminjaman alat kepada Rider, dan catatan barang yang dipinjam atau disewa komunitas untuk event.

**Fase 3: Kurikulum dan progres**
- Kurikulum (level, skill, indikator) dan template bawaan.
- Penilaian oleh pelatih, catatan pelatih (bisa disembunyikan dari ortu).
- Halaman progres ortu: status level, grafik tren, rekor pribadi, riwayat.
- Rekomendasi latihan di rumah.
- Cetak atau simpan rapor sebagai PDF melalui dialog cetak browser.

Catatan implementasi MVP:
- Super Admin mengelola template melalui halaman Template platform. Satu level platform beserta skill dan indikatornya adalah satu template.
- Super Admin mengelola semua komunitas melalui halaman Kelola komunitas: status, tanggal akhir trial, dan label paket. Aktivasi memerlukan konfirmasi pembayaran manual; perpanjangan trial menambah 30 hari.
- Harga paket pada landing dibaca dari `subscription_plans` dan dapat diubah Super Admin. Pembayaran serta permintaan paket tetap dikonfirmasi manual; komunitas diarsipkan tanpa menghapus data.
- Admin komunitas dapat mengubah nama, mengunggah atau menghapus logo PNG/JPG/WebP (dikompres otomatis menjadi WebP, maksimal 20 MB sebelum kompresi dan 2 MB setelahnya), nomor WhatsApp, dan lokasi latihan. Gambar logo dapat dilihat publik; hanya admin komunitas yang dapat mengelola file.
- Paket awal: Trial tanpa batas Rider/pelatih selama 30 hari; Komunitas maksimal 50 Rider dan 5 pelatih; Akademi maksimal 200 Rider dan 20 pelatih. Harga belum ditampilkan. Admin mengajukan paket, Super Admin mengonfirmasi pembayaran dan aktivasi secara manual.
- Batas paket diperiksa database saat menambah atau mengaktifkan Rider dan saat menambahkan pelatih. Penurunan paket ditolak jika jumlah aktif melewati batas.
- Admin komunitas atau Super Admin dapat mengarsipkan komunitas. Anggota kehilangan akses, tetapi data tetap tersimpan; hanya Super Admin dapat memulihkan komunitas.
- Migrasi seed menyiapkan empat template platform berbasis kemampuan. Setiap level adalah template terpisah; admin komunitas dapat menyalin dan menyesuaikannya.
- Admin komunitas dapat membuat satu paket kurikulum bernama dari nol; template platform sepenuhnya opsional. Paket berisi level, skill, dan indikator. Level komunitas yang sudah ada masuk ke paket "Kurikulum utama" saat migrasi.
- Admin dan pelatih dapat mengelola catatan dan rekomendasi latihan. Catatan internal tidak tampil ke orang tua.
- Admin dapat menambahkan pelatih dari halaman Kelas: akun lama ditautkan dengan email, sedangkan email baru menerima undangan untuk membuat kata sandi. Undangan memakai Supabase Admin API dari server.
- Admin dapat melihat nama, email, peran, dan status akun anggota di halaman Anggota; admin dapat mencabut peran komunitas tanpa menghapus akun atau riwayat. Pencabutan wali melepas tautan Rider; pencabutan pelatih melepas penugasan kelas. Tautan aktivasi baru dapat dikirim untuk akun pelatih atau wali yang belum terverifikasi.
- Saat menambah atau mengubah Rider, admin dapat menautkan akun wali yang sudah ada atau mengundang wali baru lewat email. Akun baru menjadi anggota peran `parent` dan diarahkan ke progres Rider setelah membuat kata sandi.
- Orang tua dapat memilih Rider untuk melihat jadwal kelas dan riwayat kehadiran; pertemuan tanpa absensi tampil sebagai belum dicatat.
- Latihan komunitas dibuat per tanggal, terpisah dari kelas/kelompok tetap. Wali hanya melihat dan mengubah RSVP Rider yang terhubung ke akunnya; admin/coach melihat daftar peserta, menetapkan kategori lapangan, dan mencatat kehadiran. Sesi yang waktunya lewat masuk ke riwayat otomatis; sesi dibatalkan tanpa menghapus RSVP. Undangan dapat dibagikan manual ke WhatsApp.
- Kelompok kelas yang tidak dipakai dapat dinonaktifkan. Daftar admin menyembunyikannya secara default, tetapi Rider, enrollment, dan riwayat tetap tersimpan dan kelompok dapat diaktifkan kembali.
- Setelah login, pengguna dengan beberapa konteks akses dapat memilih mode Super Admin, Admin, Coach, atau Orang tua/Wali dan komunitas yang dituju. Akun dengan satu konteks langsung masuk ke halaman awalnya.
- Setelah masuk ke komunitas, navigasi menampilkan menu samping sesuai peran di desktop. Di HP, navigasi menyediakan pintasan bawah dan menu lengkap; akun dengan beberapa peran melihat gabungan tujuan yang dapat diakses.
- Rekomendasi dapat memakai pustaka latihan komunitas atau teks bebas. Pustaka dapat membatasi usia Rider.
- Rapor dapat memfilter penilaian, catatan, dan rekomendasi berdasarkan rentang tanggal. Pengguna memilih “Simpan sebagai PDF” pada dialog cetak browser.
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
- Tampilan (UI) dirancang setelah dokumen data dan aturan selesai.
- Hosting dan deploy belum ditentukan.
