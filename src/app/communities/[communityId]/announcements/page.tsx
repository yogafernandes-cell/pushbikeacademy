import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";
import {
  AnnouncementsManager,
  type AnnouncementItem,
} from "@/components/announcements-manager";

export const metadata: Metadata = {
  title: "Pengumuman Komunitas | Pushbike Academy Indonesia",
};

export default function CommunityAnnouncementsPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat pengumuman…" />}
    >
      <CommunityAnnouncementsContent params={params} />
    </Suspense>
  );
}

async function CommunityAnnouncementsContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase.from("communities").select("id, name").eq("id", communityId).maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId),
  ]);

  if (!community || !memberships?.length) notFound();
  const activeRole = await getActiveCommunityWorkspaceRole(
    communityId,
    memberships.map((membership) => membership.role),
  );
  if (!activeRole) redirect("/dashboard");
  const canWrite = activeRole === "admin" || activeRole === "coach";

  const [{ data: classes }, { data: announcementRows }] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name")
      .eq("community_id", communityId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("announcements")
      .select("id, title, content, created_at, classes(name)")
      .eq("community_id", communityId)
      .order("created_at", { ascending: false }),
  ]);

  const announcements: AnnouncementItem[] = (announcementRows ?? []).map((row) => {
    const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      class_name: cls?.name ?? null,
      created_at: row.created_at,
    };
  });

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke {community.name}</BackLink>
            <h1 className="mt-1 text-2xl font-bold text-[#17211e] dark:text-[#edf2ee]">Pengumuman Komunitas</h1>
            <p className="text-sm text-[#748078] dark:text-[#9aa89e]">
              Informasi resmi dari admin dan coach untuk seluruh anggota atau kelas tertentu.
            </p>
          </div>
          <ThemeToggle />
        </div>

        <AnnouncementsManager
          communityId={communityId}
          userId={userId}
          canWrite={canWrite}
          classes={classes ?? []}
          announcements={announcements}
        />
      </div>
    </main>
  );
}
