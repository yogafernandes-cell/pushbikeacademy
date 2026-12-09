import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

type CommunityPageHeaderProps = {
  communityId: string;
  communityName: string;
  section: string;
  title: string;
  description?: string;
  stickyBrand?: boolean;
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
};

export function CommunityPageHeader({
  communityId,
  communityName,
  section,
  title,
  description,
  stickyBrand = false,
  backHref,
  backLabel,
  action,
}: CommunityPageHeaderProps) {
  const brandBar = (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#eee8de] bg-white px-3 py-2 dark:border-border dark:bg-card">
      <Link aria-label="Pushbike Academy, beranda komunitas" className="inline-flex min-h-10 items-center" href={`/communities/${communityId}`}>
        <BrandLogo size="sm" />
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        <ThemeToggle />
      </div>
    </div>
  );

  if (stickyBrand) {
    return (
      <>
        <div className="sticky top-0 z-30 -mx-3 bg-[#f7f5f0] px-3 pb-2 pt-2 dark:bg-background print:hidden">
          {brandBar}
        </div>
        <header className="mb-4 mt-1">
          <div className="flex items-center gap-2.5">
            <Link aria-label={backLabel ?? `Kembali ke ${communityName}`} className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e9e1d5] bg-white text-[#39463d] transition hover:bg-[#f3f0e9] dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-muted" href={backHref ?? `/communities/${communityId}`}>
              <ArrowLeft aria-hidden="true" size={17} />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-black tracking-tight text-[#1f2a23] dark:text-foreground sm:text-2xl">{title}</h1>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{communityName}{description ? ` · ${description}` : ""}</p>
            </div>
          </div>
        </header>
      </>
    );
  }

  return (
    <header className="mb-4">
      {brandBar}
      <div className="mt-3 flex items-center gap-2.5">
        <Link aria-label={backLabel ?? `Kembali ke ${communityName}`} className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e9e1d5] bg-white text-[#39463d] transition hover:bg-[#f3f0e9] dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-muted" href={backHref ?? `/communities/${communityId}`}>
          <ArrowLeft aria-hidden="true" size={17} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">{section} · {communityName}</p>
          <h1 className="truncate text-xl font-black tracking-tight text-[#1f2a23] dark:text-foreground sm:text-2xl">{title}</h1>
          {description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action && <div className="mt-3 flex justify-end">{action}</div>}
    </header>
  );
}
