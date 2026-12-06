import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { MemberControls, type CommunityMemberView } from "./member-controls";
import { CommunityMemberLinkForm } from "@/components/community-member-link-form";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Anggota komunitas | Pushbike Academy Indonesia",
};

export default function CommunityMembersPage({ params }: { params: Promise<{ communityId: string }> }) {
  return (
    <Suspense fallback={<PageLoader label="Memuat anggota…" />}>
      <CommunityMembersContent params={params} />
    </Suspense>
  );
}

async function CommunityMembersContent({ params }: { params: Promise<{ communityId: string }> }) {
  const { communityId } = await params;
  const { supabase, community, canWrite, userId } = await requireCommunityAdmin(communityId);
  const { data: memberships, error } = await supabase
    .from("memberships")
    .select("user_id, role, created_at, origin_community_name")
    .eq("community_id", communityId)
    .order("created_at");
  const userIds = [...new Set((memberships ?? []).map((membership) => membership.user_id))];
  const [{ data: profiles }, adminClient] = await Promise.all([
    userIds.length > 0
      ? supabase.from("profiles").select("id, full_name, gender").in("id", userIds)
      : Promise.resolve({ data: [] }),
    Promise.resolve(createSupabaseAdminClient()),
  ]);
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const accounts = new Map<string, { email: string | null; emailConfirmed: boolean | null }>();

  if (adminClient) {
    for (let offset = 0; offset < userIds.length; offset += 10) {
      const batch = userIds.slice(offset, offset + 10);
      const results = await Promise.all(batch.map(async (id) => {
        const { data } = await adminClient.auth.admin.getUserById(id);
        return [id, {
          email: data.user?.email ?? null,
          emailConfirmed: data.user ? Boolean(data.user.email_confirmed_at) : null,
        }] as const;
      }));
      for (const [id, account] of results) accounts.set(id, account);
    }
  }

  const adminCount = (memberships ?? []).filter((membership) => membership.role === "admin").length;
  const members: CommunityMemberView[] = (memberships ?? []).map((membership) => ({
    userId: membership.user_id,
    role: membership.role as CommunityMemberView["role"],
    fullName: profileById.get(membership.user_id)?.full_name ?? "",
    gender: profileById.get(membership.user_id)?.gender ?? null,
    originCommunityName: membership.role === "coach" ? membership.origin_community_name : null,
    email: accounts.get(membership.user_id)?.email ?? null,
    emailConfirmed: accounts.get(membership.user_id)?.emailConfirmed ?? null,
    joinedAt: membership.created_at,
  }));

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-5 sm:pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>{community.name}</Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="community-section-label">Pengaturan komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Anggota</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

        <p className="mt-5 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
          Cabut peran untuk menghentikan akses anggota ke komunitas. Akun dan riwayat tetap tersimpan. Undangan pending bisa dikirimi tautan masuk baru.
        </p>
        {!canWrite && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Komunitas dalam mode baca saja. Anggota tetap dapat dilihat, tetapi tidak dapat diubah.</p>}
        {!adminClient && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Email dan status undangan perlu `SUPABASE_SERVICE_ROLE_KEY` di environment server.</p>}

        {canWrite && (
          <section aria-label="Tambah coach" className="mt-5">
            <CommunityMemberLinkForm canWrite={canWrite} communityId={communityId} communityName={community.name} role="coach" />
          </section>
        )}

        {error ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Daftar anggota belum dapat dimuat. Coba muat ulang halaman.</p>
        ) : members.length > 0 ? (
          <section aria-label="Daftar anggota" className="mt-5 space-y-3">
            {members.map((member) => (
              <MemberControls
                canRevoke={member.userId !== userId && (member.role !== "admin" || adminCount > 1)}
                canWrite={canWrite}
                communityId={communityId}
                key={`${member.userId}:${member.role}`}
                member={member}
                serviceKeyAvailable={Boolean(adminClient)}
              />
            ))}
          </section>
        ) : (
          <p className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Belum ada anggota di komunitas ini.</p>
        )}
      </div>
    </main>
  );
}
