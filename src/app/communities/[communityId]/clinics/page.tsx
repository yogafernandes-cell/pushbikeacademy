import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { PageLoader } from "@/components/page-loader";
import { CommunityPageHeader } from "@/components/community-page-header";
import { CoachingClinicManager } from "@/components/coaching-clinic-manager";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Coaching Clinic | Pushbike Academy Indonesia",
};

type PageProps = { params: Promise<{ communityId: string }> };

export default function CoachingClinicsPage({ params }: PageProps) {
  return <Suspense fallback={<PageLoader label="Memuat Coaching Clinic…" />}><CoachingClinicsContent params={params} /></Suspense>;
}

async function CoachingClinicsContent({ params }: PageProps) {
  await connection();
  const { communityId } = await params;
  const supabase = await createClient();
  const [{ data: auth }, { data: community }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("communities").select("id, name").eq("id", communityId).maybeSingle(),
  ]);
  const userId = auth?.claims.sub;
  if (!userId) redirect("/login");
  if (!community) notFound();

  const { data: membership } = await supabase.from("memberships")
    .select("role").eq("community_id", communityId).eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (!membership) notFound();

  const { data, error } = await supabase.rpc("get_my_hosted_coaching_clinics", { p_host_community_id: communityId });
  const clinics = error ? [] : (data ?? []) as {
    id: string; title: string; location: string; starts_at: string;
    registration_deadline: string | null; capacity: number | null; status: string;
    registered_count: number; waitlisted_count: number; guest_coaches: string[];
  }[];

  return <main className="community-theme min-h-screen bg-[#f7f5f0] px-3 py-2 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-5">
    <div className="mx-auto max-w-5xl">
      <CommunityPageHeader communityId={communityId} communityName={community.name} section="Latihan bersama" title="Coaching Clinic" description="Sesi lintas komunitas bersama coach tamu." />
      {error && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Daftar klinik belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.</p>}
      <CoachingClinicManager communityId={communityId} clinics={clinics} />
    </div>
  </main>;
}
