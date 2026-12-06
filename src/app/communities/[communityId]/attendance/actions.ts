"use server";

import { createClient } from "@/lib/supabase/server";

export async function createAttendanceCheckinCode(communityId: string, classId: string) {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (!authData?.claims.sub) return { ok: false as const, error: "Masuk kembali untuk membuat QR absensi." };

  const { data, error } = await supabase.rpc("create_attendance_checkin_code", {
    p_community_id: communityId,
    p_class_id: classId,
  });
  if (error) return { ok: false as const, error: "QR belum berhasil dibuat. Pastikan Anda coach kelas ini dan komunitas masih aktif." };

  const result = Array.isArray(data) ? data[0] : null;
  if (!result?.checkin_code || !result.expires_at) return { ok: false as const, error: "QR absensi belum berhasil dibuat. Coba lagi." };
  return { ok: true as const, code: result.checkin_code as string, expiresAt: result.expires_at as string };
}

export async function submitGuardianAttendanceCheckin(code: string, studentId: string) {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (!authData?.claims.sub) return { ok: false as const, error: "Masuk sebagai wali untuk mencatat kehadiran." };

  const { error } = await supabase.rpc("submit_attendance_checkin", {
    p_checkin_code: code,
    p_student_id: studentId,
  });
  if (error) {
    return { ok: false as const, error: error.message.includes("kedaluwarsa")
      ? "QR sudah kedaluwarsa. Minta coach menampilkan QR baru."
      : "Kehadiran belum tercatat. Pastikan Rider terhubung ke akun Anda dan terdaftar di kelas ini." };
  }
  return { ok: true as const };
}
