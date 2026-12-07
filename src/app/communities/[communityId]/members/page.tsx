import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { MemberControls, type CommunityMemberView } from "./member-controls";
import { CommunityMemberLinkForm } from "@/components/community-member-link-form";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { CommunityPageHeader } from "@/components/community-page-header";
import { ShieldCheck, UserRound, UsersRound } from "lucide-react";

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
  const admins = members.filter((member) => member.role === "admin");
  const coaches = members.filter((member) => member.role === "coach");
  const guardians = members.filter((member) => member.role === "parent");

  return (
    <main className="community-theme min-h-screen bg-[#f7f5f0] px-3 py-2 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl space-y-4 pb-4">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Pengelolaan akses" title="Coach & Wali" description="Akun yang terhubung ke komunitas" stickyBrand />

        <section aria-label="Ringkasan anggota" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#eee7db] bg-white p-3.5 shadow-sm dark:border-border dark:bg-card">
            <span className="grid size-8 place-items-center rounded-xl bg-[#e4f3e9] text-[#35694a]"><UsersRound className="size-4" /></span>
            <p className="mt-2 text-xl font-black">{coaches.length}</p><p className="text-[11px] font-semibold text-muted-foreground">Coach</p>
          </div>
          <div className="rounded-2xl border border-[#eee7db] bg-white p-3.5 shadow-sm dark:border-border dark:bg-card">
            <span className="grid size-8 place-items-center rounded-xl bg-[#f2eef8] text-[#82659a]"><UserRound className="size-4" /></span>
            <p className="mt-2 text-xl font-black">{guardians.length}</p><p className="text-[11px] font-semibold text-muted-foreground">Akun Wali</p>
          </div>
          <div className="col-span-2 rounded-2xl border border-[#eee7db] bg-white p-3.5 shadow-sm dark:border-border dark:bg-card sm:col-span-1">
            <span className="grid size-8 place-items-center rounded-xl bg-[#fff1dc] text-[#92540b]"><ShieldCheck className="size-4" /></span>
            <p className="mt-2 text-xl font-black">{admins.length}</p><p className="text-[11px] font-semibold text-muted-foreground">Admin komunitas</p>
          </div>
        </section>

        <section className="rounded-2xl border border-[#eee7db] bg-white p-4 shadow-sm dark:border-border dark:bg-card">
          <h2 className="text-sm font-extrabold">Kelola akses Coach dan Wali</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">Coach ditambahkan dari halaman ini. Akun Wali muncul setelah ditautkan ke Rider dari menu Rider.</p>
        </section>
        {!canWrite && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Komunitas dalam mode baca saja. Anggota tetap dapat dilihat, tetapi tidak dapat diubah.</p>}
        {!adminClient && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Email dan status undangan perlu `SUPABASE_SERVICE_ROLE_KEY` di environment server.</p>}

        {canWrite && (
          <section aria-label="Tambah coach" className="rounded-2xl border border-[#eee7db] bg-white p-4 shadow-sm dark:border-border dark:bg-card">
            <h2 className="text-sm font-semibold">Coach komunitas</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Undang Coach baru lewat email atau tautkan akun Coach yang sudah ada.</p>
            <div className="mt-3">
            <CommunityMemberLinkForm canWrite={canWrite} communityId={communityId} communityName={community.name} role="coach" />
            </div>
          </section>
        )}

        {error ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Daftar anggota belum dapat dimuat. Coba muat ulang halaman.</p>
        ) : (
          <section aria-label="Daftar akses komunitas" className="space-y-4">
            {[
              { title: "Coach", description: "Pelatih yang dapat mengakses kelas dan tugas yang diberikan.", entries: coaches },
              { title: "Wali", description: "Akun orang tua yang ditautkan ke Rider. Kelola tautannya dari menu Rider.", entries: guardians },
              { title: "Admin komunitas", description: "Pengelola yang memiliki akses administrasi komunitas.", entries: admins },
            ].map((group) => (
              <section aria-label={group.title} className="rounded-2xl border border-[#eee7db] bg-white p-3.5 shadow-sm dark:border-border dark:bg-card sm:p-4" key={group.title}>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div><h2 className="text-base font-extrabold">{group.title}</h2><p className="mt-0.5 text-[11px] text-muted-foreground">{group.description}</p></div>
                  <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{group.entries.length}</span>
                </div>
                {group.entries.length > 0 ? group.entries.map((member) => (
                  <MemberControls
                    canRevoke={member.userId !== userId && (member.role !== "admin" || adminCount > 1)}
                    canWrite={canWrite}
                    communityId={communityId}
                    key={`${member.userId}:${member.role}`}
                    member={member}
                    serviceKeyAvailable={Boolean(adminClient)}
                  />
                )) : <p className="rounded-xl border border-dashed border-border bg-[#faf9f6] px-4 py-3 text-xs text-muted-foreground dark:bg-muted/30">Belum ada {group.title.toLowerCase()} terdaftar.</p>}
              </section>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
