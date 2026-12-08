"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type CommunityControlState = {
  ok: boolean;
  message: string;
};

async function logPlatformAction(
  supabase: Awaited<ReturnType<typeof requirePlatformAdmin>>["supabase"],
  actorUserId: string,
  action: string,
  targetCommunityId: string | null,
  metadata: Record<string, unknown> = {},
) {
  await supabase.from("platform_audit_logs").insert({
    actor_user_id: actorUserId,
    action,
    target_community_id: targetCommunityId,
    metadata,
  });
}

export async function updatePlatformCommunity(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const operation = String(formData.get("operation") ?? "save");
  if (!isUuid(communityId)) return { ok: false, message: "Komunitas tidak valid." };

  const { supabase, userId } = await requirePlatformAdmin();

  if (operation === "extend_trial") {
    const { data: community, error: readError } = await supabase
      .from("communities")
      .select("status, trial_ends_at")
      .eq("id", communityId)
      .maybeSingle();
    if (readError || !community) return { ok: false, message: "Data komunitas tidak dapat dimuat." };
    if (community.status === "suspended") {
      return { ok: false, message: "Komunitas ditangguhkan. Ubah statusnya sebelum memperpanjang trial." };
    }

    const currentEnd = new Date(community.trial_ends_at).getTime();
    const startTime = Math.max(currentEnd, Date.now());
    const nextEnd = new Date(startTime + 30 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await supabase
      .from("communities")
      .update({ status: "trial", trial_ends_at: nextEnd })
      .eq("id", communityId);
    if (error) return { ok: false, message: "Masa trial belum berhasil diperpanjang." };

    await logPlatformAction(supabase, userId, "extend_trial", communityId, { nextEnd });
    revalidatePath("/platform/communities");
    revalidatePath("/dashboard");
    return { ok: true, message: "Trial diperpanjang 30 hari." };
  }

  if (operation !== "save") return { ok: false, message: "Aksi tidak dikenal." };

  const status = String(formData.get("status") ?? "");
  const plan = String(formData.get("plan") ?? "").trim();
  const trialEndDate = String(formData.get("trialEndDate") ?? "").trim();
  const subscriptionDurationMonths = Number(formData.get("subscriptionDurationMonths"));
  const paymentConfirmed = formData.get("paymentConfirmed") === "on";
  if (!isCommunityStatus(status) || !/^[a-z0-9_-]{1,40}$/.test(plan)) return { ok: false, message: "Pilih status dan paket yang valid." };
  const { data: community } = await supabase.from("communities").select("plan").eq("id", communityId).maybeSingle();
  if (!community) return { ok: false, message: "Data komunitas tidak dapat dimuat." };
  if (plan !== community.plan) {
    const { data: planRow } = await supabase.from("subscription_plans").select("code").eq("code", plan).eq("active", true).maybeSingle();
    if (!planRow) return { ok: false, message: "Paket tidak tersedia." };
  }
  const parsedTrialEndDate = new Date(`${trialEndDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trialEndDate)
    || Number.isNaN(parsedTrialEndDate.getTime())
    || parsedTrialEndDate.toISOString().slice(0, 10) !== trialEndDate) {
    return { ok: false, message: "Pilih tanggal akhir trial yang valid." };
  }
  if (status === "active" && !paymentConfirmed) {
    return { ok: false, message: "Centang konfirmasi pembayaran sebelum mengaktifkan komunitas." };
  }
  if (status === "active" && ![1, 3, 6, 12].includes(subscriptionDurationMonths)) {
    return { ok: false, message: "Pilih durasi langganan yang tersedia." };
  }

  const trialEndsAt = new Date(`${trialEndDate}T23:59:59+07:00`).toISOString();
  const { error } = status === "active"
    ? await supabase.rpc("activate_community_subscription", {
      p_community_id: communityId,
      p_plan: plan,
      p_duration_months: subscriptionDurationMonths,
      p_trial_ends_at: trialEndsAt,
    })
    : await supabase
      .from("communities")
      .update({ status, plan, trial_ends_at: trialEndsAt })
      .eq("id", communityId);
  if (error) return { ok: false, message: error.code === "23514" && error.message.includes("limits")
    ? "Jumlah Rider atau coach melebihi batas paket yang dipilih."
    : "Perubahan komunitas belum berhasil disimpan." };

  await logPlatformAction(supabase, userId, "update_community_status_plan", communityId, {
    status,
    plan,
    trialEndDate,
    paymentConfirmed,
    subscriptionDurationMonths: status === "active" ? subscriptionDurationMonths : null,
  });
  revalidatePath("/platform/communities");
  revalidatePath("/dashboard");
  revalidatePath(`/communities/${communityId}`);
  return { ok: true, message: status === "active"
    ? "Pembayaran dikonfirmasi. Komunitas diaktifkan."
    : "Pengaturan komunitas disimpan." };
}

export async function reviewCommunityPlanRequest(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const requestId = String(formData.get("requestId") ?? "").trim();
  const approve = formData.get("decision") === "approve";
  const paymentConfirmed = formData.get("paymentConfirmed") === "on";
  if (!isUuid(requestId)) return { ok: false, message: "Permintaan tidak valid." };
  if (approve && !paymentConfirmed) return { ok: false, message: "Konfirmasi pembayaran sebelum menyetujui paket." };

  const { supabase, userId } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("review_subscription_plan_request", {
    p_request_id: requestId,
    p_approve: approve,
  });
  if (error) return { ok: false, message: error.code === "23514" && error.message.includes("limits")
    ? "Jumlah Rider atau coach melebihi batas paket. Pilih paket lain atau sesuaikan jumlahnya dahulu."
    : "Permintaan belum berhasil diproses. Periksa status komunitas dan coba lagi." };

  await logPlatformAction(supabase, userId, approve ? "approve_plan_request" : "reject_plan_request", null, {
    requestId,
    paymentConfirmed,
  });
  revalidatePath("/platform/communities");
  revalidatePath("/dashboard");
  return { ok: true, message: approve ? "Pembayaran dikonfirmasi dan paket diaktifkan." : "Permintaan paket ditolak." };
}

export async function restoreArchivedCommunity(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  if (!isUuid(communityId)) return { ok: false, message: "Komunitas tidak valid." };
  const { supabase, userId } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("restore_community", { p_community_id: communityId });
  if (error) return { ok: false, message: "Komunitas belum berhasil dipulihkan." };

  await logPlatformAction(supabase, userId, "restore_community", communityId);
  revalidatePath("/platform/communities");
  revalidatePath("/dashboard");
  return { ok: true, message: "Komunitas dipulihkan. Anggota kembali dapat mengakses datanya." };
}

export async function archivePlatformCommunity(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  if (!isUuid(communityId)) return { ok: false, message: "Komunitas tidak valid." };
  const { supabase, userId } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("archive_community", { p_community_id: communityId });
  if (error) return { ok: false, message: "Komunitas belum berhasil diarsipkan." };

  await logPlatformAction(supabase, userId, "archive_community", communityId);
  revalidatePath("/platform/communities");
  revalidatePath("/dashboard");
  return { ok: true, message: "Komunitas diarsipkan. Semua data tetap tersimpan." };
}

export async function deletePlatformCommunity(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const expectedName = String(formData.get("expectedName") ?? "").trim();
  const confirmationName = String(formData.get("confirmationName") ?? "").trim();
  if (!isUuid(communityId)) return { ok: false, message: "Komunitas tidak valid." };
  if (!expectedName || confirmationName !== expectedName) {
    return { ok: false, message: "Nama klub belum cocok. Tidak ada data yang dihapus." };
  }

  const { supabase } = await requirePlatformAdmin();
  const { data: community, error: readError } = await supabase
    .from("communities")
    .select("id, name")
    .eq("id", communityId)
    .maybeSingle();
  if (readError || !community) return { ok: false, message: "Komunitas tidak ditemukan atau tidak dapat dimuat." };
  if (community.name !== expectedName) {
    return { ok: false, message: "Nama komunitas sudah berubah. Muat ulang halaman sebelum menghapus." };
  }

  const { error: validationError } = await supabase.rpc("delete_community", {
    p_community_id: communityId,
    p_expected_name: expectedName,
    p_validate_only: true,
  });
  if (validationError) {
    if (validationError.code === "P0002") return { ok: false, message: "Komunitas sudah tidak ditemukan." };
    if (validationError.code === "22023") return { ok: false, message: "Nama komunitas tidak cocok. Muat ulang halaman." };
    return { ok: false, message: "Fitur hapus belum siap di database. Terapkan migrasi terbaru dahulu; file belum disentuh." };
  }

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { ok: false, message: "Penghapusan file belum aktif. Periksa konfigurasi SUPABASE_SERVICE_ROLE_KEY di server." };
  }

  const storageBuckets = ["community-logos", "payment-proofs", "student-photos", "invoice-proofs", "cash-receipts"];
  const storagePaths = new Map<string, string[]>();
  try {
    for (const bucket of storageBuckets) {
      storagePaths.set(bucket, await listCommunityStoragePaths(adminClient, bucket, communityId));
    }
  } catch {
    return { ok: false, message: "Daftar file klub belum dapat diperiksa. Tidak ada data database yang dihapus; coba lagi." };
  }

  try {
    for (const [bucket, paths] of storagePaths) {
      for (let index = 0; index < paths.length; index += 100) {
        const { error } = await adminClient.storage.from(bucket).remove(paths.slice(index, index + 100));
        if (error) throw error;
      }
    }
  } catch {
    return { ok: false, message: "Sebagian file mungkin sudah terhapus, tetapi klub masih ada. Coba ulangi penghapusan." };
  }

  const { error } = await supabase.rpc("delete_community", {
    p_community_id: communityId,
    p_expected_name: expectedName,
    p_validate_only: false,
  });
  if (error) {
    if (error.code === "22023") return { ok: false, message: "Nama komunitas tidak cocok. Tidak ada data database yang dihapus." };
    if (error.code === "P0002") return { ok: false, message: "Komunitas sudah tidak ditemukan." };
    return { ok: false, message: "Database belum berhasil menghapus klub. File yang sudah dihapus tidak dapat dipulihkan; coba periksa data dan ulangi." };
  }

  revalidatePath("/platform/communities");
  revalidatePath("/dashboard");
  return { ok: true, message: `Komunitas ${expectedName} dan seluruh data klubnya berhasil dihapus.` };
}

async function listCommunityStoragePaths(
  adminClient: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const paths: string[] = [];
  const storage = adminClient.storage.from(bucket);
  let offset = 0;
  const limit = 100;

  while (true) {
    const { data, error } = await storage.list(prefix, { limit, offset });
    if (error) {
      if (error.message.toLowerCase().includes("bucket not found")) return [];
      throw error;
    }
    for (const item of data) {
      const path = `${prefix}/${item.name}`;
      if (item.id || item.metadata) paths.push(path);
      else paths.push(...await listCommunityStoragePaths(adminClient, bucket, path));
    }
    if (data.length < limit) break;
    offset += limit;
  }

  return paths;
}

export async function togglePublicRegistrationApproval(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  if (!isUuid(communityId)) return { ok: false, message: "Komunitas tidak valid." };
  if (decision !== "approve" && decision !== "reject" && decision !== "revoke") {
    return { ok: false, message: "Pilih tindakan persetujuan yang valid." };
  }

  const { supabase, userId } = await requirePlatformAdmin();
  const { error } = decision === "revoke"
    ? await supabase.rpc("revoke_public_registration_approval", {
        p_community_id: communityId,
      })
    : await supabase.rpc("review_public_registration_request", {
      p_community_id: communityId,
      p_approve: decision === "approve",
    });

  if (error) {
    if (error.code === "P0002") {
      return {
        ok: false,
        message: decision === "revoke"
          ? "Persetujuan pendaftaran wali sudah tidak aktif."
          : "Tidak ada pengajuan pendaftaran wali yang menunggu.",
      };
    }
    if (error.code === "42501") return { ok: false, message: "Hanya Super Admin yang dapat meninjau pengajuan pendaftaran wali." };
    if (error.code === "PGRST202" || error.code === "42883") {
      return { ok: false, message: "Fitur pengajuan belum tersedia di database. Terapkan migration 20261208100000_public_registration_approval_requests.sql terlebih dahulu." };
    }
    return { ok: false, message: "Pengajuan pendaftaran wali belum berhasil diproses." };
  }

  await logPlatformAction(supabase, userId, "review_public_registration_request", communityId, { decision });

  revalidatePath("/platform/communities");
  revalidatePath(`/communities/${communityId}`);
  revalidatePath(`/communities/${communityId}/registrations`);
  return {
    ok: true,
    message: decision === "approve"
      ? "Pengajuan disetujui. Owner komunitas sekarang dapat membuka pendaftaran mandiri."
      : decision === "reject"
        ? "Pengajuan ditolak. Owner komunitas dapat memperbaiki persiapan dan mengajukan kembali."
        : "Persetujuan dicabut dan pendaftaran mandiri dinonaktifkan.",
  };
}

export async function transferCommunityOwner(
  _previousState: CommunityControlState,
  formData: FormData,
): Promise<CommunityControlState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const newOwnerUserId = String(formData.get("newOwnerUserId") ?? "").trim();
  if (!isUuid(communityId) || !isUuid(newOwnerUserId)) {
    return { ok: false, message: "Komunitas atau admin tujuan tidak valid." };
  }

  const { supabase, userId } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("transfer_community_owner", {
    p_community_id: communityId,
    p_new_owner_user_id: newOwnerUserId,
  });

  if (error) {
    return { ok: false, message: "Transfer owner belum berhasil. Pastikan target adalah admin di komunitas ini." };
  }

  await logPlatformAction(supabase, userId, "transfer_community_owner", communityId, { newOwnerUserId });
  revalidatePath("/platform/communities");
  revalidatePath(`/communities/${communityId}`);
  return { ok: true, message: "Owner komunitas berhasil dipindahkan." };
}

function isCommunityStatus(value: string): value is "trial" | "active" | "expired" | "suspended" {
  return value === "trial" || value === "active" || value === "expired" || value === "suspended";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
