"use server";

import { revalidatePath } from "next/cache";
import { requireCommunityAdmin } from "@/lib/communities/admin";

type GuestCoachInput = { full_name: string; email: string; expertise: string };
type ClinicInput = {
  communityId: string;
  title: string;
  details: string;
  location: string;
  startsAt: string;
  registrationDeadline: string | null;
  capacity: number | null;
  guestCoaches: GuestCoachInput[];
};
type ActionResult = { ok: true; clinicId?: string; message: string } | { ok: false; message: string };

export async function createCoachingClinic(input: ClinicInput): Promise<ActionResult> {
  const communityId = input.communityId.trim();
  const title = input.title.trim();
  const details = input.details.trim();
  const location = input.location.trim();
  const startsAt = new Date(input.startsAt);
  const deadline = input.registrationDeadline ? new Date(input.registrationDeadline) : null;
  const guestCoaches = input.guestCoaches.map((coach) => ({
    full_name: coach.full_name.trim(),
    email: coach.email.trim().toLowerCase(),
    expertise: coach.expertise.trim(),
  }));

  if (!isUuid(communityId) || title.length < 3 || title.length > 120
    || details.length > 5000 || location.length < 2 || location.length > 240
    || !Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()
    || (deadline && (!Number.isFinite(deadline.getTime()) || deadline.getTime() <= Date.now() || deadline > startsAt))
    || (input.capacity !== null && (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 500))
    || guestCoaches.length > 12
    || guestCoaches.some((coach) => coach.full_name.length < 2 || coach.full_name.length > 120
      || !isEmail(coach.email) || coach.expertise.length > 160)) {
    return { ok: false, message: "Periksa nama, email coach, lokasi, waktu, dan kapasitas clinic." };
  }

  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas sedang dalam mode baca saja." };
  const { data: clinicId, error } = await supabase.rpc("create_coaching_clinic", {
    p_host_community_id: communityId,
    p_title: title,
    p_details: details,
    p_location: location,
    p_starts_at: startsAt.toISOString(),
    p_registration_deadline: deadline?.toISOString() ?? null,
    p_capacity: input.capacity,
    p_guest_coaches: guestCoaches,
  });
  if (error || !clinicId) {
    return { ok: false, message: "Coaching Clinic belum berhasil dibuat. Periksa data lalu coba lagi." };
  }

  revalidatePath(`/communities/${communityId}/clinics`);
  return {
    ok: true,
    clinicId,
    message: guestCoaches.length
      ? "Clinic dibuat. Salin tautan akses coach dan bagikan kepada mereka. Coach harus masuk dengan Google memakai email yang didaftarkan."
      : "Clinic dibuat. Tautan pendaftaran siap dibagikan kepada wali.",
  };
}

export async function activateCoachingClinicGuestAccess(
  communityId: string,
  clinicId: string,
  guestCoachId: string,
): Promise<ActionResult> {
  if (!isUuid(communityId) || !isUuid(clinicId) || !isUuid(guestCoachId)) {
    return { ok: false, message: "Data akses coach tidak valid." };
  }
  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas sedang dalam mode baca saja." };
  const { error } = await supabase.rpc("activate_coaching_clinic_guest_access", {
    p_clinic_id: clinicId,
    p_guest_coach_id: guestCoachId,
  });
  if (error) return { ok: false, message: "Akses coach belum berhasil diaktifkan kembali." };
  revalidatePath(`/communities/${communityId}/clinics`);
  return { ok: true, message: "Akses disiapkan. Coach perlu masuk dengan Google memakai email yang didaftarkan." };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
