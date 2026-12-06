import { cookies } from "next/headers";
import { COMMUNITY_WORKSPACE_ROLES, isCommunityWorkspaceRole, type CommunityWorkspaceRole } from "@/lib/workspace-types";

export { COMMUNITY_WORKSPACE_ROLES, communityWorkspaceRoleLabel, isCommunityWorkspaceRole } from "@/lib/workspace-types";
export type { CommunityWorkspaceRole } from "@/lib/workspace-types";

export const WORKSPACE_CONTEXT_COOKIE = "pushbike_workspace_context";

export function workspaceContextValue(communityId: string, role: CommunityWorkspaceRole) {
  return `${communityId}|${role}`;
}

export async function getActiveCommunityWorkspaceRole(
  communityId: string,
  availableRoles: readonly string[],
): Promise<CommunityWorkspaceRole | null> {
  const storedContext = (await cookies()).get(WORKSPACE_CONTEXT_COOKIE)?.value;
  if (storedContext === "platform") return null;
  const separator = storedContext?.lastIndexOf("|") ?? -1;
  const storedCommunityId = separator >= 0 ? storedContext?.slice(0, separator) : null;
  const storedRole = separator >= 0 ? storedContext?.slice(separator + 1) : null;

  if (
    storedCommunityId === communityId
    && storedRole
    && isCommunityWorkspaceRole(storedRole)
    && availableRoles.includes(storedRole)
  ) {
    return storedRole;
  }

  const rolesForCommunity = COMMUNITY_WORKSPACE_ROLES.filter((role) => availableRoles.includes(role));
  return rolesForCommunity.length === 1 ? rolesForCommunity[0] : null;
}
