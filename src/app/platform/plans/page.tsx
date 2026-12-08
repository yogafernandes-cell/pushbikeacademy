import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformPlansManager, type PlatformPlanRecord } from "./platform-plans-manager";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";

export const metadata: Metadata = {
  title: "Kelola Paket & Harga | Pushbike Academy Indonesia",
};

export default function PlatformPlansPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat paket…" />}>
      <PlatformPlansContent />
    </Suspense>
  );
}

async function PlatformPlansContent() {
  const { supabase } = await requirePlatformAdmin();
  const { data: rows, error } = await supabase
    .from("subscription_plans")
    .select("code, name, description, max_riders, max_coaches, monthly_price_idr, regular_monthly_price_idr")
    .order("sort_order");

  const plans: PlatformPlanRecord[] = (rows ?? []).map((r) => ({
    code: r.code,
    name: r.name,
    description: r.description,
    maxRiders: r.max_riders,
    maxCoaches: r.max_coaches,
    monthlyPriceIdr: r.monthly_price_idr === null ? null : Number(r.monthly_price_idr),
    regularMonthlyPriceIdr: r.regular_monthly_price_idr === null ? null : Number(r.regular_monthly_price_idr),
  }));

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-5 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto w-full max-w-7xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <Link className="text-xs font-semibold uppercase tracking-[0.16em] text-primary" href="/platform/communities">
              Mode Super Admin
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Pengaturan Paket &amp; Harga</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" href="/platform/communities">
              Kembali
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <PlatformAdminNavigation active="plans" />

        {error ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Daftar paket belum dapat dimuat.
          </p>
        ) : (
          <PlatformPlansManager plans={plans} />
        )}
      </div>
    </main>
  );
}
