"use server";

import { revalidatePath } from "next/cache";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { sendMemberActivationLink } from "@/lib/communities/member-activation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type MemberActionState = { ok: boolean; message: string };

export async function revokeCommunityMember(
  _previousState: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const userId = String(formData.get("userId") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  if (!isUuid(communityId) || !isUuid(userId) || !isRole(role)) {
    return { ok: false, message: "Data anggota tidak valid." };
  }

  const { supabase, userId: actorId, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas dalam mode baca saja." };
  if (userId === actorId) return { ok: false, message: "Anda tidak dapat mencabut akses akun sendiri." };

  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("id")
    .eq("community_id", communityId)
    .eq("user_id", userId)
    .eq("role", role)
    .maybeSingle();
  if (membershipError || !membership) return { ok: false, message: "Keanggotaan tidak ditemukan." };

  if (role === "admin") {
    const { count, error } = await supabase
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("community_id", communityId)
      .eq("role", "admin");
    if (error) return { ok: false, message: "Daftar admin belum dapat diperiksa." };
    if ((count ?? 0) <= 1) return { ok: false, message: "Komunitas harus memiliki setidaknya satu admin." };
  }

  if (role === "parent") {
    const { error: guardianError } = await supabase
      .from("student_guardians")
      .delete()
      .eq("community_id", communityId)
      .eq("parent_user_id", userId);
    if (guardianError) return { ok: false, message: "Tautan wali ke Rider belum berhasil dilepas." };
    const { error } = await supabase
      .from("students")
      .update({ parent_user_id: null })
      .eq("community_id", communityId)
      .eq("parent_user_id", userId)
      .is("child_id", null);
    if (error) return { ok: false, message: "Tautan wali ke Rider belum berhasil dilepas." };
  }

  if (role === "coach") {
    const { error } = await supabase
      .from("classes")
      .update({ coach_user_id: null })
      .eq("community_id", communityId)
      .eq("coach_user_id", userId);
    if (error) return { ok: false, message: "Penugasan coach ke kelas belum berhasil dilepas." };
  }

  const { error } = await supabase
    .from("memberships")
    .delete()
    .eq("community_id", communityId)
    .eq("user_id", userId)
    .eq("role", role);
  if (error) return { ok: false, message: "Akses anggota belum berhasil dicabut." };

  revalidatePath(`/communities/${communityId}/members`);
  revalidatePath(`/communities/${communityId}/students`);
  revalidatePath(`/communities/${communityId}/progress`);
  revalidatePath(`/communities/${communityId}/schedule`);
  revalidatePath(`/communities/${communityId}/training`);
  revalidatePath(`/communities/${communityId}/billing`);
  revalidatePath(`/communities/${communityId}`);
  revalidatePath("/dashboard");
  return { ok: true, message: "Akses peran dicabut. Akun dan data tetap tersimpan." };
}

export async function resendCommunityInvite(
  _previousState: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const userId = String(formData.get("userId") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  if (!isUuid(communityId) || !isUuid(userId) || (role !== "coach" && role !== "parent")) {
    return { ok: false, message: "Data undangan tidak valid." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas dalam mode baca saja." };
  const { data: membership } = await supabase
    .from("memberships")
    .select("id")
    .eq("community_id", communityId)
    .eq("user_id", userId)
    .eq("role", role)
    .maybeSingle();
  if (!membership) return { ok: false, message: "Anggota tidak lagi terdaftar di komunitas ini." };

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return { ok: false, message: "Pengiriman tautan belum aktif. Periksa konfigurasi server." };
  const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(userId);
  const account = userData.user;
  if (userError || !account?.email) return { ok: false, message: "Data akun tidak dapat dimuat." };
  if (account.email_confirmed_at) return { ok: false, message: "Akun sudah aktif. Anggota bisa masuk melalui halaman Masuk." };

  let studentId: string | undefined;
  if (role === "parent") {
    const { data: guardianLink } = await supabase
      .from("student_guardians")
      .select("student_id")
      .eq("community_id", communityId)
      .eq("parent_user_id", userId)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!guardianLink) return { ok: false, message: "Tautkan wali ke Rider terlebih dahulu dari halaman Rider." };
    studentId = guardianLink.student_id;
  }

  const sent = await sendMemberActivationLink(account.email, communityId, role, studentId);
  if (!sent) return { ok: false, message: "Tautan belum terkirim. Tunggu sebentar, lalu coba lagi." };

  if (role === "parent" && studentId) {
    const { error } = await supabase.rpc("record_student_guardian_invite", {
      p_community_id: communityId,
      p_student_id: studentId,
      p_parent_user_id: userId,
    });
    if (error) return { ok: false, message: "Email terkirim, tetapi status undangan belum diperbarui." };
  }

  revalidatePath(`/communities/${communityId}/members`);
  revalidatePath(`/communities/${communityId}/students`);
  return { ok: true, message: "Tautan baru terkirim. Minta anggota memakai email terbaru." };
}

function isRole(value: string): value is "admin" | "coach" | "parent" {
  return value === "admin" || value === "coach" || value === "parent";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
