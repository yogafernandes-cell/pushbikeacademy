import { BackLink } from "@/components/back-link";
import { BrandLogo } from "@/components/brand-logo";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommunitySettingsForm } from "./community-settings-form";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { isCommunityOwner } from "@/lib/communities/owner";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Profil & Pengaturan | Pushbike Academy Indonesia" };

export default function CommunitySettingsPage({ params }: { params: Promise<{ communityId: string }> }) {
  return (
    <Suspense fallback={<PageLoader label="Memuat pengaturan…" />}>
      <CommunitySettingsContent params={params} />
    </Suspense>
  );
}

async function CommunitySettingsContent({ params }: { params: Promise<{ communityId: string }> }) {
  const { communityId } = await params;
  const { supabase, community, canWrite, userId } = await requireCommunityAdmin(communityId);
  const serverProjectRef = new URL(getSupabaseConfig().url).hostname.split(".")[0];
  const isOwner = await isCommunityOwner(supabase, communityId, userId);
  if (!isOwner) {
    const { notFound } = await import("next/navigation");
    notFound();
  }

  const [
    { data },
    { count: activeRidersCount },
    { data: myMemberships },
    { data: coachRows },
  ] = await Promise.all([
    supabase.from("communities").select("name, logo_url, settings").eq("id", communityId).single(),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("community_id", communityId).eq("is_active", true),
    supabase.from("memberships").select("role").eq("community_id", communityId).eq("user_id", userId),
    supabase.from("memberships").select("user_id, profiles(full_name)").eq("community_id", communityId).eq("role", "coach").order("created_at").limit(1),
  ]);

  const settings = data?.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
    ? data.settings as Record<string, unknown>
    : {};

  const firstCoachProfile = coachRows?.[0]?.profiles;
  const leadCoachObj = Array.isArray(firstCoachProfile) ? firstCoachProfile[0] : firstCoachProfile;
  const leadCoachName = leadCoachObj?.full_name?.trim() || null;

  const availableRoles = [...new Set((myMemberships ?? []).map((m) => m.role))];
  const trainingLocation = typeof settings.training_location === "string" ? settings.training_location : "";
  const monthlyFeeIdr = typeof settings.monthly_fee_idr === "number" && Number.isFinite(settings.monthly_fee_idr)
    ? settings.monthly_fee_idr
    : 150000;
  const billingDueDay = typeof settings.billing_due_day === "number" && Number.isInteger(settings.billing_due_day)
    ? settings.billing_due_day
    : 5;
  const autoBillingReminder = typeof settings.auto_billing_reminder === "boolean"
    ? settings.auto_billing_reminder
    : true;

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-4 text-foreground sm:px-8 sm:py-6">
      <div className="mx-auto max-w-3xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header className="space-y-3 pb-2">
          <div className="flex items-center justify-between gap-3">
            <Link className="inline-flex min-h-10 items-center" href={`/communities/${communityId}`}>
              <BrandLogo size="sm" />
            </Link>
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-3">
            <BackLink href={`/communities/${communityId}`}>
              <span className="sr-only">Kembali</span>
            </BackLink>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">Profil &amp; Pengaturan</h1>
              <p className="truncate text-xs text-muted-foreground sm:text-sm">
                {data?.name ?? community.name}{trainingLocation ? ` · ${trainingLocation}` : ""}
              </p>
            </div>
          </div>
        </header>

        {!canWrite && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Pengaturan hanya dapat dilihat.
          </p>
        )}

        <CommunitySettingsForm
          activeRidersCount={activeRidersCount ?? 0}
          autoBillingReminder={autoBillingReminder}
          availableRoles={availableRoles}
          billingDueDay={billingDueDay}
          canWrite={canWrite}
          communityId={communityId}
          contactPhone={typeof settings.contact_phone === "string" ? settings.contact_phone : ""}
          expectedUserId={userId}
          leadCoachName={leadCoachName}
          logoUrl={data?.logo_url ?? ""}
          monthlyFeeIdr={monthlyFeeIdr}
          name={data?.name ?? community.name}
          serverProjectRef={serverProjectRef}
          trainingLocation={trainingLocation}
        />
      </div>
    </main>
  );
}
