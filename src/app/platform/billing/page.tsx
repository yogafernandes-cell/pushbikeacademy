import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformBillingManager, type PlatformPaymentRecord } from "./platform-billing-manager";
import { BrandLogo } from "@/components/brand-logo";
import { signOut } from "@/app/actions/auth";
import { Building2, CreditCard, Home, MoreHorizontal, Receipt, Settings, Users } from "lucide-react";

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
      <p className="mx-auto mb-3 max-w-[420px] px-1 text-sm font-semibold tracking-wide text-slate-300">Super Admin — Tagihan SaaS</p>
      <div className="community-theme relative mx-auto min-h-[calc(100dvh_-_4.5rem)] max-w-[420px] overflow-hidden rounded-2xl bg-background text-foreground shadow-2xl">
        <div className="px-3 pb-24 pt-3 sm:px-4">
          <header className="sticky top-0 z-30 -mx-3 mb-4 flex items-center justify-between border-b border-border bg-background/95 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4">
            <Link aria-label="Beranda Super Admin" className="flex items-center gap-2" href="/platform/communities">
              <BrandLogo size="sm" />
            </Link>
            <ThemeToggle />
          </header>
          <div className="mb-4">
            <Link className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary" href="/platform/communities">Pusat Platform · Super Admin</Link>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">Tagihan SaaS</h1>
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
        <nav aria-label="Navigasi Super Admin" className="fixed bottom-3 left-1/2 z-40 w-[calc(100%_-_1.5rem)] max-w-[420px] -translate-x-1/2 rounded-2xl border border-[#e7e1d6] bg-card/95 px-2 pt-1.5 shadow-[0_8px_28px_rgba(0,0,0,.14)] backdrop-blur" style={{ paddingBottom: "calc(0.375rem + env(safe-area-inset-bottom))" }}>
          <div className="flex items-stretch justify-around">
            <Link className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground" href="/platform/communities"><Home className="size-4" /><span>Beranda</span></Link>
            <Link className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground" href="/platform/communities#community-list"><Building2 className="size-4" /><span>Klub</span></Link>
            <Link className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground" href="/platform/plans"><CreditCard className="size-4" /><span>Paket</span></Link>
            <Link aria-current="page" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-[#d84d32]" href="/platform/billing"><Receipt className="size-4" /><span>Tagihan</span></Link>
            <details className="group relative flex flex-1 justify-center">
              <summary className="flex min-h-12 cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground [&::-webkit-details-marker]:hidden"><Settings className="size-4" /><span>Lainnya</span></summary>
              <div className="absolute bottom-full right-0 mb-3 w-52 rounded-xl border border-border bg-card p-2 shadow-xl">
                <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/platform/communities#community-list"><Users className="size-4" />Kelola komunitas</Link>
                <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/platform/audit-logs"><MoreHorizontal className="size-4" />Log audit</Link>
                <form action={signOut}><button className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-destructive hover:bg-muted" type="submit">Keluar</button></form>
              </div>
            </details>
          </div>
        </nav>
      </div>
    </main>
  );
}
