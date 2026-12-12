# Setup PWA dan Push Notification

## Konfigurasi aplikasi

Deploy aplikasi melalui HTTPS. Buat satu pasangan kunci VAPID dan simpan hasilnya sebagai secret environment pada hosting:

```powershell
node -e "console.log(require('web-push').generateVAPIDKeys())"
```

Set environment berikut pada hosting aplikasi:

| Nama | Isi |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key yang sudah digunakan di server; jangan pernah expose ke browser |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `publicKey` hasil pembuatan kunci |
| `VAPID_PRIVATE_KEY` | `privateKey` hasil pembuatan kunci |
| `VAPID_SUBJECT` | Alamat kontak, misalnya `mailto:admin@domain-anda.id` |
| `PUSH_DISPATCH_SECRET` | Secret acak yang sama dengan nilai di Supabase Vault |

Buat secret dispatch acak dengan Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Jangan ganti pasangan kunci VAPID setelah pengguna berlangganan, kecuali langganan lama akan diaktifkan ulang oleh pengguna. Jangan masukkan `VAPID_PRIVATE_KEY` atau `PUSH_DISPATCH_SECRET` ke variabel `NEXT_PUBLIC_*`.

## Konfigurasi Supabase

Terapkan migrasi `20261213000000_push_notifications.sql` melalui Supabase CLI. Migrasi memakai `pg_cron` yang sudah digunakan untuk absensi, mengaktifkan `pg_net` dan Vault, lalu membuat tabel ber-RLS, trigger antrean, dan job dispatch per menit.

Di Supabase SQL Editor, simpan URL aplikasi dan secret dispatch di Vault. Ganti nilai contoh dengan domain produksi dan nilai `PUSH_DISPATCH_SECRET` yang sama persis dengan environment aplikasi:

```sql
select vault.create_secret(
  'https://domain-anda.id/api/push/dispatch',
  'push_dispatch_url',
  'Endpoint worker push notification'
);

select vault.create_secret(
  'GANTI_DENGAN_PUSH_DISPATCH_SECRET',
  'push_dispatch_secret',
  'Secret autentikasi worker push notification'
);
```

Setelah menyimpan environment, deploy ulang aplikasi. Periksa riwayat job `push-notification-dispatch` pada Supabase Cron; job berjalan setiap menit. Jangan membagikan secret atau menaruhnya di kode aplikasi.

## Uji di Chrome Android

1. Buka domain produksi melalui HTTPS dan masuk sebagai akun wali.
2. Buka **Notifikasi** dari menu komunitas.
3. Pilih **Pasang aplikasi** bila Chrome menawarkan tombol. Jika tidak, gunakan menu Chrome lalu pilih **Instal aplikasi** atau **Tambahkan ke layar utama**.
4. Buka aplikasi dari ikon layar utama, pilih **Aktifkan notifikasi**, lalu izinkan notifikasi.
5. Dari akun admin, buat atau ubah jadwal latihan. Wali terkait menerima pemberitahuan setelah job dispatch berjalan.
6. Untuk menguji pengingat, buat jadwal yang dimulai sekitar satu jam lagi. Pengingat dikirim saat jadwal berada dalam satu jam sebelum mulai.
7. Buat tagihan untuk Rider tertaut, lalu uji pembayaran dengan mengonfirmasi atau menolak bukti pembayaran.
8. Pilih **Matikan di perangkat ini** untuk menguji berhenti berlangganan.

## Uji di iPhone/iPad

Gunakan iOS/iPadOS 16.4 atau lebih baru. Buka situs melalui Safari, pilih **Bagikan > Tambahkan ke Layar Utama**, lalu buka aplikasi dari ikon tersebut. Aktifkan notifikasi dari halaman **Notifikasi** dan izinkan permintaan Safari.

Pengguna dapat mengaktifkan langganan terpisah pada setiap perangkat. Push tidak dikirim otomatis sampai migrasi diterapkan, environment hosting dikonfigurasi, dan secret endpoint tersedia di Vault.
