"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  isCommunityWorkspaceRole,
  WORKSPACE_CONTEXT_COOKIE,
  workspaceContextValue,
} from "@/lib/workspace-context";
import { createClient } from "@/lib/supabase/server";

export async function selectWorkspace(formData: FormData) {
  const mode = String(formData.get("mode") ?? "");
  const communityId = String(formData.get("communityId") ?? "");
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;

  if (!userId) redirect("/login");

  if (mode === "platform") {
    const { data: platformAdmin } = await supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (!platformAdmin) redirect("/dashboard");

    (await cookies()).set(WORKSPACE_CONTEXT_COOKIE, "platform", {
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    redirect("/platform/communities");
  }

  if (mode === "guest_coach") {
    (await cookies()).delete(WORKSPACE_CONTEXT_COOKIE);
    redirect("/coach/clinics");
  }

  if (!isCommunityWorkspaceRole(mode) || !/^[0-9a-f-]{36}$/i.test(communityId)) {
    redirect("/dashboard");
  }

  const { data: membership } = await supabase
    .from("memberships")
    .select("community_id")
    .eq("community_id", communityId)
    .eq("user_id", userId)
    .eq("role", mode)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  (await cookies()).set(
    WORKSPACE_CONTEXT_COOKIE,
    workspaceContextValue(communityId, mode),
    {
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  );

  if (mode === "admin") redirect(`/communities/${communityId}`);
  if (mode === "coach") redirect(`/communities/${communityId}/attendance`);
  redirect(`/communities/${communityId}/progress`);
}
