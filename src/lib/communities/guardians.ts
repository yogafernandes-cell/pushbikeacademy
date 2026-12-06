import { createClient } from "@/lib/supabase/server";

type CommunitySupabaseClient = Awaited<ReturnType<typeof createClient>>;

export async function getGuardianStudentIds(
  supabase: CommunitySupabaseClient,
  communityId: string,
  parentUserId: string,
) {
  const { data, error } = await supabase
    .from("student_guardians")
    .select("student_id")
    .eq("community_id", communityId)
    .eq("parent_user_id", parentUserId);

  if (error) return { studentIds: [] as string[], error };
  return {
    studentIds: [...new Set((data ?? []).map((link) => link.student_id))],
    error: null,
  };
}
