import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";
import { ThemeToggle } from "@/components/theme-toggle";

type ActivePlatformPage = "communities" | "plans" | "billing" | "settings";

export function PlatformAdminShell({
  label,
  title,
  description,
  active,
  children,
}: {
  label: string;
  title: string;
  description?: string;
  active: ActivePlatformPage;
  children: ReactNode;
}) {
  return (
    <main
      className="min-h-[100dvh] bg-[#121714] px-3 py-4 text-slate-100 sm:px-6 sm:py-8"
      style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.08) 1px, transparent 1px)", backgroundSize: "16px 16px" }}
    >
      <p className="mx-auto mb-3 w-full max-w-[420px] px-1 text-sm font-semibold tracking-wide text-slate-300 lg:max-w-none">{label}</p>
      <div className="community-theme relative mx-auto min-h-[calc(100dvh_-_4.5rem)] w-full max-w-[420px] overflow-hidden rounded-2xl bg-background text-foreground shadow-2xl lg:min-h-[calc(100dvh_-_7rem)] lg:max-w-none lg:rounded-3xl">
        <div className="px-3 pb-24 pt-3 sm:px-4 lg:px-8 lg:pb-10 lg:pt-6">
          <header className="sticky top-0 z-30 -mx-3 mb-4 flex items-center justify-between border-b border-border bg-background/95 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 lg:-mx-8 lg:mb-6 lg:px-8 lg:py-4">
            <Link aria-label="Beranda Super Admin" className="flex items-center gap-2" href="/platform/communities">
              <BrandLogo size="sm" />
            </Link>
            <ThemeToggle />
          </header>
          <PlatformAdminNavigation active={active} />
          <div className="mb-4">
            <Link className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary" href="/platform/communities">
              Pusat Platform · Super Admin
            </Link>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl lg:mt-4 lg:text-3xl">{title}</h1>
            {description && <p className="text-xs text-muted-foreground sm:text-sm">{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
