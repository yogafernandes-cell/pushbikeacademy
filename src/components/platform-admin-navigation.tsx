import Link from "next/link";
import {
  Bike,
  BookOpen,
  Building2,
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  CreditCard,
  Home,
  Megaphone,
  MoreHorizontal,
  Settings,
} from "lucide-react";
import { signOut } from "@/app/actions/auth";

type ActivePlatformPage = "communities" | "plans" | "billing" | "settings";

const primaryItems = [
  { key: "communities", href: "/platform/communities", label: "Beranda", icon: Home },
  { key: "communities", href: "/platform/communities#community-list", label: "Klub", icon: Building2 },
  { key: "plans", href: "/platform/plans", label: "Paket", icon: CreditCard },
  { key: "billing", href: "/platform/billing", label: "Tagihan", icon: ChartNoAxesColumnIncreasing },
] as const;

function SettingsLinks() {
  const itemClass = "flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-muted";

  return (
    <>
      <Link className={itemClass} href="/platform/announcements"><Megaphone aria-hidden="true" className="size-4" />Pengumuman</Link>
      <Link className={itemClass} href="/platform/exercises"><ClipboardList aria-hidden="true" className="size-4" />Bank latihan</Link>
      <Link className={itemClass} href="/platform/templates"><BookOpen aria-hidden="true" className="size-4" />Template kurikulum</Link>
      <Link className={itemClass} href="/platform/audit-logs"><MoreHorizontal aria-hidden="true" className="size-4" />Log audit</Link>
      <Link className={itemClass} href="/dashboard?stay=1"><Bike aria-hidden="true" className="size-4" />Komunitas saya</Link>
      <form action={signOut}>
        <button className="min-h-11 w-full rounded-lg px-3 text-left text-sm font-semibold text-destructive hover:bg-muted" type="submit">Keluar</button>
      </form>
    </>
  );
}

export function PlatformAdminNavigation({ active }: { active: ActivePlatformPage }) {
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
          <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-4 text-sm font-semibold transition [&::-webkit-details-marker]:hidden ${active === "settings" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
            <Settings aria-hidden="true" className="size-4" />Atur
          </summary>
          <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-border bg-card p-2 shadow-xl">
            <SettingsLinks />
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
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-[10px] font-bold transition ${isActive ? "text-[var(--community-coral-text)]" : "text-muted-foreground hover:text-foreground"}`}
                href={item.href}
                key={item.label}
              >
                <Icon aria-hidden="true" className="size-4" />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
          <details className="group relative flex justify-center">
            <summary className={`flex min-h-12 cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold [&::-webkit-details-marker]:hidden ${active === "settings" ? "text-[var(--community-coral-text)]" : "text-muted-foreground"}`}>
              <Settings aria-hidden="true" className="size-4" /><span>Atur</span>
            </summary>
            <div className="absolute bottom-full right-0 mb-3 w-60 rounded-xl border border-border bg-card p-2 shadow-xl">
              <SettingsLinks />
            </div>
          </details>
        </div>
      </nav>
    </>
  );
}
