import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandLogo } from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/server";
import { CoachingClinicRegistration, type CoachingClinicChild, type CoachingClinicDetails } from "@/components/coaching-clinic-registration";

export const metadata: Metadata = { title: "Pendaftaran Coaching Clinic | Pushbike Academy Indonesia" };
type PageProps = { params: Promise<{ clinicId: string }> };

export default function ClinicRegistrationPage({ params }: PageProps) {
  return <Suspense fallback={<PageLoader label="Memuat informasi klinik…" />}><ClinicRegistrationContent params={params} /></Suspense>;
}

async function ClinicRegistrationContent({ params }: PageProps) {
  await connection();
  const { clinicId } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/clinics/${clinicId}`)}`);

  const [{ data: clinic, error }, { data: childRows }] = await Promise.all([
    supabase.rpc("get_coaching_clinic_details", { p_clinic_id: clinicId }),
    supabase.from("children").select("id, full_name, birth_date")
      .eq("owner_user_id", userId).is("archived_at", null).order("created_at"),
  ]);
  if (error || !clinic) notFound();

  return <main className="community-theme min-h-screen bg-[#f7f5f0] px-3 py-4 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-8">
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between rounded-2xl border border-[#e8e2d8] bg-white px-4 py-2 dark:border-border dark:bg-card"><BrandLogo size="sm" /><ThemeToggle /></div>
      <CoachingClinicRegistration
        clinic={clinic as CoachingClinicDetails}
        childProfiles={(childRows ?? []) as CoachingClinicChild[]}
        checkedAt={new Date().toISOString()}
      />
    </div>
  </main>;
}
