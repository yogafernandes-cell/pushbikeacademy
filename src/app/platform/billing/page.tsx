import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformBillingManager, type PlatformPaymentRecord } from "./platform-billing-manager";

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
    <main className="community-theme min-h-screen bg-background px-4 py-5 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <Link className="text-xs font-semibold uppercase tracking-[0.16em] text-primary" href="/platform/communities">
              Mode Super Admin
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Pendapatan &amp; Pembayaran Paket</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" href="/platform/communities">
              Kembali
            </Link>
            <ThemeToggle />
          </div>
        </header>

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
    </main>
  );
}
