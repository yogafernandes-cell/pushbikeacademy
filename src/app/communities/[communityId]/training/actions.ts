"use server";

import { createClient } from "@/lib/supabase/server";

export async function createCommunityTrainingCheckinCode(trainingId: string) {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (!authData?.claims.sub) {
    return { ok: false as const, error: "Masuk kembali untuk membuat QR latihan." };
  }

  const { data, error } = await supabase.rpc("create_community_training_checkin_code", {
    p_training_id: trainingId,
  });
  if (error) {
    return { ok: false as const, error: "QR belum berhasil dibuat. Pastikan latihan sudah dimulai dan akun Anda berwenang atas jadwal ini." };
  }

  const result = Array.isArray(data) ? data[0] : null;
  if (!result?.checkin_code || !result?.expires_at) {
    return { ok: false as const, error: "QR latihan belum berhasil dibuat. Coba lagi." };
  }
  return { ok: true as const, code: result.checkin_code as string, expiresAt: result.expires_at as string };
}

export async function submitCommunityTrainingCheckin(code: string, studentId: string) {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (!authData?.claims.sub) {
    return { ok: false as const, error: "Masuk sebagai wali untuk mencatat kehadiran." };
  }

  const { error } = await supabase.rpc("submit_community_training_checkin", {
    p_checkin_code: code,
    p_student_id: studentId,
  });
  if (error) {
    return { ok: false as const, error: error.message.includes("kedaluwarsa")
      ? "QR latihan sudah kedaluwarsa. Kehadiran otomatis ditutup dua jam setelah jadwal mulai."
      : "Kehadiran belum tercatat. Pastikan Rider tertaut ke akun Anda dan sudah konfirmasi Ikut." };
  }
  return { ok: true as const };
}
