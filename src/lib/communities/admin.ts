import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getCachedAuthUserId, getCachedCommunityMemberships } from "@/lib/communities/context-cache";
import { createClient } from "@/lib/supabase/server";
import { getTrialState, type CommunityStatus } from "@/lib/trial";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";

export const requireCommunityAdmin = cache(async function requireCommunityAdmin(communityId: string) {
  await connection();
  const [supabase, userId] = await Promise.all([createClient(), getCachedAuthUserId()]);

  if (!userId) redirect("/login");

  const [{ data: community }, roles] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name, status, trial_ends_at, subscription_ends_at, public_registration_enabled, approved_at, public_registration_requested_at, public_registration_rejected_at")
      .eq("id", communityId)
      .maybeSingle(),
    getCachedCommunityMemberships(communityId, userId),
  ]);

  if (!community || !roles.includes("admin")) notFound();

  const activeRole = await getActiveCommunityWorkspaceRole(communityId, roles);
  if (!activeRole) redirect("/dashboard");
  if (activeRole !== "admin") notFound();

  const trialState = getTrialState(
    community.status as CommunityStatus,
    community.trial_ends_at,
    community.subscription_ends_at,
  );

  return {
    supabase,
    community,
    userId,
    canWrite: !trialState.isReadOnly,
  };
});
