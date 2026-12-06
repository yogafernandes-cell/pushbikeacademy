import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";

export async function requireCommunityParent(communityId: string) {
  await connection();
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;

  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name")
      .eq("id", communityId)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .in("role", ["admin", "coach", "parent"]),
  ]);

  if (!community || !memberships?.some((membership) => membership.role === "parent")) notFound();

  const activeRole = await getActiveCommunityWorkspaceRole(
    communityId,
    memberships.map((membership) => membership.role),
  );
  if (!activeRole) redirect("/dashboard");
  if (activeRole !== "parent") notFound();

  return { supabase, community, userId };
}
