import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getCachedAuthUserId, getCachedCommunityMemberships } from "@/lib/communities/context-cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";

export const requireCommunityParent = cache(async function requireCommunityParent(communityId: string) {
  await connection();
  const [supabase, userId] = await Promise.all([createClient(), getCachedAuthUserId()]);

  if (!userId) redirect("/login");

  const [{ data: community }, roles] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name")
      .eq("id", communityId)
      .maybeSingle(),
    getCachedCommunityMemberships(communityId, userId),
  ]);

  if (!community || !roles.includes("parent")) notFound();

  const activeRole = await getActiveCommunityWorkspaceRole(communityId, roles);
  if (!activeRole) redirect("/dashboard");
  if (activeRole !== "parent") notFound();

  return { supabase, community, userId };
});
