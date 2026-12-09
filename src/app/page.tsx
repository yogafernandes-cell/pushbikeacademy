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
  ArrowDown,
  ArrowRight,
  CalendarCheck2,
  ChartNoAxesCombined,
  Check,
  ClipboardList,
  Landmark,
  Heart,
  Layers3,
  Menu,
  PackageOpen,
  ShieldCheck,
  Trophy,
  UsersRound,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Pushbike Academy Indonesia | Kelola Komunitas & Progres Rider Lebih Profesional",
  description:
    "Platform manajemen komunitas pushbike untuk pendaftaran trial, kelas, absensi, iuran, kas, inventaris, kurikulum latihan, lomba, dan grafik perkembangan Rider.",
};

const features = [
  {
    icon: UsersRound,
    title: "Pendaftaran Online & Free Trial",
    description:
      "Orang tua yang sudah memiliki akun dapat memilih profil anak dan mendaftar ke kelas yang dibuka admin atau mengajukan sesi Free Trial.",
    color: "coral",
  },
  {
    icon: CalendarCheck2,
    title: "Kelas, Absensi & Rekap coach",
    description:
      "Atur jadwal kelas, catat kehadiran Rider langsung dari HP di lapangan, hingga pantau rekap sesi mengajar coach.",
    color: "blue",
  },
  {
    icon: ClipboardList,
    title: "Iuran & Tagihan Lebih Tertib",
    description:
      "Buat tagihan per Rider, pantau status lunas atau jatuh tempo, dan kirim pengingat WhatsApp tanpa repot rekap manual.",
    color: "yellow",
  },
  {
    icon: Landmark,
    title: "Kas Komunitas",
    description:
      "Catat pemasukan dan pengeluaran, pantau saldo serta ringkasan bulanan, lampirkan bukti transaksi, dan cetak laporan kas.",
    color: "blue",
  },
  {
    icon: PackageOpen,
    title: "Inventaris & Barang Pinjaman",
    description:
      "Pantau stok dan peminjaman perlengkapan kepada Rider, serta catat barang yang komunitas pinjam atau sewa untuk event.",
    color: "green",
  },
  {
    icon: Layers3,
    title: "Kurikulum Fleksibel Tiap komunitas",
    description:
      "Gunakan template kurikulum bawaan atau susun sendiri level, skill, dan target penilaian sesuai standar komunitas Anda.",
    color: "green",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Grafik Progres & Rapor PDF",
    description:
      "Grafik perkembangan dan rekor pribadi diperbarui otomatis setelah penilaian tersimpan. Orang tua dapat mencetak rapor atau menyimpannya sebagai PDF melalui dialog cetak browser.",
    color: "purple",
  },
  {
    icon: Trophy,
    title: "Lomba, Pengumuman & Latihan Rumah",
    description:
      "Catat agenda dan prestasi lomba Rider, bagikan pengumuman resmi per kelas, serta kirim rekomendasi latihan di rumah.",
    color: "pink",
  },
];

const steps = [
  [
    "01",
    "Daftarkan Komunitas Anda",
    "Buat akun komunitas dalam hitungan menit, aktifkan masa coba gratis 30 hari, dan undang coach.",
  ],
  [
    "02",
    "Kelola Kelas & Latihan",
    "Buka pendaftaran kelas atau Free Trial, susun kurikulum, dan catat absensi langsung dari HP saat latihan.",
  ],
  [
    "03",
    "Tunjukkan Hasil ke Orang Tua",
    "Bagikan grafik progres, catatan coach, riwayat lomba, dan rapor PDF agar orang tua makin percaya pada komunitas Anda.",
  ],
];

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
          <a href="#untuk-siapa" className="transition hover:text-[#17211e] dark:hover:text-[#edf2ee]">Untuk siapa</a>
        </nav>
        <div className="hidden items-center gap-2 sm:gap-3 md:flex">
          <ThemeToggle />
          <Link href="/login" className="whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold text-[#46534d] transition hover:bg-white dark:text-[#d3dfd6] dark:hover:bg-[#161f1b] sm:px-4">Masuk</Link>
          <Link href="/register" className="whitespace-nowrap rounded-xl bg-[#e76245] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#d65337] sm:px-5">Coba gratis</Link>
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
              <a href="#untuk-siapa" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#46534d] hover:bg-[#f5f6f2] dark:text-[#d3dfd6] dark:hover:bg-[#1e2a23]">Untuk siapa</a>
              <div className="my-1 border-t border-[#edf0eb] dark:border-[#28352e]" />
              <Link href="/login" className="rounded-xl px-4 py-3 text-sm font-bold text-[#46534d] hover:bg-[#f5f6f2] dark:text-[#d3dfd6] dark:hover:bg-[#1e2a23]">Masuk</Link>
              <Link href="/register" className="whitespace-nowrap rounded-xl bg-[#e76245] px-4 py-3 text-sm font-bold text-white hover:bg-[#d65337]">Coba gratis</Link>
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
            Ubah latihan komunitas jadi terukur,<br className="hidden sm:block" />
            <span className="text-[#e76245]">tanpa ribet rekap manual.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-[#64716b] dark:text-[#9aa89e] sm:text-lg sm:leading-8 lg:mt-4 lg:text-base lg:leading-7">
            Kelola pendaftaran trial, jadwal kelas, evaluasi skill Rider, serta pantau grafik perkembangan Rider yang update otomatis.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row lg:mt-5">
            <Link href="/register" className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#e76245] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-12px_#bd4934] transition hover:-translate-y-0.5 hover:bg-[#d65337]">
              Mulai Trial Gratis 30 Hari <ArrowRight size={17} />
            </Link>
            <a href="#fitur" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#d9ded8] bg-white px-6 text-sm font-bold text-[#34413b] transition hover:border-[#aab9aa] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#edf2ee] dark:hover:border-[#3c4f44]">
              Lihat fitur utama <ArrowDown size={16} />
            </a>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-[#64716b] dark:text-[#9aa89e] lg:mt-5 lg:gap-y-2 lg:text-xs">
            <span className="inline-flex items-center gap-2"><Check size={16} className="text-[#57945c] dark:text-[#7bc279]" /> Gratis 30 hari tanpa batas Rider</span>
            <span className="inline-flex items-center gap-2"><Check size={16} className="text-[#57945c] dark:text-[#7bc279]" /> Siap dipakai di HP saat latihan di lapangan</span>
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

      <section id="untuk-siapa" className="border-y border-[#edf0e8] bg-white py-12 dark:border-[#28352e] dark:bg-[#131b17] sm:py-14">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <h2 className="mb-8 text-center text-2xl font-black tracking-[-.025em] sm:mb-10 sm:text-3xl">Satu sistem untuk komunitas, coach, dan orang tua.</h2>
          <div className="grid gap-7 sm:grid-cols-3 sm:gap-8">
            {[
              ["Admin komunitas", "Terima pendaftaran dan trial, kelola kelas, pantau iuran dan kas, serta atur inventaris tanpa rekap manual."],
              ["coach di lapangan", "Isi absensi dengan cepat lewat HP, nilai skill Rider sesuai kurikulum, catat prestasi lomba, dan beri saran latihan."],
              ["Orang tua Rider", "Pantau jadwal latihan, kehadiran, tagihan iuran, serta lihat grafik perkembangan anak yang diperbarui otomatis dan cetak rapornya."],
            ].map(([title, description], index) => (
              <div className="flex gap-4" key={title}>
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${index === 0 ? "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]" : index === 1 ? "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" : "bg-[#f4effa] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]"}`}>
                  {index === 0 ? <UsersRound size={20} /> : index === 1 ? <ClipboardList size={20} /> : <Heart size={20} />}
                </span>
                <div><h3 className="font-extrabold">{title}</h3><p className="mt-1.5 max-w-xs text-sm leading-6 text-[#748078] dark:text-[#9aa89e]">{description}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="fitur" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-5">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#df6949]">Fitur utama komunitas pushbike</p>
          <h2 className="mx-auto mt-3 max-w-4xl text-3xl font-black tracking-[-.035em] sm:text-5xl lg:text-4xl">Semua operasional komunitas lebih rapi, rider makin percaya diri.</h2>
          <p className="mx-auto mt-3 max-w-3xl text-base leading-7 text-[#748078] dark:text-[#9aa89e] lg:text-sm lg:leading-6">Dari calon Rider daftar Free Trial sampai evaluasi perkembangan skill dan hasil lomba, semuanya tercatat otomatis.</p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, description, color }) => (
            <article key={title} className="rounded-[1.5rem] border border-[#e9ede6] bg-white p-6 transition hover:-translate-y-1 hover:border-[#d5e0d2] hover:shadow-[0_18px_40px_-28px_rgba(35,57,45,.3)] dark:border-[#28352e] dark:bg-[#161f1b] dark:hover:border-[#3c4f44] dark:hover:shadow-none sm:p-7 lg:p-4">
              <span className={`flex size-12 items-center justify-center rounded-2xl lg:size-10 ${color === "coral" ? "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]" : color === "blue" ? "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" : color === "yellow" ? "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]" : color === "green" ? "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" : color === "purple" ? "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" : "bg-[#faedf0] text-[#bf6376] dark:bg-[#331d22] dark:text-[#e88a9d]"}`}><Icon size={22} /></span>
              <h3 className="mt-5 text-lg font-extrabold tracking-tight lg:mt-3 lg:text-base">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#748078] dark:text-[#9aa89e] lg:mt-1.5 lg:text-xs lg:leading-5">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="cara-kerja" className="bg-[#eff4eb] py-20 dark:bg-[#131b17] sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:items-end">
            <div><p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#6a9466] dark:text-[#8fd18b]">Siap jalan dalam 5 menit</p><h2 className="mt-4 text-3xl font-black tracking-[-.035em] sm:text-5xl">Mulai rapikan komunitas Anda hari ini.</h2></div>
            <p className="max-w-xl text-base leading-7 text-[#6e7c70] dark:text-[#9aa89e] lg:justify-self-end">Tidak perlu instalasi rumit. Buat akun komunitas, pakai template kurikulum yang tersedia, dan langsung undang coach serta orang tua.</p>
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
          <h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-5xl lg:text-4xl">Biaya flat per komunitas, bukan per anak.</h2>
          <p className="mx-auto mt-3 max-w-3xl text-base leading-7 text-[#748078] dark:text-[#9aa89e] lg:text-sm lg:leading-6">
            Mulai gratis 30 hari penuh. Setelah masa uji coba selesai, pilih paket sesuai jumlah Rider aktif dan coach di komunitas Anda.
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
          Butuh kapasitas di atas 200 Rider atau multi-cabang? Hubungi tim kami melalui{" "}
          <a
            href="https://racepushbike.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#e76245] underline-offset-4 hover:underline"
          >
            racepushbike.com
          </a>{" "}
          untuk paket khusus. Pembayaran langganan dikonfirmasi manual oleh Super Admin.
        </p>
      </section>

      <section className="px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 rounded-[2rem] bg-[#203c30] px-7 py-10 text-white dark:border dark:border-[#2f5242] sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:px-14">
          <div className="max-w-2xl"><p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#b6d6a6]">Gratis 30 hari penuh · satu komunitas per akun</p><h2 className="mt-3 text-3xl font-black tracking-[-.035em] sm:text-4xl">Siap bikin komunitas pushbike Anda naik kelas?</h2><p className="mt-3 text-sm leading-6 text-white/80">Daftar sekarang dan rasakan kemudahan mengelola kelas, pendaftaran trial, iuran, hingga rapor Rider selama 30 hari tanpa biaya.</p></div>
          <Link href="/register" className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#f4c66f] px-6 text-sm font-extrabold text-[#26382c] transition hover:bg-[#ffda8c]">Mulai Gratis Sekarang <ArrowRight size={17} /></Link>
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

async function PricingCards() {
  await connection();
  const supabase = await createClient();
  const { data: planRows } = await supabase.rpc("get_public_subscription_plans");
  const pricingPlans = buildPublicPricingPlans((planRows ?? []) as PublicPlanRow[]);

  if (pricingPlans.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-[#d9ded8] bg-white p-6 text-center text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e] lg:col-span-3">
        Informasi paket belum dapat dimuat. Silakan coba lagi nanti.
      </p>
    );
  }

  return pricingPlans.map((plan) => (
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
  ));
}
