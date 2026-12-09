import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CurriculumManager } from "@/components/curriculum-manager";
import { PlatformAdminShell } from "@/components/platform-admin-shell";
import { loadCurriculumTree } from "@/lib/curriculum";
import { requirePlatformAdmin } from "@/lib/platform-admin";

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
    <PlatformAdminShell
      active="settings"
      description="Setiap level template dapat berisi skill dan indikator. Komunitas menyalin satu level sebagai data miliknya sendiri."
      label="Super Admin — Template Kurikulum"
      title="Template Kurikulum"
    >
      {error ? (
        <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Template belum dapat dimuat. Coba muat ulang halaman.</p>
      ) : (
        <section className="mt-6">
          {levels.length === 0 && <p className="mb-6 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Belum ada isi template. Tambahkan level, skill, dan indikator yang akan digunakan komunitas.</p>}
          <CurriculumManager canWrite communityId={null} levels={levels} />
        </section>
      )}
    </PlatformAdminShell>
  );
}
