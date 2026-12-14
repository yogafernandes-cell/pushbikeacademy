import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
import { CurriculumManager } from "@/components/curriculum-manager";
import { requireCommunityStaff } from "@/lib/communities/staff";
import { loadCurriculumTree } from "@/lib/curriculum";

export const metadata: Metadata = {
  title: "Kurikulum | Pushbike Academy Indonesia",
};

export default function CurriculumPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat kurikulum…" />}>
      <CurriculumContent params={params} />
    </Suspense>
  );
}

async function CurriculumContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, roles, canWrite } = await requireCommunityStaff(communityId);
  const canManageCurriculum = roles.includes("admin") && canWrite;
  const curriculumResult = await supabase
    .from("curricula")
    .select("id, name")
    .eq("community_id", communityId)
    .maybeSingle();
  const curriculum = curriculumResult.data;
  const [communityTree, templateTree] = await Promise.all([
    loadCurriculumTree(supabase, communityId, curriculum?.id),
    loadCurriculumTree(supabase, null),
  ]);
  const loadError = curriculumResult.error || communityTree.error || templateTree.error;

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Pengaturan komunitas" title="Kurikulum" description="Susun level, skill, dan indikator penilaian komunitas." />

        {!canManageCurriculum && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            {roles.includes("admin")
              ? "Komunitas dalam mode baca saja. Kurikulum tetap bisa dilihat."
              : "Coach hanya dapat melihat kurikulum. Hubungi admin untuk mengubah strukturnya."}
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data kurikulum belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <section className="mt-8">
            {canManageCurriculum && templateTree.levels.length === 0 && (
              <p className="mb-6 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
                Belum ada template platform. Super Admin dapat menambah template melalui dashboard platform.
              </p>
            )}
            <CurriculumManager canWrite={canManageCurriculum} communityId={communityId} curriculum={curriculum} levels={communityTree.levels} templates={templateTree.levels} />
          </section>
        )}
      </div>
    </main>
  );
}
