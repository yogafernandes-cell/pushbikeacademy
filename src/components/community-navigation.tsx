"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import {
  ArrowLeftRight,
  BookOpenCheck,
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  Heart,
  Home,
  Landmark,
  Loader2,
  LogOut,
  Megaphone,
  MoreHorizontal,
  NotebookPen,
  Package,
  Settings,
  Trophy,
  UserCheck,
  UserCog,
  UsersRound,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand-logo";
import { InlineLoader } from "@/components/page-loader";
import { communityWorkspaceRoleLabel, type CommunityWorkspaceRole } from "@/lib/workspace-types";

function NavLogoutButton({ mobile = false }: { mobile?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button
        className={
          mobile
            ? "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-destructive transition duration-200 hover:translate-x-1 hover:bg-destructive hover:text-white active:scale-[0.98] disabled:opacity-60"
            : "flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-destructive transition duration-200 hover:translate-x-1 hover:bg-destructive hover:text-white active:scale-[0.98] disabled:opacity-60"
        }
        disabled={pending}
        type="submit"
      >
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" size={18} /> : <LogOut aria-hidden="true" size={18} />}
        <span>{pending ? "Keluar…" : "Keluar"}</span>
      </button>
      {pending && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm"
          role="status"
        >
          <InlineLoader label="Sedang keluar dari akun…" />
        </div>
      )}
    </>
  );
}

type CommunityNavigationProps = {
  communityId: string;
  communityName: string;
  activeRole: CommunityWorkspaceRole;
  availableRoles: string[];
  isAdmin: boolean;
  isCoach: boolean;
  isPlatformAdmin: boolean;
  isParent: boolean;
  isOwner: boolean;
};

type NavigationItem = {
  href: string;
  label: string;
  group: string;
  icon: LucideIcon;
  exact?: boolean;
};

function isActiveItem(pathname: string, item: NavigationItem, searchParams: ReturnType<typeof useSearchParams>) {
  if (item.exact) return pathname === item.href;
  const [itemPath, itemQuery] = item.href.split("?");
  if (itemQuery) {
    const expectedParams = new URLSearchParams(itemQuery);
    return pathname === itemPath && [...expectedParams].every(([key, value]) => searchParams.get(key) === value);
  }
  if (itemPath.endsWith("/inventory") && searchParams.has("tab")) return false;
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

export function CommunityNavigation({
  communityId,
  communityName,
  activeRole,
  availableRoles,
  isAdmin,
  isCoach,
  isPlatformAdmin,
  isParent,
  isOwner,
}: CommunityNavigationProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const currentUrl = searchParams.toString() ? `${pathname}?${searchParams.toString()}` : pathname;
  const navigatingHref = pendingHref && pendingHref !== currentUrl ? pendingHref : null;
  const base = `/communities/${communityId}`;
  const roleSummary = communityWorkspaceRoleLabel(activeRole);
  const canSwitchWorkspace = isPlatformAdmin || availableRoles.length > 1;
  const groups: { label: string; items: NavigationItem[] }[] = [
    { label: "Komunitas", items: [{ href: base, label: "Beranda", group: "Komunitas", icon: Home, exact: true }] },
    { label: "Anggota", items: [] },
    { label: "Latihan", items: [] },
    { label: "Aset", items: [] },
    { label: "Keuangan", items: [] },
    { label: "Lainnya", items: [] },
    { label: "Untuk wali", items: [] },
  ];
  const addItem = (group: string, href: string, label: string, icon: LucideIcon) => {
    const target = groups.find((candidate) => candidate.label === group);
    if (target && !groups.some((candidate) => candidate.items.some((item) => item.href === href))) {
      target.items.push({ href, label, group, icon });
    }
  };

  if (isAdmin) {
    addItem("Anggota", `${base}/students`, "Rider", UsersRound);
    addItem("Anggota", `${base}/registrations`, "Pendaftaran", UserCheck);
    addItem("Anggota", `${base}/members`, "Coach & wali", UserCog);
    addItem("Latihan", `${base}/classes`, "Kelas", CalendarDays);
    addItem("Latihan", `${base}/clinics`, "Coaching Clinic", UsersRound);
    addItem("Keuangan", `${base}/billing`, "Iuran", WalletCards);
    addItem("Keuangan", `${base}/cashbook`, "Kas komunitas", Landmark);
  }

  if (isAdmin) {
    addItem("Latihan", `${base}/training`, "Jadwal Latihan", CalendarDays);
    addItem("Latihan", `${base}/attendance`, "Absensi", CalendarCheck2);
    addItem("Latihan", `${base}/assessments`, "Penilaian", ClipboardCheck);
    addItem("Latihan", `${base}/coaching`, "Catatan Coach", NotebookPen);
    addItem("Latihan", `${base}/curriculum`, "Kurikulum", BookOpenCheck);
    addItem("Aset", `${base}/inventory`, "Inventaris", Package);
    addItem("Aset", `${base}/inventory?tab=community-borrowed`, "Peminjaman", Package);
    addItem("Lainnya", `${base}/announcements`, "Pengumuman", Megaphone);
    addItem("Lainnya", `${base}/coaches`, "Rekap Coach", UsersRound);
  }

  if (isCoach) {
    addItem("Latihan", `${base}/training`, "Jadwal Latihan", CalendarDays);
    addItem("Latihan", `${base}/attendance`, "Absensi", CalendarCheck2);
    addItem("Latihan", `${base}/assessments`, "Penilaian", ClipboardCheck);
    addItem("Latihan", `${base}/coaching`, "Catatan Coach", NotebookPen);
    addItem("Latihan", `${base}/progress`, "Progres Rider", Heart);
    addItem("Aset", `${base}/inventory`, "Inventaris", Package);
    addItem("Aset", `${base}/inventory?tab=community-borrowed`, "Peminjaman", Package);
    addItem("Lainnya", `${base}/announcements`, "Pengumuman", Megaphone);
    addItem("Lainnya", `${base}/races`, "Riwayat Lomba", Trophy);
    addItem("Lainnya", `${base}/coaches`, "Rekap mengajar saya", UsersRound);
  }

  if (isParent) {
    addItem("Untuk wali", "/children", "Profil anak", UsersRound);
    addItem("Untuk wali", `${base}/training`, "Latihan", CalendarDays);
    addItem("Untuk wali", `${base}/progress`, "Progres Rider", Heart);
    addItem("Untuk wali", `${base}/schedule`, "Jadwal dan kehadiran", CalendarDays);
    addItem("Untuk wali", `${base}/billing`, "Iuran", WalletCards);
    addItem("Untuk wali", `${base}/announcements`, "Pengumuman", Megaphone);
  }

  if (isOwner) {
    addItem("Lainnya", `${base}/settings`, "Pengaturan komunitas", Settings);
    addItem("Lainnya", `${base}/subscription`, "Langganan", CreditCard);
  }

  const visibleGroups = groups.filter((group) => group.items.length > 0);
  const allItems = visibleGroups.flatMap((group) => group.items);
  const quickItems = isAdmin
    ? [
        allItems.find((item) => item.href === base)!,
        allItems.find((item) => item.href === `${base}/training`)!,
        allItems.find((item) => item.href === `${base}/billing`)!,
        allItems.find((item) => item.href === `${base}/cashbook`)!,
        allItems.find((item) => item.href === `${base}/students`)!,
      ]
    : isCoach
      ? [
          allItems.find((item) => item.href === base)!,
          allItems.find((item) => item.href === `${base}/training`)!,
          allItems.find((item) => item.href === `${base}/assessments`)!,
          allItems.find((item) => item.href === `${base}/coaching`)!,
        ]
      : [
          allItems.find((item) => item.href === base)!,
          allItems.find((item) => item.href === `${base}/progress`)!,
          allItems.find((item) => item.href === `${base}/training`)!,
          allItems.find((item) => item.href === `${base}/billing`)!,
        ];

  const renderItems = (items: NavigationItem[], mobile = false) => items.map((item) => {
    const active = isActiveItem(pathname, item, searchParams);
    const isNavigating = navigatingHref === item.href;
    const selected = active || isNavigating;
    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={mobile
          ? `community-nav-item flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold transition duration-200 active:scale-[0.98] ${selected ? "community-nav-item-active ring-1 ring-[var(--community-coral)]/25 hover:translate-x-1 hover:bg-[#24402f] hover:text-white dark:hover:bg-[#2f5a41] dark:hover:text-white" : "text-foreground hover:translate-x-1 hover:bg-[#24402f] hover:text-white dark:hover:bg-[#2f5a41] dark:hover:text-white active:bg-primary/15"}`
          : `community-nav-item flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold transition duration-200 active:scale-[0.98] ${selected ? "community-nav-item-active hover:translate-x-1 hover:bg-[#24402f] hover:text-white dark:hover:bg-[#2f5a41] dark:hover:text-white" : "text-muted-foreground hover:translate-x-1 hover:bg-[#24402f] hover:text-white dark:hover:bg-[#2f5a41] dark:hover:text-white active:bg-primary/15"}`}
        href={item.href}
        key={item.href}
        onClick={() => {
          setPendingHref(item.href);
          setMenuOpen(false);
        }}
      >
        <item.icon aria-hidden="true" size={18} strokeWidth={selected ? 2.3 : 1.9} />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {isNavigating && <Loader2 aria-hidden="true" className="shrink-0 animate-spin" size={15} />}
      </Link>
    );
  });

  return (
    <>
      <aside className="community-theme fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-card text-foreground lg:flex print:hidden">
        <div className="border-b border-border px-4 py-4">
          <Link aria-label="Pushbike Academy, kembali ke beranda komunitas" className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" href={base}>
            <BrandLogo size="sm" />
          </Link>
          <p className="mt-4 truncate text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Komunitas aktif</p>
          <p className="mt-1 truncate text-base font-extrabold" title={communityName}>{communityName}</p>
          <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Mode aktif</p>
          <p className="mt-1 text-xs font-semibold leading-5 text-primary">{roleSummary}</p>
        </div>

        <nav aria-label="Navigasi komunitas" className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
          {visibleGroups.map((group) => (
            <section aria-label={group.label} key={group.label}>
              <h2 className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-foreground/75">{group.label}</h2>
              <div className="space-y-1">{renderItems(group.items)}</div>
            </section>
          ))}
        </nav>

        <div className="space-y-1 border-t border-border p-3">
          <Link className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground" href="/dashboard">
            <ArrowLeftRight aria-hidden="true" size={18} />
            {canSwitchWorkspace ? "Ganti peran / komunitas" : "Ganti komunitas"}
          </Link>
          <form action={signOut}>
            <NavLogoutButton />
          </form>
        </div>
      </aside>

      {menuOpen && <button aria-label="Tutup menu navigasi" className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setMenuOpen(false)} type="button" />}
      <div
        aria-labelledby="community-mobile-menu-title"
        aria-modal={menuOpen || undefined}
        className="community-theme fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 max-h-[65vh] overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground shadow-2xl lg:hidden"
        hidden={!menuOpen}
        id="community-mobile-menu"
        role="dialog"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-extrabold" id="community-mobile-menu-title">Menu komunitas</h2>
            <p className="truncate text-xs text-muted-foreground">{communityName}</p>
            <p className="mt-1 text-xs font-semibold text-primary">Mode aktif: {roleSummary}</p>
          </div>
          <button aria-label="Tutup menu navigasi" className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-border" onClick={() => setMenuOpen(false)} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <nav aria-label="Semua menu komunitas" className="space-y-4">
          {visibleGroups.map((group) => (
            <section key={group.label}>
              <h3 className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-foreground/75">{group.label}</h3>
              <div className="space-y-1">{renderItems(group.items, true)}</div>
            </section>
          ))}
        </nav>
        <div className="mt-4 space-y-1 border-t border-border pt-3">
          <Link
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-foreground transition hover:bg-muted active:scale-[0.98] active:bg-primary/15"
            href="/dashboard"
            onClick={() => {
              setPendingHref("/dashboard");
              setMenuOpen(false);
            }}
          >
            <ArrowLeftRight aria-hidden="true" size={18} /> {canSwitchWorkspace ? "Ganti peran / komunitas" : "Ganti komunitas"}
          </Link>
          <form action={signOut}>
            <NavLogoutButton mobile />
          </form>
        </div>
      </div>

      <nav aria-label="Navigasi utama mobile" className="community-theme fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 lg:hidden print:hidden">
        <div className="border-b border-border px-3 py-1 text-center text-[10px] font-semibold text-primary">
            <span className="block truncate" title={`${communityName} · Mode aktif: ${roleSummary}`}>
              {communityName} · Mode aktif: {roleSummary}
            </span>
        </div>
        <div className={`mx-auto grid max-w-md pb-[env(safe-area-inset-bottom)] ${isAdmin ? "grid-cols-6" : "grid-cols-5"}`}>
          {quickItems.map((item) => {
            const active = isActiveItem(pathname, item, searchParams);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={`community-nav-item flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition ${active ? "community-nav-item-active" : "text-muted-foreground hover:text-foreground"}`}
                href={item.href}
                key={item.href}
                onClick={() => setMenuOpen(false)}
              >
                <item.icon aria-hidden="true" size={20} strokeWidth={active ? 2.4 : 1.9} />
                <span className="max-w-full truncate">
                  {item.href === `${base}/training`
                    ? isAdmin ? "Jadwal" : "Latihan"
                    : isAdmin && item.href === `${base}/cashbook` ? "Kas" : item.label}
                </span>
              </Link>
            );
          })}
          <button
            aria-controls="community-mobile-menu"
            aria-expanded={menuOpen}
            className={`community-nav-item flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition active:scale-95 active:bg-muted ${menuOpen ? "community-nav-item-active" : "text-muted-foreground hover:text-foreground"}`}
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X aria-hidden="true" size={20} /> : <MoreHorizontal aria-hidden="true" size={20} />}
            <span>Lainnya</span>
          </button>
        </div>
      </nav>
    </>
  );
}
