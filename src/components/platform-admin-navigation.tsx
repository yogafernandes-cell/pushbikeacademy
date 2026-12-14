"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import {
  Bike,
  BookOpen,
  Building2,
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  CreditCard,
  Home,
  Loader2,
  LogOut,
  Megaphone,
  MoreHorizontal,
  Settings,
  UsersRound,
} from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { InlineLoader } from "@/components/page-loader";

type ActivePlatformPage = "communities" | "plans" | "billing" | "settings";

const primaryItems = [
  { key: "communities", href: "/platform/communities", label: "Beranda", icon: Home },
  { key: "communities", href: "/platform/communities#community-list", label: "Klub", icon: Building2 },
  { key: "plans", href: "/platform/plans", label: "Paket", icon: CreditCard },
  { key: "billing", href: "/platform/billing", label: "Tagihan", icon: ChartNoAxesColumnIncreasing },
] as const;

const settingsMenuItems = [
  { href: "/platform/announcements", label: "Pengumuman", icon: Megaphone },
  { href: "/platform/exercises", label: "Bank latihan", icon: ClipboardList },
  { href: "/platform/templates", label: "Template kurikulum", icon: BookOpen },
  { href: "/platform/guardians", label: "Wali & Rider", icon: UsersRound },
  { href: "/platform/audit-logs", label: "Log audit", icon: MoreHorizontal },
  { href: "/dashboard?stay=1", label: "Komunitas saya", icon: Bike },
] as const;

function PlatformLogoutButton() {
  const { pending } = useFormStatus();

  return (
    <>
      <button
        className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-destructive transition duration-200 hover:translate-x-1 hover:bg-destructive hover:text-white active:scale-[0.98] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />}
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

function SettingsLinks({
  pathname,
  navigatingHref,
  onSelect,
}: {
  pathname: string;
  navigatingHref: string | null;
  onSelect: (href: string) => void;
}) {
  return (
    <div className="space-y-1">
      {settingsMenuItems.map((item) => {
        const cleanHref = item.href.split("?")[0];
        const isCurrent = pathname === cleanHref || pathname.startsWith(`${cleanHref}/`);
        const isNavigating = navigatingHref === item.href;
        const selected = isCurrent || isNavigating;
        const Icon = item.icon;
        return (
          <Link
            aria-current={isCurrent ? "page" : undefined}
            className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition duration-200 active:scale-[0.98] ${
              selected
                ? "community-nav-item-active font-semibold ring-1 ring-[var(--community-coral)]/25 hover:translate-x-1 hover:bg-[#24402f] hover:text-white dark:hover:bg-[#2f5a41] dark:hover:text-white"
                : "text-foreground hover:translate-x-1 hover:bg-[#24402f] hover:text-white dark:hover:bg-[#2f5a41] dark:hover:text-white active:bg-primary/15"
            }`}
            href={item.href}
            key={item.href}
            onClick={() => onSelect(item.href)}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {isNavigating && <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin" />}
          </Link>
        );
      })}
      <form action={signOut}>
        <PlatformLogoutButton />
      </form>
    </div>
  );
}

export function PlatformAdminNavigation({ active }: { active: ActivePlatformPage }) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const navigatingHref = pendingHref && pendingHref !== pathname ? pendingHref : null;

  return (
    <>
      <nav aria-label="Navigasi Super Admin" className="hidden items-center gap-2 border-b border-border py-3 lg:flex">
        {primaryItems.map((item) => {
          const isActive = active === item.key && item.label !== "Klub";
          const Icon = item.icon;
          return (
            <Link
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
                isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
              href={item.href}
              key={item.label}
            >
              <Icon aria-hidden="true" className="size-4" />{item.label}
            </Link>
          );
        })}
        <details className="group relative ml-auto">
          <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-4 text-sm font-semibold transition [&::-webkit-details-marker]:hidden ${active === "settings" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground group-open:bg-muted group-open:text-foreground"}`}>
            <Settings aria-hidden="true" className="size-4" />Atur
          </summary>
          <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-border bg-card p-2 shadow-xl">
            <SettingsLinks navigatingHref={navigatingHref} onSelect={setPendingHref} pathname={pathname} />
          </div>
        </details>
      </nav>

      <nav aria-label="Navigasi Super Admin mobile" className="community-theme fixed inset-x-3 bottom-2 z-40 mx-auto max-w-md rounded-2xl border border-border bg-card/95 px-2 pt-1.5 shadow-lg backdrop-blur lg:hidden print:hidden">
        <div className="grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
          {primaryItems.map((item) => {
            const isActive = active === item.key && item.label !== "Klub";
            const Icon = item.icon;
            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-[10px] font-bold transition active:scale-95 ${isActive ? "text-[var(--community-coral-text)]" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"}`}
                href={item.href}
                key={item.label}
              >
                <Icon aria-hidden="true" className="size-4" />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
          <details className="group relative flex justify-center">
            <summary className={`flex min-h-12 w-full cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition active:scale-95 [&::-webkit-details-marker]:hidden ${active === "settings" ? "community-nav-item-active" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground group-open:community-nav-item-active"}`}>
              <Settings aria-hidden="true" className="size-4" /><span>Atur</span>
            </summary>
            <div className="absolute bottom-full right-0 mb-3 w-60 rounded-xl border border-border bg-card p-2 shadow-xl">
              <SettingsLinks navigatingHref={navigatingHref} onSelect={setPendingHref} pathname={pathname} />
            </div>
          </details>
        </div>
      </nav>
    </>
  );
}
