import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformBillingManager, type PlatformPaymentRecord } from "./platform-billing-manager";
import { BrandLogo } from "@/components/brand-logo";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";

export const metadata: Metadata = {
  title: "Pendapatan Platform | Pushbike Academy Indonesia",
};

export default function PlatformBillingPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat pendapatan platform…" />}>
      <PlatformBillingContent />
    </Suspense>
  );
}

async function PlatformBillingContent() {
  const { supabase, userId } = await requirePlatformAdmin();
  const [{ data: communities }, { data: plans }, { data: paymentRows, error }] = await Promise.all([
    supabase.from("communities").select("id, name").order("name"),
    supabase.from("subscription_plans").select("code, name, monthly_price_idr").eq("active", true).order("sort_order"),
    supabase.from("platform_subscription_payments").select("id, community_id, plan_code, amount_idr, period_months, paid_at, notes").order("paid_at", { ascending: false }).limit(100),
  ]);

  const communityNameById = new Map((communities ?? []).map((c) => [c.id, c.name]));
  const payments: PlatformPaymentRecord[] = (paymentRows ?? []).map((row) => ({
    id: row.id,
    communityId: row.community_id,
    communityName: communityNameById.get(row.community_id) ?? "Komunitas",
    planCode: row.plan_code,
    amountIdr: Number(row.amount_idr),
    periodMonths: Number(row.period_months),
    paidAt: row.paid_at,
    notes: row.notes,
  }));

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return (
    <main
      className="min-h-[100dvh] bg-[#121714] px-3 py-4 text-slate-100 sm:px-6 sm:py-8"
      style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.08) 1px, transparent 1px)", backgroundSize: "16px 16px" }}
    >
      <p className="mx-auto mb-3 w-full max-w-[420px] px-1 text-sm font-semibold tracking-wide text-slate-300 lg:max-w-none">Super Admin — Tagihan SaaS</p>
      <div className="community-theme relative mx-auto min-h-[calc(100dvh_-_4.5rem)] w-full max-w-[420px] overflow-hidden rounded-2xl bg-background text-foreground shadow-2xl lg:min-h-[calc(100dvh_-_7rem)] lg:max-w-none lg:rounded-3xl">
        <div className="px-3 pb-24 pt-3 sm:px-4 lg:px-8 lg:pb-10 lg:pt-6">
          <header className="sticky top-0 z-30 -mx-3 mb-4 flex items-center justify-between border-b border-border bg-background/95 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 lg:-mx-8 lg:mb-6 lg:px-8 lg:py-4">
            <Link aria-label="Beranda Super Admin" className="flex items-center gap-2" href="/platform/communities">
              <BrandLogo size="sm" />
            </Link>
            <ThemeToggle />
          </header>
          <PlatformAdminNavigation active="billing" />
          <div className="mb-4">
            <Link className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary" href="/platform/communities">Pusat Platform · Super Admin</Link>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl lg:mt-4 lg:text-3xl">Tagihan SaaS</h1>
            <p className="text-xs text-muted-foreground">Catat pembayaran paket komunitas dan lihat riwayatnya.</p>
          </div>

        {error ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data pembayaran belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
          </p>
        ) : (
          <PlatformBillingManager
            communities={communities ?? []}
            payments={payments}
            plans={(plans ?? []).map((p) => ({
              code: p.code,
              name: p.name,
              monthlyPriceIdr: p.monthly_price_idr === null ? null : Number(p.monthly_price_idr),
            }))}
            today={today}
            userId={userId}
          />
        )}
        </div>
      </div>
    </main>
  );
}
