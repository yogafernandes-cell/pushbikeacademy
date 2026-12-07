import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isCommunityOwner } from "@/lib/communities/owner";
import { WORKSPACE_CONTEXT_COOKIE, workspaceContextValue } from "@/lib/workspace-context";

const PLAN_CODES = new Set(["komunitas", "akademi"]);

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const plan = url.searchParams.get("plan") ?? "";
  if (!PLAN_CODES.has(plan)) return NextResponse.redirect(new URL("/#harga", url));

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) {
    const next = `/plans/continue?plan=${encodeURIComponent(plan)}`;
    return NextResponse.redirect(new URL(`/register?next=${encodeURIComponent(next)}`, url));
  }

  const requestedCommunityId = url.searchParams.get("communityId");
  const [{ data: adminMemberships }, { data: platformAdmin }] = await Promise.all([
    supabase.from("memberships").select("community_id").eq("user_id", userId).eq("role", "admin"),
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);

  const communityIds = [...new Set(adminMemberships?.map((row) => row.community_id) ?? [])];
  const ownership = await Promise.all(communityIds.map(async (communityId) => ({
    communityId,
    isOwner: await isCommunityOwner(supabase, communityId, userId),
  })));
  const ownedCommunityIds = ownership.filter((entry) => entry.isOwner).map((entry) => entry.communityId);

  if (requestedCommunityId && ownedCommunityIds.includes(requestedCommunityId)) {
    return redirectToSubscription(request, requestedCommunityId, plan);
  }

  if (ownedCommunityIds.length === 1) {
    return redirectToSubscription(request, ownedCommunityIds[0], plan);
  }

  if (ownedCommunityIds.length > 1) {
    return NextResponse.redirect(new URL(`/plans/choose?plan=${encodeURIComponent(plan)}`, url));
  }

  if (communityIds.length > 0) {
    return NextResponse.redirect(new URL(`/plans/choose?plan=${encodeURIComponent(plan)}&reason=owner`, url));
  }

  if (platformAdmin) return NextResponse.redirect(new URL("/dashboard", url));
  return NextResponse.redirect(new URL(`/communities/new?plan=${encodeURIComponent(plan)}`, url));
}

async function redirectToSubscription(request: NextRequest, communityId: string, plan: string) {
  (await cookies()).set(WORKSPACE_CONTEXT_COOKIE, workspaceContextValue(communityId, "admin"), {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return NextResponse.redirect(
    new URL(`/communities/${communityId}/subscription?plan=${encodeURIComponent(plan)}`, request.url),
  );
}
