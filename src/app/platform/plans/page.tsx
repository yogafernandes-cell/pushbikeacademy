import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { PlatformAdminShell } from "@/components/platform-admin-shell";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformPlansManager, type PlatformPlanRecord } from "./platform-plans-manager";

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
    <PlatformAdminShell
      active="plans"
      description="Atur batas Rider, batas Coach, dan harga langganan per paket."
      label="Super Admin — Paket & Harga"
      title="Pengaturan Paket & Harga"
    >
      {error ? (
        <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Daftar paket belum dapat dimuat.
        </p>
      ) : (
        <PlatformPlansManager plans={plans} />
      )}
    </PlatformAdminShell>
  );
}
