import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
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
  const { supabase, community, canWrite } = await requireCommunityStaff(communityId);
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
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">Pengaturan komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Kurikulum</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Susun kurikulum komunitas dalam urutan level, skill, dan indikator penilaian.
          </p>
        </header>

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Kurikulum tetap bisa dilihat.
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data kurikulum belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <section className="mt-8">
            {canWrite && templateTree.levels.length === 0 && (
              <p className="mb-6 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
                Belum ada template platform. Super Admin dapat menambah template melalui dashboard platform.
              </p>
            )}
            <CurriculumManager canWrite={canWrite} communityId={communityId} curriculum={curriculum} levels={communityTree.levels} templates={templateTree.levels} />
          </section>
        )}
      </div>
    </main>
  );
}
