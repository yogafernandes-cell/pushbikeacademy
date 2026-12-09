import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Per-request cached auth user ID (deduplicated across layout, pages, and guards).
 */
export const getCachedAuthUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  return authData?.claims.sub ?? null;
});

/**
 * Per-request cached community memberships for a user.
 */
export const getCachedCommunityMemberships = cache(
  async (communityId: string, userId: string): Promise<string[]> => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .in("role", ["admin", "coach", "parent"]);

    return (data ?? []).map((membership) => membership.role);
  },
);

/**
 * Per-request cached owner user ID for a community (earliest admin by created_at).
 */
export const getCachedCommunityOwnerId = cache(async (communityId: string): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("user_id")
    .eq("community_id", communityId)
    .eq("role", "admin")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return data?.user_id ?? null;
});
