import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlanRequestForm } from "./plan-request-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { isCommunityOwner } from "@/lib/communities/owner";
import { FALLBACK_PLAN_PRICES } from "@/lib/pricing";

export const metadata: Metadata = { title: "Langganan komunitas | Pushbike Academy Indonesia" };

export default function CommunitySubscriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ plan?: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat langganan…" />}>
      <SubscriptionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SubscriptionContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ plan?: string }>;
}) {
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
  const { supabase, community, canWrite, userId } = await requireCommunityAdmin(communityId);
  const isOwner = await isCommunityOwner(supabase, communityId, userId);
  if (!isOwner) {
    const { notFound } = await import("next/navigation");
    notFound();
  }
  const [plansWithPricingResult, { data: currentCommunity }, { data: pendingRequest }] = await Promise.all([
    supabase
      .from("subscription_plans")
      .select("code, name, description, max_riders, max_coaches, monthly_price_idr, regular_monthly_price_idr")
      .eq("active", true)
      .neq("code", "trial")
      .order("sort_order"),
    supabase.from("communities").select("plan, subscription_ends_at").eq("id", communityId).single(),
    supabase.from("subscription_plan_requests").select("requested_plan, duration_months, created_at").eq("community_id", communityId).eq("status", "pending").maybeSingle(),
  ]);

  let rawPlans: Array<{
    code: string;
    name: string;
    description: string;
    max_riders: number | null;
    max_coaches: number | null;
    monthly_price_idr?: number | null;
    regular_monthly_price_idr?: number | null;
  }> | null = plansWithPricingResult.data;

  // Fallback for environments where the pricing migration has not been applied yet.
  if (plansWithPricingResult.error) {
    const legacyResult = await supabase
      .from("subscription_plans")
      .select("code, name, description, max_riders, max_coaches")
      .eq("active", true)
      .neq("code", "trial")
      .order("sort_order");
    rawPlans = legacyResult.data;
  }

  const plans = (rawPlans ?? []).map((plan) => {
    const fallback = FALLBACK_PLAN_PRICES[plan.code];
    return {
      code: plan.code,
      name: plan.name,
      description: plan.description,
      max_riders: plan.max_riders,
      max_coaches: plan.max_coaches,
      monthly_price_idr:
        typeof plan.monthly_price_idr === "number"
          ? plan.monthly_price_idr
          : (fallback?.monthlyPriceIdr ?? null),
      regular_monthly_price_idr:
        typeof plan.regular_monthly_price_idr === "number"
          ? plan.regular_monthly_price_idr
          : (fallback?.regularMonthlyPriceIdr ?? null),
    };
  });

  const currentPlan = currentCommunity?.plan ?? "trial";
  const currentPlanName = plans.find((plan) => plan.code === currentPlan)?.name ?? currentPlan;

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-3xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>{community.name}</Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div><p className="community-section-label">Langganan komunitas</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Langganan</h1></div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>
        <p className="mt-5 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
          Paket saat ini: <strong className="text-foreground">{currentPlanName}</strong>.
          {currentCommunity?.subscription_ends_at && <> Aktif sampai <strong className="text-foreground">{new Date(currentCommunity.subscription_ends_at).toLocaleDateString("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" })}</strong>.</>}
          {!currentCommunity?.subscription_ends_at && currentPlan !== "trial" && <> Langganan ini belum memiliki tanggal akhir.</>}
          {" "}Permintaan diproses manual setelah Super Admin menghubungi komunitas.
        </p>
        {!canWrite && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Komunitas baca-saja. Anda tetap dapat meminta perubahan paket.</p>}
        {pendingRequest && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Permintaan paket {pendingRequest.requested_plan} untuk {pendingRequest.duration_months} bulan sedang menunggu konfirmasi.</p>}
        {plans.length > 0
          ? <PlanRequestForm communityId={communityId} currentPlan={currentPlan} hasPending={Boolean(pendingRequest)} plans={plans} initialPlanCode={query.plan} />
          : <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Daftar paket belum dapat dimuat.</p>}
      </div>
    </main>
  );
}
