import type { SupabaseClient } from "@supabase/supabase-js";
import { getCachedCommunityOwnerId } from "@/lib/communities/context-cache";

/**
 * Menentukan apakah userId adalah owner / admin utama komunitas
 * (anggota dengan peran 'admin' paling awal berdasarkan created_at).
 */
export async function isCommunityOwner(
  _supabase: SupabaseClient,
  communityId: string,
  userId: string,
): Promise<boolean> {
  const ownerId = await getCachedCommunityOwnerId(communityId);
  return ownerId === userId;
}
