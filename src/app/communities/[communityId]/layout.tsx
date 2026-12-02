import { Suspense } from "react";
import { connection } from "next/server";
import { CommunityBottomNav } from "@/components/community-bottom-nav";
import { createClient } from "@/lib/supabase/server";

export default function CommunityLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ communityId: string }>;
}) {
  return (
    <div className="pb-16 sm:pb-0 print:pb-0">
      {children}
      <Suspense fallback={null}>
        <CommunityBottomNavLoader params={params} />
      </Suspense>
    </div>
  );
}

async function CommunityBottomNavLoader({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) return null;

  const { data: memberships } = await supabase
    .from("memberships")
    .select("role")
    .eq("community_id", communityId)
    .eq("user_id", userId);

  if (!memberships?.length) return null;

  const isAdmin = memberships.some((m) => m.role === "admin");
  const isCoach = memberships.some((m) => m.role === "coach");
  const isParent = memberships.some((m) => m.role === "parent");

  return (
    <CommunityBottomNav
      communityId={communityId}
      isAdmin={isAdmin}
      isCoach={isCoach}
      isParent={isParent}
    />
  );
}
