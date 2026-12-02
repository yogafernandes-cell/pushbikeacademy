import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import {
  ArrowRight,
  Bike,
  BookOpenCheck,
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  CreditCard,
  Heart,
  Landmark,
  Megaphone,
  NotebookPen,
  Package,
  Settings,
  Trophy,
  UserCheck,
  UserCog,
  UsersRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/server";
import { isCommunityOwner } from "@/lib/communities/owner";
import { getTrialState, type CommunityStatus } from "@/lib/trial";

export const metadata: Metadata = {
  title: "Komunitas | Pushbike Academy Indonesia",
};

function getWeekStartIso() {
  return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
}

export default function CommunityPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat komunitas…" />}>
      <CommunityContent params={params} />
    </Suspense>
  );
}

async function CommunityContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name, slug, logo_url, status, trial_started_at, trial_ends_at, settings")
      .eq("id", communityId)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
  ]);

  if (!community || !memberships?.length) notFound();
  const isAdmin = memberships.some((membership) => membership.role === "admin");
  const isStaff = memberships.some((membership) => membership.role === "admin" || membership.role === "coach");
  const isParent = memberships.some((membership) => membership.role === "parent");
  const roles = memberships.map((membership) => membership.role).join(", ");

  const trialState = getTrialState(community.status as CommunityStatus, community.trial_ends_at);
  const route = `/communities/${communityId}`;

  const weekStartIso = getWeekStartIso();
  const [
    { count: activeRidersCount },
    { count: pendingRegistrationsCount },
    { count: unpaidInvoicesCount },
    { count: pendingProofInvoicesCount },
    { count: weeklyAttendanceCount },
    isOwner,
    { data: platformAnnouncements },
  ] = await Promise.all([
    isStaff
      ? supabase
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("is_active", true)
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("registrations")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "pending_verification")
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "unpaid")
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "unpaid")
        .not("proof_path", "is", null)
      : Promise.resolve({ count: 0 }),
    isStaff
      ? supabase
        .from("attendances")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "present")
        .gte("created_at", weekStartIso)
      : Promise.resolve({ count: 0 }),
    isAdmin ? isCommunityOwner(supabase, communityId, userId) : Promise.resolve(false),
    isAdmin
      ? supabase
          .from("platform_announcements")
          .select("id, title, content")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(2)
      : Promise.resolve({ data: [] }),
  ]);
  type MenuItem = {
    href: string;
    title: string;
    icon: LucideIcon;
    iconStyle: string;
    badge?: number;
  };
  type MenuGroup = {
    label: string;
    items: MenuItem[];
  };

  const pendingRegBadge = (pendingRegistrationsCount ?? 0) > 0 ? (pendingRegistrationsCount ?? 0) : undefined;

  const staffGroups: MenuGroup[] = [];
  if (isStaff) {
    // Urutan: kerjaan harian (Latihan, Anggota/Pendaftaran, Komunikasi) di atas
    const latihanItems: MenuItem[] = [
      { href: `${route}/training`, title: "Latihan komunitas", icon: CalendarDays, iconStyle: "bg-[#eaf4e9] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/attendance`, title: "Absensi", icon: CalendarCheck2, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
      { href: `${route}/assessments`, title: "Penilaian", icon: ClipboardCheck, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
      { href: `${route}/coaching`, title: "Catatan dan latihan", icon: NotebookPen, iconStyle: "bg-[#faedf0] text-[#bf6376] dark:bg-[#331d22] dark:text-[#e88a9d]" },
      { href: `${route}/curriculum`, title: "Kurikulum", icon: BookOpenCheck, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/progress`, title: "Progres Rider", icon: Heart, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/races`, title: "Riwayat Lomba", icon: Trophy, iconStyle: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]" },
      { href: `${route}/inventory`, title: "Inventaris", icon: Package, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
      { href: `${route}/inventory?tab=community-borrowed`, title: "Dipinjam komunitas", icon: Package, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
    ];
    if (!isAdmin) {
      staffGroups.push({
        label: "Pribadi",
        items: [
          { href: `${route}/coaches`, title: "Rekap Mengajar Saya", icon: UsersRound, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        ],
      });
    }

    if (isAdmin) {
      latihanItems.unshift({ href: `${route}/classes`, title: "Kelas", icon: CalendarDays, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" });
    }

    if (!isAdmin) {
      staffGroups.push({
        label: "Pribadi",
        items: [
          { href: `${route}/coaches`, title: "Rekap Mengajar Saya", icon: UsersRound, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        ],
      });
    }

    if (isAdmin) {
      staffGroups.push({
        label: "Anggota",
        items: [
          { href: `${route}/registrations`, title: "Pendaftaran", icon: UserCheck, iconStyle: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]", badge: pendingRegBadge },
          { href: `${route}/students`, title: "Rider", icon: UsersRound, iconStyle: "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]" },
          { href: `${route}/members`, title: "Coach & Wali", icon: UserCog, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
        ],
      });
    }

    staffGroups.push({ label: "Latihan", items: latihanItems });

    staffGroups.push({
      label: "Komunikasi",
      items: [
        { href: `${route}/announcements`, title: "Pengumuman", icon: Megaphone, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      ],
    });

    if (!isAdmin) {
      staffGroups.push({
        label: "Pribadi",
        items: [
          { href: `${route}/coaches`, title: "Rekap Mengajar Saya", icon: UsersRound, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        ],
      });
    }

    if (isAdmin) {
      const pendingProofBadge = (pendingProofInvoicesCount ?? 0) > 0 ? (pendingProofInvoicesCount ?? 0) : undefined;
      const keuanganItems: MenuItem[] = [
        { href: `${route}/billing`, title: "Iuran", icon: WalletCards, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]", badge: pendingProofBadge },
      ];
      if (isOwner) {
        keuanganItems.push({ href: `${route}/cashbook`, title: "Kas Komunitas", icon: Landmark, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" });
      }
      staffGroups.push({ label: "Keuangan", items: keuanganItems });

      const pengaturanItems: MenuItem[] = [
        { href: `${route}/coaches`, title: "Rekap Coach", icon: UsersRound, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
      ];
      if (isOwner) {
        pengaturanItems.push(
          { href: `${route}/settings`, title: "Pengaturan komunitas", icon: Settings, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
          { href: `${route}/subscription`, title: "Paket", icon: CreditCard, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]" },
        );
      }
      staffGroups.push({ label: "Pengaturan", items: pengaturanItems });
    }
  }

  const parentItems: MenuItem[] = [];
  if (isParent) {
    parentItems.push(
      { href: `${route}/training`, title: "Latihan komunitas", icon: CalendarDays, iconStyle: "bg-[#eaf4e9] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/progress`, title: "Progres Rider", icon: Heart, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/schedule`, title: "Jadwal dan kehadiran", icon: Clock, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
      { href: `${route}/billing`, title: "Iuran", icon: WalletCards, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]" },
      { href: `${route}/announcements`, title: "Pengumuman", icon: Megaphone, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
    );
  }

  const settingsObj = community.settings && typeof community.settings === "object" && !Array.isArray(community.settings)
    ? (community.settings as Record<string, unknown>)
    : {};
  const rawContactPhone = typeof settingsObj.contact_phone === "string" ? settingsObj.contact_phone.trim() : "";
  const contactDigits = rawContactPhone.replace(/\D/g, "");
  const normalizedPhone = contactDigits
    ? (contactDigits.startsWith("0") ? `62${contactDigits.slice(1)}` : contactDigits.startsWith("8") ? `62${contactDigits}` : contactDigits)
    : "";
  const adminWhatsAppUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(`Halo admin ${community.name}, saya wali Rider ingin bertanya.`)}`
    : null;

  const primaryAction = isAdmin
    ? { href: `${route}/students`, label: "Kelola data Rider" }
    : isStaff
      ? { href: `${route}/attendance`, label: "Buka absensi" }
      : { href: `${route}/progress`, label: "Lihat progres Rider" };

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-3 text-foreground sm:px-8 sm:py-5">
      <div className="mx-auto max-w-7xl">
        <header className="flex items-center justify-between gap-3 py-1">
          <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold tracking-tight sm:hidden" href="/dashboard">
            <BrandLogo size="sm" />
          </Link>
          <ThemeToggle />
        </header>

        <section className="pb-10 pt-3 sm:pb-14 sm:pt-5">
          <div className="relative isolate overflow-hidden rounded-3xl bg-[#203c30] p-4 text-white shadow-[0_20px_50px_-30px_rgba(35,57,45,.5)] dark:border dark:border-[#2f5242] dark:shadow-none sm:p-6 lg:grid lg:grid-cols-[1fr_260px] lg:items-center lg:gap-8 lg:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 -z-10 size-72 rounded-full bg-[#e76245]/25 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/3 -z-10 size-80 rounded-full bg-[#b6d6a6]/15 blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-3">
                {community.logo_url && <Image alt={`Logo ${community.name}`} className="size-11 shrink-0 rounded-xl bg-white object-contain p-1 sm:size-14" height={56} src={community.logo_url} unoptimized width={56} />}
                <h1 className="max-w-3xl break-words text-[30px] font-black leading-[1.1] tracking-[-.04em] sm:text-4xl">{community.name}</h1>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold capitalize text-white/90">Peran: {roles}</span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90">{trialState.label}</span>
              </div>
              <div className="mt-4">
                <Link className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f4c66f] px-4 text-sm font-extrabold text-[#26382c] transition hover:bg-[#ffda8c] sm:w-auto" href={primaryAction.href}>
                  {primaryAction.label} <ArrowRight size={16} />
                </Link>
              </div>
            </div>
            <div className="relative mt-8 hidden rounded-[1.5rem] border border-white/10 bg-white/[.06] p-6 lg:block">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-[#e76245] text-white shadow-lg shadow-black/15"><Bike size={30} /></span>
              <p className="mt-6 text-xs font-extrabold uppercase tracking-[.17em] text-white/50">Komunitas Anda</p>
              <p className="mt-2 break-all text-lg font-extrabold">/{community.slug}</p>
              <div className="mt-6 border-t border-white/10 pt-4">
                <p className="text-xs text-white/50">Trial dimulai</p>
                <p className="mt-1 text-sm font-bold text-white/90">{new Date(community.trial_started_at).toLocaleDateString("id-ID")}</p>
              </div>
            </div>
          </div>

          {trialState.isReadOnly && (
            <p className="mt-4 rounded-2xl border border-[#edc977] bg-[#fff8e7] p-4 text-sm leading-6 text-[#755b1f] dark:border-[#634c1c] dark:bg-[#2a2211] dark:text-[#f5d58b]">
              Komunitas ini dalam mode baca saja. Data tetap tersimpan, tetapi perubahan tidak dapat dilakukan.
            </p>
          )}

          {isAdmin && platformAnnouncements && platformAnnouncements.length > 0 && (
            <div className="mt-4 space-y-2">
              {platformAnnouncements.map((item) => (
                <div className="rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm" key={item.id}>
                  <p className="font-bold text-primary">{item.title}</p>
                  <p className="mt-0.5 text-muted-foreground">{item.content}</p>
                </div>
              ))}
            </div>
          )}

          {isStaff && (
            <div aria-label="Ringkasan komunitas" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              {isAdmin && (
                <>
                  <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/students`}>
                    <p className="text-[11px] font-medium text-muted-foreground">Rider aktif</p>
                    <p className="mt-0.5 text-lg font-extrabold">{activeRidersCount ?? 0}</p>
                  </Link>
                  <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/registrations`}>
                    <p className="text-[11px] font-medium text-muted-foreground">Perlu verifikasi</p>
                    <p className={`mt-0.5 text-lg font-extrabold ${(pendingRegistrationsCount ?? 0) > 0 ? "text-primary" : ""}`}>
                      {pendingRegistrationsCount ?? 0}
                    </p>
                  </Link>
                  <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/billing`}>
                    <p className="text-[11px] font-medium text-muted-foreground">Iuran belum lunas</p>
                    <p className="mt-0.5 text-lg font-extrabold">{unpaidInvoicesCount ?? 0}</p>
                  </Link>
                </>
              )}
              {!isAdmin && (
                <div className="rounded-2xl border border-border bg-card px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">Rider aktif</p>
                  <p className="mt-0.5 text-lg font-extrabold">{activeRidersCount ?? 0}</p>
                </div>
              )}
              <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/attendance`}>
                <p className="text-[11px] font-medium text-muted-foreground">Hadir 7 hari</p>
                <p className="mt-0.5 text-lg font-extrabold">{weeklyAttendanceCount ?? 0}</p>
              </Link>
            </div>
          )}

          <section aria-labelledby="operations-heading" className="mt-6 space-y-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]" id="operasional">
            {isStaff && (
              <div className="space-y-5">
                {isParent && (
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-primary" id="operations-heading">
                    {isAdmin ? "Untuk Admin" : "Untuk Coach"}
                  </h2>
                )}
                {!isParent && (
                  <h2 className="sr-only" id="operations-heading">Menu Operasional</h2>
                )}
                {staffGroups.map((group) => (
                  <div className="space-y-2.5" key={group.label}>
                    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">{group.label}</h3>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-3">
                      {group.items.map(({ href, title, icon: Icon, iconStyle, badge }) => (
                        <Link
                          className="group relative flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition hover:border-[#e76245]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e76245]"
                          href={href}
                          key={title}
                        >
                          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                            <Icon size={19} />
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-bold leading-tight tracking-tight group-hover:text-[#d65337] dark:group-hover:text-[#f08b5c]">
                            {title}
                          </span>
                          {badge !== undefined && (
                            <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                              {badge}
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isParent && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-primary" id={isStaff ? undefined : "operations-heading"}>
                    Untuk Orang Tua
                  </h2>
                  {adminWhatsAppUrl && (
                    <a
                      className="inline-flex min-h-9 items-center rounded-xl border border-emerald-600/30 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200"
                      href={adminWhatsAppUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Chat WhatsApp Admin
                    </a>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-3">
                  {parentItems.map(({ href, title, icon: Icon, iconStyle }) => (
                    <Link
                      className="group flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition hover:border-[#e76245]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e76245]"
                      href={href}
                      key={title}
                    >
                      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                        <Icon size={19} />
                      </span>
                      <span className="min-w-0 flex-1 text-sm font-bold leading-tight tracking-tight group-hover:text-[#d65337] dark:group-hover:text-[#f08b5c]">
                        {title}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
