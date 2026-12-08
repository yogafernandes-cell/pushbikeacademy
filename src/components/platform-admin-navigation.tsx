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

export function PlatformAdminNavigation({ active }: { active: ActivePlatformPage }) {
  return (
    <nav aria-label="Navigasi Super Admin" className="hidden items-center gap-2 border-b border-border py-3 lg:flex">
      {primaryItems.map((item) => {
        const isActive = active === item.key && item.label !== "Klub";
        const Icon = item.icon;
        return (
          <Link
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              isActive ? "bg-[#173b2b] text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
            href={item.href}
            key={item.label}
          >
            <Icon aria-hidden="true" className="size-4" />{item.label}
          </Link>
        );
      })}
      <details className="group relative ml-auto">
        <summary className={`flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-4 text-sm font-semibold transition [&::-webkit-details-marker]:hidden ${active === "settings" ? "bg-[#173b2b] text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
          <Settings aria-hidden="true" className="size-4" />Atur
        </summary>
        <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-border bg-card p-2 shadow-xl">
          <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/announcements"><Megaphone aria-hidden="true" className="size-4" />Pengumuman</Link>
          <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/exercises"><ClipboardList aria-hidden="true" className="size-4" />Bank latihan</Link>
          <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/templates"><BookOpen aria-hidden="true" className="size-4" />Template kurikulum</Link>
          <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/audit-logs"><MoreHorizontal aria-hidden="true" className="size-4" />Log audit</Link>
          <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/dashboard?stay=1"><Bike aria-hidden="true" className="size-4" />Komunitas saya</Link>
          <form action={signOut}>
            <button className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-destructive hover:bg-muted" type="submit">Keluar</button>
          </form>
        </div>
      </details>
    </nav>
  );
}
