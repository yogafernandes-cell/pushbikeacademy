import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand-logo";
import { GuestCoachClinicDashboard, type AssignedClinic } from "@/components/guest-coach-clinic-dashboard";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Clinic Saya | Pushbike Academy Indonesia" };

export default function GuestCoachClinicsPage() {
  return <Suspense fallback={<PageLoader label="Memuat clinic yang ditugaskan…" />}><GuestCoachClinicsContent /></Suspense>;
}

async function GuestCoachClinicsContent() {
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims.sub) redirect(`/login?next=${encodeURIComponent("/coach/clinics")}`);

  const { error: claimError } = await supabase.rpc("claim_my_coaching_clinic_guest_access");
  const { data, error } = await supabase.rpc("get_my_assigned_coaching_clinics");
  return <main className="community-theme min-h-screen bg-[#f7f5f0] px-3 py-4 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-8">
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex items-center justify-between gap-2 rounded-2xl border border-[#e8e2d8] bg-white px-4 py-3 dark:border-border dark:bg-card">
        <div className="flex items-center gap-2">
          <BrandLogo size="sm" />
          <span className="ml-2 border-l pl-3 text-sm font-bold">Coach Clinic</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <form action={signOut}>
            <button aria-label="Keluar dari akun" className="pba-uiverse-btn pba-uiverse-btn-sm" type="submit">
              <LogOut aria-hidden="true" size={15} />
              <span>Keluar</span>
            </button>
          </form>
        </div>
      </header>
      <section><p className="text-xs font-black uppercase tracking-[.16em] text-[#a06a13]">Akses terbatas · Coach tamu</p><h1 className="mt-1 text-2xl font-black">Clinic yang ditugaskan</h1><p className="mt-1 text-sm text-muted-foreground">Anda hanya dapat melihat peserta, kehadiran, dan laporan clinic yang mengundang Anda.</p></section>
      {claimError || error ? <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Akses clinic belum dapat dimuat. Masuk dengan Google yang emailnya sama persis dengan yang didaftarkan penyelenggara. Jika masalah berlanjut, minta admin memeriksa penerapan migration akses coach.</p> : <GuestCoachClinicDashboard clinics={(data ?? []) as AssignedClinic[]} />}
    </div>
  </main>;
}
