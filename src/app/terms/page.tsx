import type { Metadata } from "next";
import { LegalPageShell, type LegalSection } from "@/components/legal-page-shell";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan Layanan | Pushbike Academy Indonesia",
  description:
    "Syarat dan ketentuan penggunaan platform Pushbike Academy Indonesia (part of racepushbike.com) untuk admin komunitas, coach, dan orang tua Rider.",
};

const termsSections: readonly LegalSection[] = [
  {
    id: "penerimaan-ketentuan",
    title: "Penerimaan Ketentuan, Identitas, dan Ruang Lingkup",
    paragraphs: [
      "Pushbike Academy Indonesia adalah layanan manajemen akademi dan komunitas pushbike yang beroperasi sebagai bagian dari ekosistem dan di bawah identitas resmi racepushbike.com.",
      "Dengan mendaftar, masuk, membuat komunitas, atau mendaftarkan anak melalui platform ini, Anda menyatakan telah membaca, memahami, dan menyetujui Syarat & Ketentuan Layanan ini beserta Kebijakan Privasi kami.",
      "Layanan yang tersedia meliputi pengelolaan pendaftaran kelas dan Free Trial, jadwal latihan, absensi lapangan, pencatatan iuran, kurikulum latihan, penilaian skill, rekomendasi latihan rumah, riwayat lomba, pengumuman komunitas, dan rapor progres Rider.",
    ],
  },
  {
    id: "akun-dan-peran",
    title: "Akun Pengguna, Peran, dan Keamanan",
    paragraphs: [
      "Setiap pengguna wajib mengisi data profil yang benar, termasuk nama lengkap dan nomor WhatsApp aktif, serta menjaga keamanan kredensial login masing-masing:",
    ],
    bullets: [
      {
        label: "Peran dalam Komunitas",
        text: "Akses di dalam komunitas terbagi menjadi Admin Komunitas, Coach, dan Orang Tua/Wali. Satu akun dapat bergabung di lebih dari satu komunitas dengan peran yang berbeda.",
      },
      {
        label: "Tanggung Jawab Akun",
        text: "Anda bertanggung jawab penuh atas seluruh aktivitas yang dilakukan melalui akun Anda, termasuk tautan aktivasi atau undangan email. Jangan membagikan kata sandi atau tautan masuk kepada pihak lain.",
      },
      {
        label: "Pencabutan Peran Anggota",
        text: "Admin komunitas berhak menautkan, mengundang, atau mencabut peran coach maupun orang tua dari komunitasnya. Admin komunitas tidak dapat mencabut perannya sendiri jika merupakan admin terakhir pada komunitas tersebut.",
      },
      {
        label: "Tanpa Akun Mandiri Anak",
        text: "Anak di bawah umur (Rider) tidak diizinkan membuat akun sendiri. Seluruh pendaftaran dan persetujuan atas nama anak dilakukan oleh orang tua atau wali yang sah.",
      },
    ],
  },
  {
    id: "trial-paket-dan-arsip",
    title: "Masa Uji Coba, Paket Langganan, dan Arsip",
    paragraphs: [
      "Ketentuan akses komunitas pada platform Pushbike Academy Indonesia diatur sebagai berikut:",
    ],
    bullets: [
      {
        label: "Uji Coba Gratis 30 Hari",
        text: "Setiap komunitas yang baru dibuat memperoleh masa uji coba gratis (trial) selama 30 hari kalender sejak dibuat tanpa batasan awal jumlah Rider maupun coach.",
      },
      {
        label: "Mode Baca-Saja Setelah Trial",
        text: "Apabila masa trial 30 hari berakhir tanpa aktivasi paket berlangganan, komunitas otomatis memasuki mode baca-saja. Data tetap tersimpan dan masih dapat dilihat, namun pembuatan atau perubahan data baru dibatasi hingga langganan diaktifkan.",
      },
      {
        label: "Paket Komunitas, Akademi, dan Aktivasi Manual",
        text: "Setiap paket berlangganan memiliki batas maksimum Rider aktif dan coach serta dapat dipilih untuk jangka waktu 1, 3, 6, atau 12 bulan. Pengajuan paket oleh Admin Komunitas akan dikonfirmasi dan diaktifkan secara manual oleh pengelola platform (racepushbike.com) setelah pembayaran terverifikasi. Akses tulis komunitas berakhir saat masa paket habis dan dapat dipulihkan dengan perpanjangan. Penurunan paket tidak dapat dilakukan jika jumlah Rider aktif atau coach melampaui batas paket tujuan.",
      },
      {
        label: "Pengarsipan dan Pembekuan",
        text: "Admin komunitas atau pengelola platform dapat mengarsipkan komunitas; selama diarsipkan, anggota tidak dapat mengakses ruang komunitas namun data tetap dipertahankan hingga dipulihkan oleh pengelola platform. Pengelola platform juga berhak membekukan komunitas apabila ditemukan pelanggaran terhadap ketentuan ini.",
      },
    ],
  },
  {
    id: "kewajiban-pihak",
    title: "Tanggung Jawab Komunitas, Coach, dan Orang Tua",
    paragraphs: [
      "Pushbike Academy Indonesia menyediakan sistem pencatatan digital, sedangkan penyelenggaraan kegiatan fisik latihan dan hubungan keanggotaan di lapangan berlangsung langsung antara komunitas dan orang tua:",
    ],
    bullets: [
      {
        label: "Kewajiban Admin Komunitas dan Coach",
        text: "Bertanggung jawab penuh atas keselamatan kegiatan latihan di lapangan, kelayakan lokasi dan perlengkapan latihan, verifikasi pendaftaran Rider, kesesuaian jadwal dan kelas, keakuratan tagihan iuran, serta isi pengumuman dan penilaian.",
      },
      {
        label: "Kewajiban Orang Tua / Wali",
        text: "Wajib menyampaikan informasi identitas anak, kontak darurat, dan catatan kondisi medis secara jujur dan terkini sebelum anak mengikuti kelas reguler maupun sesi Free Trial, serta memastikan kondisi kesehatan anak layak untuk berolahraga.",
      },
      {
        label: "Rekomendasi Latihan di Rumah",
        text: "Saran latihan rumah yang dibagikan coach bersifat satu arah sebagai panduan pendukung dan wajib dilakukan dengan pengawasan langsung orang tua serta disesuaikan dengan kondisi anak.",
      },
    ],
    note: "Dengan menyetujui pendaftaran kelas di platform, orang tua menyatakan memahami risiko cedera dalam olahraga pushbike serta memberikan persetujuan partisipasi dan dokumentasi media sesuai ketentuan komunitas terkait.",
  },
  {
    id: "iuran-dan-pembayaran",
    title: "Pencatatan Iuran dan Biaya Pendaftaran",
    paragraphs: [
      "Platform menyediakan fitur pengelolaan tagihan iuran, biaya pendaftaran kelas, pengunggahan bukti bayar, serta tombol pengingat WhatsApp untuk membantu ketertiban administrasi klub.",
      "Pembayaran iuran maupun biaya pendaftaran dilakukan langsung oleh orang tua kepada rekening atau metode pembayaran milik komunitas masing-masing. Pengelola platform tidak memproses pembayaran otomatis antar orang tua dan komunitas; verifikasi bukti pembayaran serta perubahan status lunas sepenuhnya menjadi wewenang dan tanggung jawab admin komunitas.",
    ],
  },
  {
    id: "larangan-penggunaan",
    title: "Penggunaan yang Dilarang",
    paragraphs: [
      "Pengguna dilarang menyalahgunakan layanan Pushbike Academy Indonesia untuk aktivitas berikut:",
    ],
    bullets: [
      {
        label: "Pelanggaran Akses Data",
        text: "Mencoba mengakses, memanipulasi, atau menyalin data komunitas lain, data anak orang lain, maupun bagian sistem tanpa hak akses yang sah.",
      },
      {
        label: "Penyalahgunaan Informasi Kontak",
        text: "Menggunakan data nomor telepon, email, atau informasi anggota lain untuk spam, promosi di luar kegiatan akademi, atau tindakan yang merugikan pengguna lain.",
      },
      {
        label: "Konten Palsu atau Berbahaya",
        text: "Mengunggah bukti pembayaran palsu, berkas berbahaya, materi yang melanggar hukum, atau melakukan tindakan yang mengganggu kestabilan server dan layanan.",
      },
    ],
  },
  {
    id: "kekayaan-intelektual",
    title: "Hak Kekayaan Intelektual",
    paragraphs: [
      "Seluruh desain antarmuka, kode aplikasi, merek Pushbike Academy Indonesia, serta template kurikulum bawaan platform merupakan aset yang dikelola di bawah ekosistem racepushbike.com.",
      "Komunitas berhak menyalin dan menyesuaikan template kurikulum bawaan untuk dipakai dalam pengelolaan akademinya di dalam platform. Logo komunitas serta data operasional yang dibuat masing-masing komunitas tetap menjadi tanggung jawab dan hak kelola komunitas serta pemilik data terkait.",
    ],
  },
  {
    id: "batasan-tanggung-jawab",
    title: "Batasan Tanggung Jawab Layanan",
    paragraphs: [
      "Platform disediakan sebagaimana adanya dan terus dikembangkan untuk mendukung kemudahan penggunaan dari perangkat seluler di lapangan. Kami berupaya menjaga ketersediaan sistem, namun tidak bertanggung jawab atas gangguan akibat koneksi internet pengguna, pemeliharaan terencana, atau kondisi kahar di luar kendali wajar kami.",
      "Pengelola platform tidak bertanggung jawab atas cedera fisik atau kecelakaan selama sesi latihan maupun perlombaan, kesalahan penginputan data oleh admin atau coach, serta perselisihan finansial terkait iuran antara orang tua dan pihak komunitas.",
    ],
  },
  {
    id: "hukum-dan-kontak",
    title: "Perubahan Ketentuan, Hukum, dan Kontak Resmi",
    paragraphs: [
      "Syarat & Ketentuan Layanan ini tunduk pada hukum yang berlaku di Negara Kesatuan Republik Indonesia. Kami dapat memperbarui ketentuan ini sewaktu-waktu guna menyesuaikan penambahan fitur atau kebijakan operasional, dengan tanggal pembaruan terbaru tercantum di bagian atas halaman.",
      "Pushbike Academy Indonesia adalah bagian dari racepushbike.com. Untuk pertanyaan mengenai operasional atau tagihan komunitas tertentu, silakan hubungi Admin Komunitas terkait. Untuk pertanyaan layanan platform, konfirmasi langganan, atau kontak resmi pengelola, silakan kunjungi dan hubungi kami melalui racepushbike.com.",
    ],
    links: [
      {
        label: "Kunjungi racepushbike.com",
        href: "https://racepushbike.com",
        external: true,
      },
    ],
  },
];

export default function TermsOfServicePage() {
  return (
    <LegalPageShell
      currentPath="/terms"
      description="Ketentuan penggunaan platform manajemen akademi dan komunitas Pushbike Academy Indonesia (part of racepushbike.com) bagi admin komunitas, coach, dan orang tua atau wali."
      eyebrow="Ketentuan Penggunaan"
      lastUpdated="30 November 2026"
      sections={termsSections}
      title="Syarat & Ketentuan Layanan"
    />
  );
}
