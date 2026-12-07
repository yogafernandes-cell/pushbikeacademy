import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

type AccountPageShellProps = {
  children: ReactNode;
  backHref?: string;
  backLabel?: string;
  description: string;
  eyebrow: string;
  title: string;
  width?: "default" | "wide";
};

export function AccountPageShell({
  children,
  backHref,
  backLabel,
  description,
  eyebrow,
  title,
  width = "default",
}: AccountPageShellProps) {
  return (
    <main className="community-theme relative isolate flex min-h-[100svh] items-start justify-center overflow-hidden bg-background px-4 py-6 text-foreground sm:items-center sm:px-5 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 -z-10 size-64 rounded-full bg-[#f7d7a4]/45 blur-3xl dark:bg-[#e76245]/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 -z-10 size-72 rounded-full bg-[#d3e8d2]/65 blur-3xl dark:bg-[#476b4c]/15" />
      <section className={`my-auto w-full rounded-[1.75rem] border border-border bg-card p-5 shadow-[0_24px_70px_-38px_rgba(35,57,45,.18)] dark:shadow-none sm:p-9 ${width === "wide" ? "max-w-lg" : "max-w-md"}`}>
        {backHref && backLabel ? (
          <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground underline-offset-4 transition hover:text-[color:var(--community-coral-text)] hover:underline" href={backHref}>
            {backLabel}
          </Link>
        ) : null}
        <div className={`flex items-center justify-between gap-3 ${backHref ? "mt-5" : ""}`}>
          <Link href="/" className="flex w-fit items-center gap-2.5" aria-label="Pushbike Academy Indonesia beranda">
            <BrandLogo />
          </Link>
          <ThemeToggle />
        </div>
        <p className="community-section-label mt-7">{eyebrow}</p>
        <h1 className="mt-2 text-3xl font-black tracking-[-.04em] sm:text-[2.1rem]">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
        {children}
      </section>
    </main>
  );
}

export function AccountPageSkeleton({ label = "Memuat halaman akun…" }: { label?: string }) {
  return (
    <main aria-label={label} aria-live="polite" className="community-theme flex min-h-[100svh] items-center justify-center bg-background px-4 py-6 text-foreground" role="status">
      <section className="w-full max-w-md rounded-[1.75rem] border border-border bg-card p-5 shadow-[0_24px_70px_-38px_rgba(35,57,45,.18)] sm:p-9">
        <div className="flex items-center justify-between gap-3">
          <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="size-9 animate-pulse rounded-xl bg-muted" />
        </div>
        <p className="community-section-label mt-7">{label}</p>
        <div className="mt-3 h-8 w-3/4 animate-pulse rounded-lg bg-muted" />
        <div className="mt-3 h-4 w-full animate-pulse rounded bg-muted/70" />
        <div className="mt-6 space-y-3">
          <div className="h-11 animate-pulse rounded-xl bg-muted" />
          <div className="h-11 animate-pulse rounded-xl bg-muted" />
          <div className="h-11 animate-pulse rounded-xl bg-primary/20" />
        </div>
      </section>
    </main>
  );
}
