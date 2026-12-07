import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { CommunityCreateForm } from "@/components/community-create-form";
import { AccountPageShell } from "@/components/account-page-shell";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Buat komunitas | Pushbike Academy Indonesia",
};

export default function NewCommunityPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat…" />}>
      <NewCommunityContent searchParams={searchParams} />
    </Suspense>
  );
}

async function NewCommunityContent({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  await connection();
  const { plan: planParam } = await searchParams;
  const requestedPlan = planParam === "komunitas" || planParam === "akademi" ? planParam : undefined;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/login");
  const [{ data: canCreateTrial }, { data: platformAdmin }] = await Promise.all([
    supabase.rpc("can_create_trial_community"),
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);
  const isPlatformAdmin = Boolean(platformAdmin);
  const canCreateCommunity = isPlatformAdmin || canCreateTrial !== false;

  return (
    <AccountPageShell
      backHref={isPlatformAdmin ? "/platform/communities" : "/dashboard"}
      backLabel={isPlatformAdmin ? "← Kembali ke platform" : "← Kembali ke komunitas"}
      description={isPlatformAdmin
        ? "Buat klub trial 30 hari dan undang admin pertamanya melalui email. Akun Super Admin tidak menjadi admin klub."
        : canCreateTrial === false
        ? "Akun ini sudah menggunakan trial gratisnya."
        : "Setiap akun mendapat satu trial gratis selama 30 hari untuk satu komunitas."}
      eyebrow="Komunitas baru"
      title={isPlatformAdmin ? "Tambah klub" : "Mulai akademi Anda"}
      width="wide"
    >
      <CommunityCreateForm canCreateTrial={canCreateCommunity} isPlatformAdmin={isPlatformAdmin} requestedPlan={requestedPlan} />
    </AccountPageShell>
  );
}
