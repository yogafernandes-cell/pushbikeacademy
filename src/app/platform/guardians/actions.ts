"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type GuardianActionState = {
  ok: boolean;
  message: string;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const { data: admin } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!admin) redirect("/dashboard");
  return { supabase, userId };
}

async function deleteGuardianDomainData(
  adminClient: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  targetUserId: string,
) {
  const { data: childRows } = await adminClient
    .from("children")
    .select("id")
    .eq("owner_user_id", targetUserId);
  const childIds = (childRows ?? []).map((c) => c.id);

  await adminClient.from("consents").delete().eq("user_id", targetUserId);
  if (childIds.length > 0) {
    await adminClient.from("consents").delete().in("child_id", childIds);
  }

  await adminClient.from("registrations").delete().eq("registered_by", targetUserId);
  if (childIds.length > 0) {
    await adminClient.from("registrations").delete().in("child_id", childIds);
  }

  await adminClient.from("coaching_clinic_registrations").delete().eq("registered_by", targetUserId);
  if (childIds.length > 0) {
    await adminClient.from("coaching_clinic_registrations").delete().in("child_id", childIds);
  }

  const { data: guardianLinks } = await adminClient
    .from("student_guardians")
    .select("student_id")
    .eq("parent_user_id", targetUserId);
  const linkedStudentIds = (guardianLinks ?? []).map((g) => g.student_id);

  await adminClient.from("students").delete().eq("parent_user_id", targetUserId);
  if (childIds.length > 0) {
    await adminClient.from("students").delete().in("child_id", childIds);
  }
  if (linkedStudentIds.length > 0) {
    await adminClient.from("students").delete().in("id", linkedStudentIds);
  }

  if (childIds.length > 0) {
    await adminClient.from("children").delete().in("id", childIds);
  }
}

export async function resetGuardianData(
  _prev: GuardianActionState,
  formData: FormData,
): Promise<GuardianActionState> {
  const targetUserId = String(formData.get("userId") ?? "").trim();
  const clearPhone = formData.get("clearPhone") === "1";
  if (!isUuid(targetUserId)) return { ok: false, message: "ID akun tidak valid." };

  const { supabase, userId } = await requirePlatformAdmin();
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { ok: false, message: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server." };
  }

  await deleteGuardianDomainData(adminClient, targetUserId);
  await adminClient
    .from("memberships")
    .delete()
    .eq("user_id", targetUserId)
    .eq("role", "parent");

  if (clearPhone) {
    await adminClient.from("profiles").update({ phone: null }).eq("id", targetUserId);
  }

  await supabase.from("platform_audit_logs").insert({
    actor_user_id: userId,
    action: "reset_guardian_data",
    target_community_id: null,
    details: { target_user_id: targetUserId, clear_phone: clearPhone },
  });

  revalidatePath("/platform/guardians");
  return { ok: true, message: "Data Rider, anak, dan pendaftaran wali berhasil direset." };
}

export async function deleteGuardianAccount(
  _prev: GuardianActionState,
  formData: FormData,
): Promise<GuardianActionState> {
  const targetUserId = String(formData.get("userId") ?? "").trim();
  const expectedEmail = String(formData.get("expectedEmail") ?? "").trim().toLowerCase();
  const confirmationEmail = String(formData.get("confirmationEmail") ?? "").trim().toLowerCase();

  if (!isUuid(targetUserId)) return { ok: false, message: "ID akun tidak valid." };
  if (!expectedEmail || confirmationEmail !== expectedEmail) {
    return { ok: false, message: "Email konfirmasi belum cocok. Tidak ada data yang dihapus." };
  }

  const { supabase, userId } = await requirePlatformAdmin();
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { ok: false, message: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server." };
  }

  const [{ data: isSuperAdmin }, { data: staffMemberships }] = await Promise.all([
    adminClient.from("platform_admins").select("user_id").eq("user_id", targetUserId).maybeSingle(),
    adminClient
      .from("memberships")
      .select("role")
      .eq("user_id", targetUserId)
      .in("role", ["admin", "coach"])
      .limit(1),
  ]);

  if (isSuperAdmin || (staffMemberships && staffMemberships.length > 0)) {
    return { ok: false, message: "Dibatalkan: akun ini memiliki peran Admin, Coach, atau Super Admin." };
  }

  await deleteGuardianDomainData(adminClient, targetUserId);
  await adminClient.from("memberships").delete().eq("user_id", targetUserId);
  await adminClient.from("profiles").delete().eq("id", targetUserId);

  const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(targetUserId);
  if (deleteUserError) {
    return { ok: false, message: `Data domain terhapus, namun gagal menghapus akun auth: ${deleteUserError.message}` };
  }

  await supabase.from("platform_audit_logs").insert({
    actor_user_id: userId,
    action: "delete_guardian_account",
    target_community_id: null,
    details: { target_user_id: targetUserId, email: expectedEmail },
  });

  revalidatePath("/platform/guardians");
  return { ok: true, message: `Akun wali ${expectedEmail} dan seluruh datanya berhasil dihapus.` };
}
