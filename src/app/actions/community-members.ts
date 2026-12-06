"use server";

import { revalidatePath } from "next/cache";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import {
  getAppOrigin,
  getGuardianWhatsappShareUrl,
  getMemberActivationRedirect,
  sendMemberActivationLink,
} from "@/lib/communities/member-activation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type AddMemberResult =
  | { ok: true; status: "linked" | "invited" | "resent"; whatsappUrl?: string }
  | { ok: false; message: string };

type ActionResult = { ok: true; message: string } | { ok: false; message: string };

export async function addCoachToCommunity(formData: FormData): Promise<AddMemberResult> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const gender = String(formData.get("gender") ?? "").trim();
  const originCommunityName = String(formData.get("originCommunityName") ?? "").trim();

  if (!isUuid(communityId) || !isEmail(email) || fullName.length < 2 || fullName.length > 120) {
    return { ok: false, message: "Isi nama lengkap dan email yang valid." };
  }
  if (gender && !["male", "female", "other", "undisclosed"].includes(gender)) {
    return { ok: false, message: "Pilih gender coach yang tersedia." };
  }
  if (originCommunityName.length > 120) {
    return { ok: false, message: "Nama komunitas asal tidak boleh lebih dari 120 karakter." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas sedang dalam mode baca saja." };

  const { data: existingUserId, error: linkError } = await supabase.rpc("link_community_member", {
    p_community_id: communityId,
    p_email: email,
    p_role: "coach",
  });

  if (!linkError && existingUserId) {
    const { error } = await supabase.rpc("update_coach_member_details", {
      p_community_id: communityId,
      p_coach_user_id: existingUserId,
      p_gender: gender || null,
      p_origin_community_name: originCommunityName || null,
    });
    if (error) return { ok: false, message: "Coach tertaut, tetapi detailnya belum tersimpan. Muat ulang lalu coba lagi." };

    const adminClient = createSupabaseAdminClient();
    if (adminClient) {
      const { data } = await adminClient.auth.admin.getUserById(existingUserId);
      if (data.user && !data.user.email_confirmed_at) {
        const sent = await sendMemberActivationLink(email, communityId, "coach");
        if (!sent) return { ok: false, message: "Tautan aktivasi belum terkirim. Tunggu sebentar, lalu coba lagi." };
        return { ok: true, status: "resent" };
      }
    }
    return { ok: true, status: "linked" };
  }

  if (linkError?.code !== "P0002") {
    if (linkError?.code === "23514" && linkError.message.includes("batas coach")) {
      return { ok: false, message: "Paket komunitas sudah mencapai batas coach. Ajukan perubahan paket di menu Langganan." };
    }
    return { ok: false, message: "Akun coach belum berhasil ditambahkan. Coba lagi." };
  }

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { ok: false, message: "Undangan belum aktif. Tambahkan SUPABASE_SERVICE_ROLE_KEY di environment server." };
  }
  const redirectTo = await getMemberActivationRedirect(communityId, "coach");
  if (!redirectTo) return { ok: false, message: "Alamat aplikasi tidak terbaca. Coba muat ulang halaman." };

  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  });
  if (inviteError || !inviteData.user) {
    return { ok: false, message: "Undangan belum terkirim. Periksa email atau pengaturan email Supabase." };
  }

  const { error: membershipError } = await supabase.rpc("link_community_member", {
    p_community_id: communityId,
    p_email: email,
    p_role: "coach",
  });
  if (membershipError) {
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return { ok: false, message: "Undangan dibuat, tetapi coach belum berhasil ditambahkan ke komunitas." };
  }

  const { error: detailsError } = await supabase.rpc("update_coach_member_details", {
    p_community_id: communityId,
    p_coach_user_id: inviteData.user.id,
    p_gender: gender || null,
    p_origin_community_name: originCommunityName || null,
  });
  if (detailsError) {
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return { ok: false, message: "Detail coach belum tersimpan. Undangan dibatalkan; coba lagi." };
  }
  return { ok: true, status: "invited" };
}

export async function inviteParentToStudent(formData: FormData): Promise<AddMemberResult> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const studentId = String(formData.get("studentId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("fullName") ?? "").trim();

  if (!isUuid(communityId) || !isUuid(studentId) || !isEmail(email) || fullName.length < 2 || fullName.length > 120) {
    return { ok: false, message: "Isi nama wali dan email yang valid." };
  }
  const { supabase, community, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas sedang dalam mode baca saja." };

  const { data: student } = await supabase
    .from("students")
    .select("id, name")
    .eq("community_id", communityId)
    .eq("id", studentId)
    .maybeSingle();
  if (!student) return { ok: false, message: "Rider tidak ditemukan di komunitas ini." };

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { ok: false, message: "Undangan wali belum aktif. Periksa konfigurasi server." };
  }

  const { data: existingUserId, error: linkError } = await supabase.rpc("link_community_member", {
    p_community_id: communityId,
    p_email: email,
    p_role: "parent",
  });

  if (!linkError && existingUserId) {
    const { error: relationError } = await supabase.rpc("add_student_guardian", {
      p_community_id: communityId,
      p_student_id: studentId,
      p_parent_user_id: existingUserId,
    });
    if (relationError) return { ok: false, message: "Akun wali ditemukan, tetapi belum berhasil ditautkan ke Rider." };

    const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(existingUserId);
    if (userError || !userData.user?.email) {
      return { ok: false, message: "Akun wali tertaut, tetapi email akun belum dapat diperiksa." };
    }
    if (userData.user.email_confirmed_at) {
      revalidateGuardianPaths(communityId);
      return { ok: true, status: "linked" };
    }

    const sent = await sendMemberActivationLink(userData.user.email, communityId, "parent", studentId);
    if (!sent) return { ok: false, message: "Wali tertaut, tetapi email aktivasi belum terkirim. Coba kirim ulang." };
    const recorded = await recordGuardianInvite(supabase, communityId, studentId, existingUserId);
    if (!recorded) return { ok: false, message: "Email aktivasi terkirim, tetapi status undangan belum tersimpan." };
    revalidateGuardianPaths(communityId);
    return {
      ok: true,
      status: "resent",
      whatsappUrl: await makeGuardianWhatsappUrl(communityId, community.name, student.id, student.name),
    };
  }

  if (linkError?.code !== "P0002") {
    return { ok: false, message: "Akun wali belum berhasil ditautkan. Coba lagi." };
  }

  const redirectTo = await getMemberActivationRedirect(communityId, "parent", studentId);
  if (!redirectTo) return { ok: false, message: "Alamat aplikasi tidak terbaca. Coba muat ulang halaman." };
  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  });
  if (inviteError || !inviteData.user) {
    return { ok: false, message: "Undangan belum terkirim. Periksa email atau pengaturan email Supabase." };
  }

  const { error: membershipError } = await supabase.rpc("link_community_member", {
    p_community_id: communityId,
    p_email: email,
    p_role: "parent",
  });
  if (membershipError) {
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return { ok: false, message: "Undangan terkirim, tetapi akun wali belum berhasil ditambahkan ke komunitas." };
  }

  const { error: relationError } = await supabase.rpc("add_student_guardian", {
    p_community_id: communityId,
    p_student_id: studentId,
    p_parent_user_id: inviteData.user.id,
  });
  if (relationError) {
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return { ok: false, message: "Undangan terkirim, tetapi wali belum berhasil dipasangkan ke Rider." };
  }

  const recorded = await recordGuardianInvite(supabase, communityId, studentId, inviteData.user.id);
  if (!recorded) {
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return { ok: false, message: "Undangan terkirim, tetapi status undangan belum tersimpan." };
  }

  revalidateGuardianPaths(communityId);
  return {
    ok: true,
    status: "invited",
    whatsappUrl: await makeGuardianWhatsappUrl(communityId, community.name, student.id, student.name),
  };
}

export async function updateStudentGuardians(formData: FormData): Promise<ActionResult> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const studentId = String(formData.get("studentId") ?? "").trim();
  const parentUserIds = formData.getAll("parentUserId").filter((value): value is string => typeof value === "string").map((value) => value.trim());
  if (!isUuid(communityId) || !isUuid(studentId) || parentUserIds.some((id) => !isUuid(id))) {
    return { ok: false, message: "Data tautan wali tidak valid." };
  }
  if (new Set(parentUserIds).size !== parentUserIds.length) {
    return { ok: false, message: "Wali yang sama tidak boleh dipilih lebih dari sekali." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas sedang dalam mode baca saja." };
  const { error } = await supabase.rpc("set_student_guardians", {
    p_community_id: communityId,
    p_student_id: studentId,
    p_parent_user_ids: parentUserIds,
  });
  if (error) return { ok: false, message: "Daftar wali belum berhasil diperbarui." };

  revalidateGuardianPaths(communityId);
  return { ok: true, message: "Daftar wali berhasil diperbarui." };
}

export async function resendParentStudentInvite(formData: FormData): Promise<ActionResult> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const studentId = String(formData.get("studentId") ?? "").trim();
  const parentUserId = String(formData.get("parentUserId") ?? "").trim();
  if (!isUuid(communityId) || !isUuid(studentId) || !isUuid(parentUserId)) {
    return { ok: false, message: "Data undangan tidak valid." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas dalam mode baca saja." };
  const [{ data: student }, { data: guardian }] = await Promise.all([
    supabase.from("students").select("id").eq("community_id", communityId).eq("id", studentId).maybeSingle(),
    supabase.from("student_guardians").select("student_id").eq("community_id", communityId).eq("student_id", studentId).eq("parent_user_id", parentUserId).maybeSingle(),
  ]);
  if (!student || !guardian) return { ok: false, message: "Tautan wali ke Rider ini tidak ditemukan." };

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return { ok: false, message: "Pengiriman email belum aktif. Periksa konfigurasi server." };
  const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(parentUserId);
  const account = userData.user;
  if (userError || !account?.email) return { ok: false, message: "Data akun wali tidak dapat dimuat." };
  if (account.email_confirmed_at) {
    revalidateGuardianPaths(communityId);
    return { ok: true, message: "Akun wali sudah aktif. Wali dapat masuk untuk melihat Rider ini." };
  }

  const sent = await sendMemberActivationLink(account.email, communityId, "parent", studentId);
  if (!sent) return { ok: false, message: "Tautan belum terkirim. Tunggu sebentar, lalu coba lagi." };
  const recorded = await recordGuardianInvite(supabase, communityId, studentId, parentUserId);
  if (!recorded) return { ok: false, message: "Email terkirim, tetapi status undangan belum diperbarui." };

  revalidateGuardianPaths(communityId);
  return { ok: true, message: "Tautan undangan baru terkirim. Minta wali memakai email terbaru." };
}

async function recordGuardianInvite(
  supabase: Awaited<ReturnType<typeof requireCommunityAdmin>>["supabase"],
  communityId: string,
  studentId: string,
  parentUserId: string,
) {
  const { error } = await supabase.rpc("record_student_guardian_invite", {
    p_community_id: communityId,
    p_student_id: studentId,
    p_parent_user_id: parentUserId,
  });
  return !error;
}

async function makeGuardianWhatsappUrl(communityId: string, communityName: string, studentId: string, studentName: string) {
  const origin = await getAppOrigin();
  return origin
    ? getGuardianWhatsappShareUrl({ origin, communityId, communityName, studentId, studentName })
    : undefined;
}

function revalidateGuardianPaths(communityId: string) {
  revalidatePath(`/communities/${communityId}/students`);
  revalidatePath(`/communities/${communityId}/members`);
  revalidatePath(`/communities/${communityId}/progress`);
  revalidatePath(`/communities/${communityId}/schedule`);
  revalidatePath(`/communities/${communityId}/training`);
  revalidatePath(`/communities/${communityId}/billing`);
  revalidatePath(`/communities/${communityId}`);
  revalidatePath("/dashboard");
}

function isEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
