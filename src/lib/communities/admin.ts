import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTrialState, type CommunityStatus } from "@/lib/trial";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";

export async function requireCommunityAdmin(communityId: string) {
  await connection();
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;

  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name, status, trial_ends_at, subscription_ends_at, public_registration_enabled, approved_at, public_registration_requested_at, public_registration_rejected_at")
      .eq("id", communityId)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .in("role", ["admin", "coach", "parent"]),
  ]);

  if (!community || !memberships?.some((membership) => membership.role === "admin")) notFound();

  const activeRole = await getActiveCommunityWorkspaceRole(
    communityId,
    memberships.map((membership) => membership.role),
  );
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
}
