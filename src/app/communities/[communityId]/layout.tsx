import { Suspense } from "react";
import { connection } from "next/server";
import { CommunityNavigation } from "@/components/community-navigation";
import { getCachedAuthUserId, getCachedCommunityMemberships } from "@/lib/communities/context-cache";
import { isCommunityOwner } from "@/lib/communities/owner";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default function CommunityLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<CommunityWorkspaceLoading>{children}</CommunityWorkspaceLoading>}>
      <CommunityWorkspace params={params}>{children}</CommunityWorkspace>
    </Suspense>
  );
}

function CommunityWorkspaceLoading({ children }: { children: React.ReactNode }) {
  return (
    <div className="community-theme min-h-screen bg-background text-foreground">
      <div className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] print:pb-0">
        {children}
      </div>
      <nav
        aria-busy="true"
        aria-label="Memuat navigasi utama"
        className="community-theme fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden"
      >
        <div className="border-b border-border px-3 py-1 text-center">
          <div className="mx-auto h-3 w-40 animate-pulse rounded bg-muted" />
        </div>
        <div className="mx-auto grid max-w-md grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div className="flex min-h-14 flex-col items-center justify-center gap-2" key={item}>
              <div className="size-5 animate-pulse rounded bg-muted" />
              <div className="h-2 w-10 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}

async function CommunityWorkspace({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ communityId: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const [supabase, userId] = await Promise.all([createClient(), getCachedAuthUserId()]);
  if (!userId) return children;

  const [availableRoles, { data: community }, { data: platformAdmin }, { data: otherMembership }] = await Promise.all([
    getCachedCommunityMemberships(communityId, userId),
    supabase
      .from("communities")
      .select("name")
      .eq("id", communityId)
      .maybeSingle(),
    supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("community_id")
      .eq("user_id", userId)
      .neq("community_id", communityId)
      .limit(1)
      .maybeSingle(),
  ]);

  if (availableRoles.length === 0) return children;

  const activeRole = await getActiveCommunityWorkspaceRole(communityId, availableRoles);
  if (!activeRole) redirect("/dashboard");

  const isAdmin = activeRole === "admin";
  const isCoach = activeRole === "coach";
  const isParent = activeRole === "parent";
  const isOwner = isAdmin ? await isCommunityOwner(supabase, communityId, userId) : false;

  return (
    <div className="community-theme min-h-screen bg-background text-foreground">
      <CommunityNavigation
        communityId={communityId}
        communityName={community?.name ?? "Komunitas"}
        activeRole={activeRole}
        availableRoles={availableRoles}
        isAdmin={isAdmin}
        isCoach={isCoach}
        isPlatformAdmin={Boolean(platformAdmin)}
        isOwner={isOwner}
        isParent={isParent}
        hasOtherCommunities={Boolean(otherMembership)}
      />
      <div className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] print:pb-0">{children}</div>
    </div>
  );
}
