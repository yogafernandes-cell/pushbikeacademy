import "server-only";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type CommunityMemberRole = "admin" | "coach" | "parent";

export function getCurrentTimestamp() {
  return Date.now();
}

export async function sendMemberActivationLink(
  email: string,
  communityId: string,
  role: CommunityMemberRole,
  studentId?: string,
) {
  const emailRedirectTo = await getMemberActivationRedirect(communityId, role, studentId);
  if (!emailRedirectTo) return false;

  const { url, key } = getSupabaseConfig();
  const authClient = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error } = await authClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo },
  });
  return !error;
}

export async function sendCoachingClinicGuestActivationLink(email: string) {
  const emailRedirectTo = await getGoogleInvitationRedirect("/coach/clinics");
  if (!emailRedirectTo) return false;

  const { url, key } = getSupabaseConfig();
  const authClient = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error } = await authClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo },
  });
  return !error;
}

export async function getMemberActivationRedirect(
  communityId: string,
  role: CommunityMemberRole,
  studentId?: string,
) {
  const destination = role === "parent"
    ? `/communities/${communityId}/progress${studentId ? `?student=${encodeURIComponent(studentId)}` : ""}`
    : `/communities/${communityId}`;
  return getGoogleInvitationRedirect(destination);
}

export async function getGoogleInvitationRedirect(nextPath: string) {
  const origin = await getAppOrigin();
  if (!origin) return null;

  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", getSafeNextPath(nextPath));
  callback.searchParams.set("flow", "invitation");
  return callback.toString();
}

export async function getAppOrigin() {
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredOrigin) {
    try {
      const parsed = new URL(configuredOrigin);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.origin;
    } catch {
      return null;
    }
  }

  const requestHeaders = await headers();
  const requestOrigin = requestHeaders.get("origin");
  if (requestOrigin) {
    try {
      const parsed = new URL(requestOrigin);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.origin;
    } catch {
      // Continue with the hosting proxy headers.
    }
  }

  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host || /[\s/\\]/.test(host)) return null;
  const forwardedProtocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isLocalHost = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const protocol = forwardedProtocol === "http" || forwardedProtocol === "https"
    ? forwardedProtocol
    : isLocalHost ? "http" : "https";
  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return null;
  }
}

export function getGuardianWhatsappShareUrl({
  origin,
  communityId,
  communityName,
  studentId,
  studentName,
}: {
  origin: string;
  communityId: string;
  communityName: string;
  studentId: string;
  studentName: string;
}) {
  const progressPath = `/communities/${communityId}/progress?student=${encodeURIComponent(studentId)}`;
  const loginUrl = new URL("/login", origin);
  loginUrl.searchParams.set("next", progressPath);
  const message = `Halo, ini undangan wali ${communityName} untuk melihat progres Rider ${studentName}. Buka ${loginUrl.toString()} dan lanjutkan dengan akun Google menggunakan alamat email yang menerima undangan.`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
