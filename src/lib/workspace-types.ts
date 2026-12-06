export const COMMUNITY_WORKSPACE_ROLES = ["admin", "coach", "parent"] as const;
export type CommunityWorkspaceRole = (typeof COMMUNITY_WORKSPACE_ROLES)[number];

export function isCommunityWorkspaceRole(value: string): value is CommunityWorkspaceRole {
  return COMMUNITY_WORKSPACE_ROLES.some((role) => role === value);
}

export function communityWorkspaceRoleLabel(role: CommunityWorkspaceRole) {
  if (role === "admin") return "Admin komunitas";
  if (role === "coach") return "Coach";
  return "Orang tua / Wali";
}
