import { Suspense } from "react";
import { connection } from "next/server";
import { CommunityNavigation } from "@/components/community-navigation";
import { isCommunityOwner } from "@/lib/communities/owner";
import { createClient } from "@/lib/supabase/server";

export default function CommunityLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0">{children}</div>}>
      <CommunityWorkspace params={params}>{children}</CommunityWorkspace>
    </Suspense>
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

  const [{ data: memberships }, { data: community }] = await Promise.all([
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
  ]);

  if (!memberships?.length) return children;

  const isAdmin = memberships.some((membership) => membership.role === "admin");
  const isCoach = memberships.some((membership) => membership.role === "coach");
  const isParent = memberships.some((membership) => membership.role === "parent");
  const isOwner = isAdmin ? await isCommunityOwner(supabase, communityId, userId) : false;

  return (
    <div className="min-h-screen sm:min-h-0">
      <CommunityNavigation
        communityId={communityId}
        communityName={community?.name ?? "Komunitas"}
        isAdmin={isAdmin}
        isCoach={isCoach}
        isOwner={isOwner}
        isParent={isParent}
      />
      <div className="min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom))] print:pb-0 sm:ml-64 sm:pb-0 print:sm:ml-0">{children}</div>
    </div>
  );
}
