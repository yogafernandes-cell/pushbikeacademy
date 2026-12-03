import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommunitySettingsForm } from "./community-settings-form";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { isCommunityOwner } from "@/lib/communities/owner";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Pengaturan komunitas | Pushbike Academy Indonesia" };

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
  const { data } = await supabase.from("communities").select("name, logo_url, settings").eq("id", communityId).single();
  const settings = data?.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
    ? data.settings as Record<string, unknown>
    : {};

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-3xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>{community.name}</Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-sm font-semibold text-primary">Admin komunitas</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Pengaturan</h1></div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>
        {!canWrite && <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Komunitas dalam mode baca saja. Pengaturan hanya dapat dilihat.</p>}
        <CommunitySettingsForm
          canWrite={canWrite}
          communityId={communityId}
          contactPhone={typeof settings.contact_phone === "string" ? settings.contact_phone : ""}
          logoUrl={data?.logo_url ?? ""}
          name={data?.name ?? community.name}
          expectedUserId={userId}
          serverProjectRef={serverProjectRef}
          trainingLocation={typeof settings.training_location === "string" ? settings.training_location : ""}
        />
      </div>
    </main>
  );
}
