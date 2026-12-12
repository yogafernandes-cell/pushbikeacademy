import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { buildPublicPricingPlans, formatIdr, type PublicPlanRow } from "@/lib/pricing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  ArrowRight,
  CalendarCheck2,
  ChartNoAxesCombined,
  Check,
  Landmark,
  Heart,
  Menu,
  ShieldCheck,
  UsersRound,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Pushbike Academy | Progres Rider, Kas, dan Absensi Komunitas",
  description:
    "Pantau progres Rider, rapikan kas komunitas, dan catat absensi dengan QR. Kelola kelas, iuran, kurikulum, inventaris, serta lomba dalam satu tempat.",
};

const features = [
  {
    icon: ChartNoAxesCombined,
    title: "Progres Rider kelihatan",
    description:
      "Coach menilai skill dengan kurikulum komunitas. Wali melihat grafik, rapor, catatan, dan saran latihan di rumah.",
    color: "green",
  },
  {
    icon: Landmark,
    title: "Kas jelas sampai detail",
    description:
      "Catat uang masuk dan keluar beserta bukti. Pantau saldo, rekap bulanan, lalu cetak atau unduh laporan.",
    color: "blue",
  },
  {
    icon: CalendarCheck2,
    title: "Absen tinggal scan",
    description:
      "Wali scan QR saat kelas. Coach juga dapat mencatat kehadiran langsung dari HP.",
    color: "coral",
  },
];

const painPoints = [
  "Ada yang izin di grup, tetapi chat tertumpuk dan terlewat saat rekap.",
  "Mau tahu siapa yang belum bayar, harus mencari pesan lama dulu.",
  "Orang tua ingin bantu latihan di rumah, tetapi bingung harus mulai dari mana.",
];

const operationalGroups = [
  {
    title: "Pendaftaran dan absensi",
    items: [
      "Wali masuk dengan Google, membuat atau memilih profil anak, lalu mendaftarkan Rider lewat tautan komunitas. Rider langsung tercatat tanpa memilih kelas; admin menentukan kelas lewat roster.",
      "Pendaftaran mandiri dibuka owner setelah disetujui tim platform. Komunitas Trial tetap bisa dipakai admin tanpa persetujuan tersebut.",
      "Untuk kelas, wali scan QR yang ditampilkan Coach; Coach juga bisa mencatat kehadiran langsung. Untuk latihan bersama, wali RSVP Ikut lalu scan QR. Rider yang RSVP Ikut tetapi tidak scan tercatat Alpa dua jam setelah jadwal mulai.",
      "Wali dapat mengajukan izin atau sakit dari HP.",
    ],
  },
  {
    title: "Iuran dan kas",
    items: [
      "Buat tagihan per Rider dan pantau status lunas atau jatuh tempo.",
      "Wali mengirim bukti bayar; admin memeriksa dan mengonfirmasi pembayaran.",
      "Pesan pengingat siap dikirim lewat WhatsApp.",
      "Catat pemasukan dan pengeluaran, lampirkan bukti, lalu cetak laporan kas.",
    ],
  },
  {
    title: "Perlengkapan, lomba, dan pengumuman",
    items: [
      "Pantau stok, peminjaman perlengkapan kepada Rider, serta barang yang dipinjam atau disewa komunitas.",
      "Catat agenda dan hasil lomba Rider.",
      "Bagikan pengumuman untuk seluruh komunitas atau kelas tertentu.",
    ],
  },
];

const faqs = [
  {
    question: "Perlu install aplikasi?",
    answer:
      "Tidak perlu mengunduh dari Play Store. Buka pushbike.my.id di Chrome, lalu pilih “Instal aplikasi” atau “Tambahkan ke layar utama”. Di iPhone, buka lewat Safari, tekan Bagikan, lalu pilih “Tambah ke Layar Utama”.",
  },
  {
    question: "Bisa dipakai tanpa internet?",
    answer:
      "Belum. Absensi dan data lainnya perlu koneksi internet.",
  },
  {
    question: "Apakah iuran terpotong otomatis?",
    answer:
      "Tidak. Wali membayar seperti biasa, mengirim bukti bayar, lalu admin mengonfirmasi.",
  },
  {
    question: "Apakah komunitas lain bisa melihat data kami?",
    answer:
      "Tidak. Data setiap komunitas terpisah. Hasil Coaching Clinic hanya dibagikan ke komunitas asal jika wali mengizinkan.",
  },
  {
    question: "Bagaimana data setelah masa coba habis?",
    answer:
      "Data tidak dihapus otomatis. Komunitas masuk mode baca-saja: anggota tetap dapat melihat data, tetapi tidak dapat mengubahnya sampai langganan aktif kembali.",
  },
];

const steps = [
  [
    "01",
    "Daftarkan komunitas",
    "Buat akun komunitas dan mulai masa coba gratis 30 hari.",
  ],
  [
    "02",
    "Siapkan kelas",
    "Buat jadwal Latihan, pilih kurikulum, lalu undang Coach dan wali rider.",
  ],
  [
    "03",
    "Mulai latihan",
    "Catat kehadiran, beri penilaian, lalu wali dapat melihat progres Rider.",
  ],
];

const WHATSAPP_URL =
  "https://wa.me/6282169009990?text=Halo%2C%20saya%20ingin%20bertanya%20tentang%20Pushbike%20Academy.";

export default function Home() {
  return (
    <main className="overflow-x-clip bg-[#fbfaf7] text-[#17211e] dark:bg-[#0f1512] dark:text-[#edf2ee]">
      <header className="sticky top-0 z-40 mx-auto flex max-w-7xl items-center justify-between gap-3 bg-[#fbfaf7]/95 px-5 py-4 backdrop-blur supports-[backdrop-filter]:bg-[#fbfaf7]/85 dark:bg-[#0f1512]/95 dark:supports-[backdrop-filter]:bg-[#0f1512]/85 sm:px-8 lg:px-12 lg:py-3">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Pushbike Academy Indonesia beranda">
          <BrandLogo />
        </Link>
        <nav className="hidden items-center gap-8 text-sm font-semibold text-[#64716b] dark:text-[#9aa89e] md:flex" aria-label="Navigasi utama">
          <a href="#fitur" className="transition hover:text-[#17211e] dark:hover:text-[#edf2ee]">Fitur</a>
          <a href="#cara-kerja" className="transition hover:text-[#17211e] dark:hover:text-[#edf2ee]">Cara kerja</a>
          <a href="#harga" className="transition hover:text-[#17211e] dark:hover:text-[#edf2ee]">Harga</a>
          <a href="#faq" className="transition hover:text-[#17211e] dark:hover:text-[#edf2ee]">FAQ</a>
        </nav>
        <div className="hidden items-center gap-2 sm:gap-3 md:flex">
          <ThemeToggle />
          <Link href="/login" className="whitespace-nowrap rounded-xl bg-[#e76245] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#d65337] sm:px-5">Masuk</Link>
        </div>
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <details className="relative">
            <summary aria-label="Buka menu" className="flex size-10 cursor-pointer list-none items-center justify-center rounded-xl border border-[#e1e6df] bg-white text-[#34413b] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#edf2ee] [&::-webkit-details-marker]:hidden">
              <Menu aria-hidden="true" size={20} />
            </summary>
            <div className="absolute right-0 top-12 z-30 flex w-52 flex-col gap-1 rounded-2xl border border-[#e9ede6] bg-white p-2 shadow-xl dark:border-[#28352e] dark:bg-[#161f1b]">
              <a href="#fitur" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#46534d] hover:bg-[#f5f6f2] dark:text-[#d3dfd6] dark:hover:bg-[#1e2a23]">Fitur</a>
              <a href="#cara-kerja" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#46534d] hover:bg-[#f5f6f2] dark:text-[#d3dfd6] dark:hover:bg-[#1e2a23]">Cara kerja</a>
              <a href="#harga" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#46534d] hover:bg-[#f5f6f2] dark:text-[#d3dfd6] dark:hover:bg-[#1e2a23]">Harga</a>
              <a href="#faq" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#46534d] hover:bg-[#f5f6f2] dark:text-[#d3dfd6] dark:hover:bg-[#1e2a23]">FAQ</a>
              <div className="my-1 border-t border-[#edf0eb] dark:border-[#28352e]" />
              <Link href="/login" className="rounded-xl bg-[#e76245] px-4 py-3 text-sm font-bold text-white hover:bg-[#d65337]">Masuk</Link>
            </div>
          </details>
        </div>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-8 sm:px-8 sm:pb-20 sm:pt-12 lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-[1.04fr_.96fr] lg:gap-7 lg:px-12 lg:pb-4 lg:pt-2">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#dbe7da] bg-white/80 px-3.5 py-2 text-xs font-bold text-[#476b4c] shadow-sm dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#8fd18b] sm:text-sm">
            <span className="size-2 rounded-full bg-[#72a86f]" />
            Platform Komunitas Pushbike Indonesia
          </div>
          <h1 className="mt-4 max-w-2xl text-[2.75rem] font-black leading-[1.08] tracking-[-0.035em] sm:text-6xl lg:mt-3 lg:text-[3rem] xl:text-[3.25rem]">
            Pantau progres Rider, rapikan kas komunitas,{" "}
            <span className="text-[#e76245]">absen tinggal scan QR.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-[#64716b] dark:text-[#9aa89e] sm:text-lg sm:leading-8 lg:mt-4 lg:text-base lg:leading-7">
            Untuk Coach dan admin komunitas yang lelah merekap dari grup WhatsApp. Wali Rider juga bisa melihat progres anaknya.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row lg:mt-5">
            <Link href="/register" className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#e76245] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-12px_#bd4934] transition hover:-translate-y-0.5 hover:bg-[#d65337]">
              Coba gratis 30 hari <ArrowRight size={17} />
            </Link>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#d9ded8] bg-white px-6 text-sm font-bold text-[#34413b] transition hover:border-[#aab9aa] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#edf2ee] dark:hover:border-[#3c4f44]">
              <WhatsAppIcon /> Tanya via WhatsApp
            </a>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-[#64716b] dark:text-[#9aa89e] lg:mt-5 lg:gap-y-2 lg:text-xs">
            <span className="inline-flex items-center gap-2"><Check size={16} className="text-[#57945c] dark:text-[#7bc279]" /> Gratis 30 hari, Rider dan Coach tanpa batas</span>
            <span className="inline-flex items-center gap-2"><Check size={16} className="text-[#57945c] dark:text-[#7bc279]" /> Buka langsung dari HP</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[550px] lg:ml-auto">
          <div className="absolute -right-8 -top-10 size-40 rounded-full bg-[#f7d7a4]/55 blur-3xl dark:bg-[#e76245]/15" />
          <div className="absolute -bottom-12 -left-8 size-48 rounded-full bg-[#d3e8d2]/70 blur-3xl dark:bg-[#476b4c]/20" />
          <div className="relative min-w-0 rounded-[2rem] border border-white bg-[#e8efe6] p-3 shadow-[0_28px_80px_-32px_rgba(35,57,45,.35)] dark:border-[#28352e] dark:bg-[#1c2822] dark:shadow-none sm:p-5 lg:p-4">
            <div className="overflow-hidden rounded-[1.5rem] bg-white shadow-sm dark:bg-[#161f1b]">
              <div className="flex min-w-0 items-center justify-between gap-2 border-b border-[#edf0eb] px-4 py-4 dark:border-[#28352e] sm:px-7 lg:py-3 lg:px-5">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-[#68736b] dark:text-[#9aa89e]">Komunitas Anda</p>
                  <p className="mt-1 min-w-0 text-sm font-extrabold">Garuda Pushbike</p>
                </div>
                <span className="shrink-0 rounded-full bg-[#e8f3e7] px-3 py-1.5 text-[11px] font-bold text-[#3d7042] dark:bg-[#1f3423] dark:text-[#8fd18b]">Trial aktif</span>
              </div>
              <div className="grid min-w-0 grid-cols-2 gap-3 p-3 sm:gap-4 sm:p-6 lg:gap-3 lg:p-4">
                <div className="min-w-0 rounded-2xl bg-[#fff5eb] p-3 dark:bg-[#2a1f1a] sm:p-5 lg:p-4">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-white text-[#df7848] dark:bg-[#161f1b] dark:text-[#f08b5c]"><UsersRound size={18} /></div>
                  <p className="mt-4 text-2xl font-black tracking-tight">Rider</p>
                  <p className="mt-1 text-xs font-medium text-[#665e57] dark:text-[#c7b3a8]">Daftar Rider komunitas</p>
                </div>
                <div className="min-w-0 rounded-2xl bg-[#eff5ee] p-3 dark:bg-[#1a2820] sm:p-5 lg:p-4">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-white text-[#639165] dark:bg-[#161f1b] dark:text-[#8fd18b]"><CalendarCheck2 size={18} /></div>
                  <p className="mt-4 text-2xl font-black tracking-tight">Kelas</p>
                  <p className="mt-1 text-xs font-medium text-[#59675b] dark:text-[#a8beb0]">Jadwal dan absen</p>
                </div>
                <div className="col-span-2 min-w-0 rounded-2xl border border-[#edf0eb] p-3 dark:border-[#28352e] sm:p-5 lg:p-4">
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold">Nilai latihan</p>
                      <p className="mt-1 text-xs text-[#68736b] dark:text-[#9aa89e]">Kemampuan Rider per latihan</p>
                    </div>
                    <span className="shrink-0 rounded-xl bg-[#f4f7f1] px-2.5 py-2 text-[11px] font-bold text-[#536e53] dark:bg-[#1e2a23] dark:text-[#9bd598] sm:px-3 sm:text-xs">Contoh rapor</span>
                  </div>
                  <p className="mt-4 text-[10px] font-semibold text-[#68736b] dark:text-[#9aa89e]">Nilai kemampuan (%)</p>
                  <div aria-label="Contoh nilai kemampuan meningkat dari 22 ke 78 persen dalam tujuh latihan" className="mt-2 grid h-[104px] grid-cols-7 items-end gap-2 border-b border-[#dce5d9] px-1 dark:border-[#28352e] sm:gap-3 lg:h-[88px]">
                    {[22, 31, 38, 49, 57, 68, 78].map((value, index) => (
                      <div className="flex h-full min-w-0 flex-col items-center justify-end gap-1" key={index}>
                        <span className="text-[9px] font-semibold tabular-nums text-[#536e53] dark:text-[#9bd598]">{value}</span>
                        <div className="w-full rounded-t-md bg-[#6d9864]" style={{ height: `${value}%` }} />
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between text-[10px] font-medium text-[#68736b] dark:text-[#9aa89e]"><span>Latihan pertama</span><span>Latihan terbaru</span></div>
                </div>
                <div className="col-span-2 flex min-w-0 items-center gap-3 rounded-2xl bg-[#f8f7f1] p-3 dark:bg-[#1b2420] sm:p-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f1dfb9] text-[#806632] dark:bg-[#3a301c] dark:text-[#f4c66f]"><Heart size={18} /></div>
                  <div className="min-w-0"><p className="text-xs font-extrabold">Orang tua bisa ikut memantau</p><p className="mt-1 text-[11px] text-[#606c64] dark:text-[#9aa89e]">Nilai, catatan coach, dan saran latihan di rumah</p></div>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-2 flex justify-center sm:justify-start lg:mt-1">
            <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#dbe7da] bg-white px-3 py-2 text-xs font-bold text-[#476b4c] shadow-sm dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#8fd18b]"><ShieldCheck aria-hidden="true" size={16} />Data tiap komunitas terpisah</span>
          </div>
          <p className="mt-1 text-center text-[11px] text-[#68736b] dark:text-[#9aa89e] lg:text-[10px]">Contoh tampilan, bukan data komunitas sungguhan</p>
        </div>
      </section>

      <Suspense fallback={null}>
        <CommunityLogosStrip />
      </Suspense>

      <section className="border-y border-[#edf0e8] bg-white py-12 dark:border-[#28352e] dark:bg-[#131b17] sm:py-14">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <h2 className="mb-8 text-center text-2xl font-black tracking-[-.025em] sm:mb-10 sm:text-3xl">Pernah ngalamin ini?</h2>
          <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
            {painPoints.map((point) => (
              <p className="rounded-2xl border border-[#e9ede6] bg-[#fbfaf7] p-5 text-sm font-medium leading-6 text-[#46534d] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#c7d4cb]" key={point}>
                {point}
              </p>
            ))}
          </div>
          <p className="mx-auto mt-7 max-w-3xl text-center text-sm leading-6 text-[#748078] dark:text-[#9aa89e]">
            Di Pushbike Academy, semua catatan ada di satu tempat. Grup WhatsApp tetap dipakai untuk komunikasi, bukan sebagai buku absensi.
          </p>
        </div>
      </section>

      <section id="fitur" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-5">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#df6949]">Yang bikin beda</p>
          <h2 className="mx-auto mt-3 max-w-4xl text-3xl font-black tracking-[-.035em] sm:text-5xl lg:text-4xl">Catatan latihan dan urusan komunitas lebih tertata.</h2>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {features.map(({ icon: Icon, title, description, color }) => (
            <article key={title} className="rounded-[1.5rem] border border-[#e9ede6] bg-white p-6 dark:border-[#28352e] dark:bg-[#161f1b] sm:p-7">
              <span className={`flex size-12 items-center justify-center rounded-2xl ${color === "coral" ? "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]" : color === "blue" ? "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" : "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]"}`}><Icon size={22} /></span>
              <h3 className="mt-5 text-lg font-extrabold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#748078] dark:text-[#9aa89e]">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-white py-16 dark:bg-[#131b17] sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:items-center lg:px-12">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#6a9466] dark:text-[#8fd18b]">Progres Rider</p>
            <h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-4xl">Di rumah juga bisa lanjut latihan.</h2>
            <p className="mt-4 text-sm leading-7 text-[#748078] dark:text-[#9aa89e]">
              Coach menilai kemampuan Rider memakai kurikulum komunitas. Setelah penilaian disimpan, grafik progres ikut diperbarui.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Kurikulum sendiri", "Pakai template atau susun level, skill, dan target versi komunitas."],
              ["Catatan dan latihan rumah", "Coach memberi catatan dan saran latihan yang bisa diikuti wali."],
              ["Rapor Rider", "Wali dapat mencetak rapor atau menyimpannya sebagai PDF."],
            ].map(([title, description]) => (
              <article className="rounded-2xl border border-[#e9ede6] bg-[#fbfaf7] p-4 dark:border-[#28352e] dark:bg-[#161f1b]" key={title}>
                <h3 className="font-extrabold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#748078] dark:text-[#9aa89e]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#df6949]">Operasional komunitas</p>
          <h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-4xl">Urusan admin juga bisa dari HP.</h2>
        </div>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {operationalGroups.map(({ title, items }) => (
            <article className="rounded-[1.5rem] border border-[#e9ede6] bg-white p-5 dark:border-[#28352e] dark:bg-[#161f1b] sm:p-6" key={title}>
              <h3 className="text-lg font-extrabold">{title}</h3>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-[#64716b] dark:text-[#9aa89e]">
                {items.map((item) => <li className="flex gap-2" key={item}><Check aria-hidden="true" className="mt-1 shrink-0 text-[#57945c] dark:text-[#7bc279]" size={16} /><span>{item}</span></li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-[#eff4eb] py-16 dark:bg-[#131b17] sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <div className="max-w-3xl">
            <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#6a9466] dark:text-[#8fd18b]">Coaching Clinic</p>
            <h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-4xl">Mau bikin clinic? Bisa.</h2>
            <p className="mt-4 text-sm leading-7 text-[#64716b] dark:text-[#9aa89e]">
              Rider dari komunitas lain bisa mendaftar dan Coach tamu bisa diundang. Penilaian memakai rubrik khusus clinic. Dengan izin wali, hasilnya dapat dibagikan ke komunitas asal tanpa mengubah level Rider di sana.
            </p>
          </div>
        </div>
      </section>

      <section id="cara-kerja" className="bg-[#eff4eb] py-20 dark:bg-[#131b17] sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:items-end">
            <div><p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#6a9466] dark:text-[#8fd18b]">Cara kerja</p><h2 className="mt-4 text-3xl font-black tracking-[-.035em] sm:text-5xl">Mulainya sederhana.</h2></div>
            <p className="max-w-xl text-base leading-7 text-[#6e7c70] dark:text-[#9aa89e] lg:justify-self-end">Buat akun dari HP, siapkan kelas dan kurikulum komunitas, lalu mulai mencatat latihan.</p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map(([number, title, description]) => (
              <article key={number} className="rounded-[1.5rem] border border-white bg-white/80 p-6 dark:border-[#28352e] dark:bg-[#161f1b] sm:p-7">
                <p className="text-sm font-black tracking-[.18em] text-[#e36c4c]">{number}</p>
                <h3 className="mt-5 text-xl font-extrabold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#748078] dark:text-[#9aa89e]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="harga" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-6">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#df6949]">Paket &amp; biaya langganan</p>
          <h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-5xl lg:text-4xl">Bayar per komunitas, bukan per anak.</h2>
          <p className="mx-auto mt-3 max-w-3xl text-base leading-7 text-[#748078] dark:text-[#9aa89e] lg:text-sm lg:leading-6">
            Semua fitur aplikasi tersedia di setiap paket. Batas Rider dan Coach mengikuti paket; Paket Akademi juga mencakup pendampingan prioritas.
          </p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          <Suspense
            fallback={
              <p className="rounded-2xl border border-dashed border-[#d9ded8] bg-white p-6 text-center text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e] lg:col-span-3">
                Memuat informasi paket...
              </p>
            }
          >
            <PricingCards />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-sm text-[#748078] dark:text-[#9aa89e]">
          Pembayaran dikonfirmasi manual oleh tim kami. Butuh kapasitas di atas 200 Rider atau multi-cabang? Hubungi tim kami melalui{" "}
          <a
            href="https://racepushbike.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#e76245] underline-offset-4 hover:underline"
          >
            racepushbike.com
          </a>{" "}
          untuk paket khusus.
        </p>
      </section>

      <section id="faq" className="scroll-mt-24 border-y border-[#edf0e8] bg-white py-16 dark:border-[#28352e] dark:bg-[#131b17] sm:py-20">
        <div className="mx-auto max-w-4xl px-5 sm:px-8">
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#df6949]">FAQ</p>
            <h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-4xl">Pertanyaan yang sering ditanyakan.</h2>
          </div>
          <div className="mt-8 divide-y divide-[#e9ede6] dark:divide-[#28352e]">
            {faqs.map(({ question, answer }) => (
              <details className="group py-5" key={question}>
                <summary className="cursor-pointer list-none pr-6 font-extrabold marker:hidden">{question}</summary>
                <p className="mt-3 max-w-3xl text-sm leading-6 text-[#748078] dark:text-[#9aa89e]">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 rounded-[2rem] bg-[#203c30] px-7 py-10 text-white dark:border dark:border-[#2f5242] sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:px-14">
          <div className="max-w-2xl"><p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#b6d6a6]">Gratis 30 hari · satu komunitas per akun</p><h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-4xl">Coba dulu di latihan minggu ini.</h2><p className="mt-3 text-sm leading-6 text-white/80">Ajak Coach dan beberapa wali. Lihat apakah progres Rider, kas, dan absensi jadi lebih mudah dikelola.</p></div>
          <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href="/register" className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#f4c66f] px-6 text-sm font-extrabold text-[#26382c] transition hover:bg-[#ffda8c]">Coba gratis 30 hari <ArrowRight size={17} /></Link>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/40 px-6 text-sm font-extrabold text-white transition hover:bg-white/10"><WhatsAppIcon /> Tanya via WhatsApp</a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
async function CommunityLogosStrip() {
  await connection();
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return null;

  const { data: rows } = await adminClient
    .from("communities")
    .select("id, name, logo_url, settings")
    .is("archived_at", null)
    .not("approved_at", "is", null)
    .not("logo_url", "is", null)
    .order("name")
    .limit(24);

  const communities = (rows ?? [])
    .map((row) => {
      const logoUrl = typeof row.logo_url === "string" ? row.logo_url.trim() : "";
      if (!logoUrl) return null;
      const settingsObj = row.settings && typeof row.settings === "object" && !Array.isArray(row.settings)
        ? (row.settings as Record<string, unknown>)
        : {};
      const rawIg = typeof settingsObj.instagram_url === "string" ? settingsObj.instagram_url.trim() : "";
      const instagramUrl = /^https?:\/\//i.test(rawIg) ? rawIg : null;
      return { id: row.id, name: row.name, logoUrl, instagramUrl };
    })
    .filter((item): item is { id: string; name: string; logoUrl: string; instagramUrl: string | null } => Boolean(item));

  if (communities.length === 0) return null;

  return (
    <section aria-label="Komunitas yang sudah bergabung" className="border-t border-[#edf0e8] bg-[#f8faf7] py-8 dark:border-[#28352e] dark:bg-[#101713] sm:py-10">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <p className="text-center text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#5e6e63] dark:text-[#9aa89e]">
          Komunitas yang sudah bergabung
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          {communities.map((community) => {
            const content = (
              <div className="flex flex-col items-center gap-2">
                <div className="flex size-16 items-center justify-center overflow-hidden rounded-2xl border border-[#e3e9e1] bg-white p-2 shadow-sm transition group-hover:-translate-y-0.5 group-hover:border-[#476b4c] dark:border-[#28352e] dark:bg-[#161f1b]">
                  {/* Community logos are external Supabase Storage URLs */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={`Logo ${community.name}`}
                    className="max-h-full max-w-full object-contain"
                    src={community.logoUrl}
                  />
                </div>
                <span className="max-w-28 truncate text-[11px] font-semibold text-[#46534d] dark:text-[#c7d4cb]">
                  {community.name}
                </span>
              </div>
            );

            return community.instagramUrl ? (
              <a
                aria-label={`Instagram ${community.name}`}
                className="group rounded-2xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e76245]"
                href={community.instagramUrl}
                key={community.id}
                rel="noopener noreferrer"
                target="_blank"
                title={`Kunjungi Instagram ${community.name}`}
              >
                {content}
              </a>
            ) : (
              <div className="p-1" key={community.id} title={community.name}>
                {content}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function WhatsAppIcon() {
  return (
    <svg aria-hidden="true" className="size-5 fill-none stroke-current" viewBox="0 0 32 32">
      <path d="M16 3.5a12.4 12.4 0 0 0-10.7 18.7L4 28l6-1.6A12.4 12.4 0 1 0 16 3.5Z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      <path d="M11.2 9.8c.3-.6.7-.7 1.1-.7h.8c.3 0 .6.2.7.6l1 2.4c.1.3.1.6-.1.8l-.8 1c-.2.2-.2.5 0 .8.6 1 1.5 1.9 2.5 2.5.3.2.6.2.8 0l1-.8c.2-.2.5-.2.8-.1l2.4 1c.4.2.6.4.6.7v.8c0 .4-.1.8-.7 1.1-.7.4-1.6.6-2.5.4-1.2-.2-2.7-.9-4.3-2.2-1.3-1-2.4-2.4-3-3.7-.6-1.2-.8-2.3-.6-3.2.1-.6.2-1 .3-1.4Z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  );
}

async function PricingCards() {
  await connection();
  const supabase = await createClient();
  const { data: planRows } = await supabase.rpc("get_public_subscription_plans");
  const publicPlanRows = (planRows ?? []) as PublicPlanRow[];
  const pricingPlans = buildPublicPricingPlans(publicPlanRows);
  const communityPlan = publicPlanRows.find((row) => row.code === "komunitas");
  const communityRiderPrice =
    communityPlan?.max_riders && communityPlan.max_riders > 0 && communityPlan.monthly_price_idr !== null
      ? Number(communityPlan.monthly_price_idr) / communityPlan.max_riders
      : null;

  if (pricingPlans.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-[#d9ded8] bg-white p-6 text-center text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e] lg:col-span-3">
        Informasi paket belum dapat dimuat. Silakan coba lagi nanti.
      </p>
    );
  }

  return (
    <>
    {pricingPlans.map((plan) => (
    <article
      key={plan.code}
      className={`relative flex flex-col rounded-[1.75rem] border p-6 sm:p-8 lg:p-5 ${
        plan.highlighted
          ? "border-[#e76245] bg-white shadow-[0_24px_60px_-34px_rgba(231,98,69,.38)] dark:border-[#e76245] dark:bg-[#161f1b] dark:shadow-none"
          : "border-[#e9ede6] bg-white dark:border-[#28352e] dark:bg-[#161f1b]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-extrabold tracking-tight">{plan.name}</h3>
        {plan.badge && (
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
              plan.highlighted
                ? "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]"
                : "bg-[#eff5ee] text-[#476b4c] dark:bg-[#1c2b1e] dark:text-[#8fd18b]"
            }`}
          >
            {plan.badge}
          </span>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-baseline gap-2 lg:mt-3">
        {plan.monthlyPriceIdr === 0 ? (
          <span className="text-3xl font-black tracking-tight lg:text-2xl">Gratis</span>
        ) : (
          <>
            <span className="text-3xl font-black tracking-tight lg:text-2xl">
              {plan.monthlyPriceIdr !== null ? formatIdr(plan.monthlyPriceIdr) : "Custom"}
            </span>
            <span className="text-sm font-medium text-[#748078] dark:text-[#9aa89e]">/ bulan</span>
          </>
        )}
        {plan.regularMonthlyPriceIdr && plan.monthlyPriceIdr !== null && plan.regularMonthlyPriceIdr > plan.monthlyPriceIdr && (
          <span className="text-xs font-semibold text-[#89928b] line-through dark:text-[#7c8c82]">
            {formatIdr(plan.regularMonthlyPriceIdr)}
          </span>
        )}
      </div>

      <p className="mt-3 text-sm leading-6 text-[#748078] dark:text-[#9aa89e] lg:mt-2 lg:text-xs lg:leading-5">{plan.description}</p>

      <div className="mt-5 rounded-xl bg-[#f6f7f1] px-4 py-3 text-xs font-bold text-[#34413b] dark:bg-[#1b2420] dark:text-[#d3dfd6] lg:mt-3 lg:py-2">
        {plan.maxRidersLabel} · {plan.maxCoachesLabel}
      </div>

      <ul className="mt-5 flex-1 space-y-2.5 text-sm text-[#46534d] dark:text-[#c7d4cb] lg:mt-3 lg:space-y-1.5 lg:text-xs">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#57945c] dark:text-[#7bc279]" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Link
        href={plan.ctaHref}
        className="mt-7 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#e76245] px-5 text-sm font-bold text-white shadow-[0_10px_24px_-12px_#bd4934] transition hover:bg-[#d65337] lg:mt-4 lg:h-10"
      >
        {plan.ctaLabel} <ArrowRight size={16} />
      </Link>
    </article>
    ))}
    {communityRiderPrice !== null && Number.isFinite(communityRiderPrice) && (
      <p className="text-center text-sm text-[#748078] dark:text-[#9aa89e] lg:col-span-3">
        Paket Komunitas setara sekitar {formatIdr(Math.round(communityRiderPrice))} per Rider per bulan jika kapasitas penuh.
      </p>
    )}
    </>
  );
}
