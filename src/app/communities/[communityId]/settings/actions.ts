"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { WORKSPACE_CONTEXT_COOKIE, workspaceContextValue } from "@/lib/workspace-context";
import { isCommunityWorkspaceRole } from "@/lib/workspace-types";

export type CommunitySettingsState = { ok: boolean; message: string };

function normalizeInstagramUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("@")) {
    const handle = trimmed.slice(1).trim();
    return /^[a-zA-Z0-9._]{1,60}$/.test(handle) ? `https://instagram.com/${handle}` : null;
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isHttpUrl(withScheme) ? withScheme : null;
}

export async function saveCommunitySettings(
  _previousState: CommunitySettingsState,
  formData: FormData,
): Promise<CommunitySettingsState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const logoUrl = String(formData.get("logoUrl") ?? "").trim();
  const contactPhone = String(formData.get("contactPhone") ?? "").trim();
  const trainingLocation = String(formData.get("trainingLocation") ?? "").trim();
  const paymentInfo = String(formData.get("paymentInfo") ?? "").trim();
  const rawInstagramUrl = String(formData.get("instagramUrl") ?? "").trim();

  if (!isUuid(communityId) || name.length < 1 || name.length > 100 || logoUrl.length > 500 || contactPhone.length > 40 || trainingLocation.length > 200 || paymentInfo.length > 500 || rawInstagramUrl.length > 250) {
    return { ok: false, message: "Periksa nama, nomor WhatsApp, lokasi, dan tautan Instagram." };
  }
  if (logoUrl && !isHttpUrl(logoUrl)) return { ok: false, message: "URL logo harus memakai alamat http atau https yang valid." };
  const instagramUrl = normalizeInstagramUrl(rawInstagramUrl);
  if (instagramUrl === null) {
    return { ok: false, message: "Tautan Instagram tidak valid. Gunakan https://instagram.com/username atau @username." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas dalam mode baca saja." };

  const { data: community, error: readError } = await supabase
    .from("communities")
    .select("logo_url, settings")
    .eq("id", communityId)
    .single();
  if (readError || !community) {
    await discardUploadedLogo(supabase, logoUrl, communityId);
    return { ok: false, message: "Pengaturan komunitas belum dapat dimuat." };
  }

  const currentSettings = community.settings && typeof community.settings === "object" && !Array.isArray(community.settings)
    ? community.settings as Record<string, unknown>
    : {};
  const { error } = await supabase
    .from("communities")
    .update({
      name,
      logo_url: logoUrl || null,
      settings: {
        ...currentSettings,
        contact_phone: contactPhone || null,
        training_location: trainingLocation || null,
        payment_info: paymentInfo || null,
        instagram_url: instagramUrl || null,
      },
    })
    .eq("id", communityId);
  if (error) {
    await discardUploadedLogo(supabase, logoUrl, communityId);
    return { ok: false, message: "Pengaturan belum berhasil disimpan." };
  }

  let oldLogoCleanupFailed = false;
  if (community.logo_url && community.logo_url !== (logoUrl || null)) {
    const oldLogoPath = getCommunityLogoPath(community.logo_url, communityId);
    if (oldLogoPath) {
      const { error: cleanupError } = await supabase.storage.from("community-logos").remove([oldLogoPath]);
      oldLogoCleanupFailed = Boolean(cleanupError);
    }
  }

  revalidatePath(`/communities/${communityId}`);
  revalidatePath(`/communities/${communityId}/settings`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  return {
    ok: true,
    message: oldLogoCleanupFailed
      ? "Pengaturan disimpan. Logo lama belum terhapus dari penyimpanan."
      : "Pengaturan komunitas disimpan.",
  };
}

export async function archiveOwnCommunity(
  _previousState: CommunitySettingsState,
  formData: FormData,
): Promise<CommunitySettingsState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  if (!isUuid(communityId)) return { ok: false, message: "Komunitas tidak valid." };
  const { supabase } = await requireCommunityAdmin(communityId);
  const { error } = await supabase.rpc("archive_community", { p_community_id: communityId });
  if (error) return { ok: false, message: "Komunitas belum berhasil diarsipkan. Coba lagi." };

  revalidatePath("/dashboard");
  revalidatePath(`/communities/${communityId}`);
  return { ok: true, message: "Komunitas diarsipkan. Semua data tetap tersimpan." };
}

export async function saveBillingPreferences(
  _previousState: CommunitySettingsState,
  formData: FormData,
): Promise<CommunitySettingsState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const monthlyFeeRaw = String(formData.get("monthlyFeeIdr") ?? "0").replace(/\D/g, "");
  const dueDayRaw = Number(formData.get("billingDueDay") ?? 5);
  const autoReminder = formData.get("autoBillingReminder") === "true";

  const monthlyFeeIdr = monthlyFeeRaw ? Number(monthlyFeeRaw) : 0;
  if (
    !isUuid(communityId)
    || !Number.isSafeInteger(monthlyFeeIdr)
    || monthlyFeeIdr < 0
    || !Number.isInteger(dueDayRaw)
    || dueDayRaw < 1
    || dueDayRaw > 28
  ) {
    return { ok: false, message: "Periksa nominal iuran dan tanggal jatuh tempo (1–28)." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas dalam mode baca saja." };

  const { data: community, error: readError } = await supabase
    .from("communities")
    .select("settings")
    .eq("id", communityId)
    .single();
  if (readError || !community) {
    return { ok: false, message: "Pengaturan komunitas belum dapat dimuat." };
  }

  const currentSettings = community.settings && typeof community.settings === "object" && !Array.isArray(community.settings)
    ? (community.settings as Record<string, unknown>)
    : {};

  const { error } = await supabase
    .from("communities")
    .update({
      settings: {
        ...currentSettings,
        monthly_fee_idr: monthlyFeeIdr,
        billing_due_day: dueDayRaw,
        auto_billing_reminder: autoReminder,
      },
    })
    .eq("id", communityId);

  if (error) {
    return { ok: false, message: "Pengaturan iuran belum berhasil disimpan." };
  }

  revalidatePath(`/communities/${communityId}/settings`);
  revalidatePath(`/communities/${communityId}/billing`);
  return { ok: true, message: "Pengaturan iuran disimpan." };
}

export async function switchCommunityWorkspaceRole(formData: FormData) {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();
  if (!isUuid(communityId) || !isCommunityWorkspaceRole(role)) return;

  const cookieStore = await cookies();
  cookieStore.set(WORKSPACE_CONTEXT_COOKIE, workspaceContextValue(communityId, role), {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
  });

  redirect(`/communities/${communityId}`);
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getCommunityLogoPath(value: string, communityId: string) {
  try {
    const configuredUrl = new URL(getSupabaseConfig().url);
    const logoUrl = new URL(value);
    const objectPrefix = "/storage/v1/object/public/community-logos/";
    if (logoUrl.origin !== configuredUrl.origin || !logoUrl.pathname.startsWith(objectPrefix)) return null;

    const objectPath = decodeURIComponent(logoUrl.pathname.slice(objectPrefix.length));
    const [ownerCommunityId, fileName, ...extraPath] = objectPath.split("/");
    if (ownerCommunityId !== communityId || !fileName || fileName === "." || fileName === ".." || extraPath.length > 0) return null;
    return objectPath;
  } catch {
    return null;
  }
}

async function discardUploadedLogo(
  supabase: Awaited<ReturnType<typeof requireCommunityAdmin>>["supabase"],
  logoUrl: string,
  communityId: string,
) {
  const path = getCommunityLogoPath(logoUrl, communityId);
  if (path) await supabase.storage.from("community-logos").remove([path]);
}
