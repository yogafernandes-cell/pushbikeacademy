import { Suspense } from "react";
import { connection } from "next/server";
import { CommunityNavigation } from "@/components/community-navigation";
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
    <div className="community-theme min-h-screen bg-background text-foreground lg:min-h-0">
      <aside
        aria-busy="true"
        aria-label="Memuat navigasi komunitas"
        className="community-theme fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-card p-4 text-foreground lg:flex"
      >
        <div className="h-8 w-36 animate-pulse rounded-lg bg-muted" />
        <div className="mt-8 h-3 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-5 w-44 animate-pulse rounded bg-muted" />
        <div className="mt-8 space-y-6">
          {[0, 1, 2, 3].map((group) => (
            <div className="space-y-2" key={group}>
              <div className="h-3 w-20 animate-pulse rounded bg-muted" />
              <div className="h-9 w-full animate-pulse rounded-xl bg-muted/70" />
              <div className="h-9 w-4/5 animate-pulse rounded-xl bg-muted/70" />
            </div>
          ))}
        </div>
      </aside>
      <div className="min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom))] print:pb-0 lg:ml-64 lg:pb-0 print:lg:ml-0">
        {children}
      </div>
      <nav
        aria-busy="true"
        aria-label="Memuat navigasi utama"
        className="community-theme fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
      >
        <div className="border-b border-border px-3 py-1 text-center">
          <div className="mx-auto h-3 w-40 animate-pulse rounded bg-muted" />
        </div>
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[0, 1, 2, 3, 4].map((item) => (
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
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) return children;

  const [{ data: memberships }, { data: community }, { data: platformAdmin }] = await Promise.all([
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId),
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
  ]);

  if (!memberships?.length) return children;

  const availableRoles = memberships.map((membership) => membership.role);
  const activeRole = await getActiveCommunityWorkspaceRole(communityId, availableRoles);
  if (!activeRole) redirect("/dashboard");

  const isAdmin = activeRole === "admin";
  const isCoach = activeRole === "coach";
  const isParent = activeRole === "parent";
  const isOwner = isAdmin ? await isCommunityOwner(supabase, communityId, userId) : false;

  return (
    <div className="community-theme min-h-screen bg-background text-foreground lg:min-h-0">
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
      />
      <div className="min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom))] print:pb-0 lg:ml-64 lg:pb-0 print:lg:ml-0">{children}</div>
    </div>
  );
}
