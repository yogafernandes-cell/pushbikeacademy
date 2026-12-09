import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { CurriculumManager } from "@/components/curriculum-manager";
import { loadCurriculumTree } from "@/lib/curriculum";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";

export const metadata: Metadata = {
  title: "Template Kurikulum | Pushbike Academy Indonesia",
};

export default function PlatformTemplatesPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat template…" />}>
      <PlatformTemplatesContent />
    </Suspense>
  );
}

async function PlatformTemplatesContent() {
  const { supabase } = await requirePlatformAdmin();
  const { levels, error } = await loadCurriculumTree(supabase, null);

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto w-full max-w-7xl pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
          <div>
            <Link className="text-xs font-semibold uppercase tracking-[0.16em] text-primary" href="/platform/communities">
              Mode Super Admin
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Template kurikulum</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground" href="/platform/communities">
              Kembali
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <PlatformAdminNavigation active="settings" />
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">
          Setiap level template dapat berisi skill dan indikator. Komunitas menyalin satu level sebagai data miliknya sendiri.
        </p>
        {error ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Template belum dapat dimuat. Coba muat ulang halaman.</p>
        ) : (
          <section className="mt-8">
            {levels.length === 0 && <p className="mb-6 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Belum ada isi template. Tambahkan level, skill, dan indikator yang akan digunakan komunitas.</p>}
            <CurriculumManager canWrite communityId={null} levels={levels} />
          </section>
        )}
      </div>
    </main>
  );
}
