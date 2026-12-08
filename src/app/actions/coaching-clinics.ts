"use server";

import { revalidatePath } from "next/cache";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { sendCoachingClinicGuestActivationLink, getGoogleInvitationRedirect } from "@/lib/communities/member-activation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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
type ActionResult = { ok: true; clinicId?: string; message: string; emailDelivery?: "sent" | "partial" | "none" } | { ok: false; message: string };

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

  let sentCount = 0;
  let failedCount = 0;
  if (guestCoaches.length > 0) {
    const { data: invites, error: inviteQueryError } = await supabase.rpc("get_coaching_clinic_guest_invites", {
      p_clinic_id: clinicId,
    });
    if (inviteQueryError || !invites) {
      failedCount = guestCoaches.length;
    } else {
      const adminClient = createSupabaseAdminClient();
      const redirectTo = await getGoogleInvitationRedirect("/coach/clinics");
      for (const invite of invites as GuestCoachInvite[]) {
        const sent = await sendClinicGuestInvite({
          adminClient,
          email: invite.email,
          fullName: invite.full_name,
          assignedUserId: invite.assigned_user_id,
          redirectTo,
        });
        if (sent) sentCount += 1;
        else failedCount += 1;
      }
    }
  }

  revalidatePath(`/communities/${communityId}/clinics`);
  return {
    ok: true,
    clinicId,
    emailDelivery: guestCoaches.length === 0 ? "none" : failedCount > 0 ? "partial" : "sent",
    message: guestCoaches.length
      ? failedCount === 0
        ? `Clinic dibuat. Permintaan email undangan berhasil dikirim ke ${sentCount} coach. Jika belum terlihat, minta coach memeriksa folder Spam/Promosi.`
        : `Clinic dibuat, tetapi email undangan baru terkirim ke ${sentCount} dari ${guestCoaches.length} coach. Gunakan tombol kirim email pada daftar coach untuk mencoba lagi; periksa juga konfigurasi email Supabase.`
      : "Clinic dibuat. Tautan pendaftaran siap dibagikan kepada wali.",
  };
}

export async function sendCoachingClinicGuestInvite(
  communityId: string,
  clinicId: string,
  guestCoachId: string,
): Promise<ActionResult> {
  if (!isUuid(communityId) || !isUuid(clinicId) || !isUuid(guestCoachId)) {
    return { ok: false, message: "Data undangan coach tidak valid." };
  }
  const { supabase, canWrite } = await requireCommunityAdmin(communityId);
  if (!canWrite) return { ok: false, message: "Komunitas sedang dalam mode baca saja." };

  const { data: invites, error } = await supabase.rpc("get_coaching_clinic_guest_invites", {
    p_clinic_id: clinicId,
  });
  if (error || !invites) return { ok: false, message: "Daftar coach clinic belum dapat dimuat." };
  const invite = (invites as GuestCoachInvite[]).find((item) => item.guest_coach_id === guestCoachId);
  if (!invite?.email || invite.access_revoked_at) {
    return { ok: false, message: "Coach tidak ditemukan atau akses clinic sedang dicabut." };
  }

  const sent = await sendClinicGuestInvite({
    adminClient: createSupabaseAdminClient(),
    email: invite.email,
    fullName: invite.full_name,
    assignedUserId: invite.assigned_user_id,
    redirectTo: await getGoogleInvitationRedirect("/coach/clinics"),
  });
  if (!sent) {
    return {
      ok: false,
      message: "Email undangan belum terkirim. Periksa SMTP/email provider Supabase dan SUPABASE_SERVICE_ROLE_KEY, lalu coba lagi.",
    };
  }
  revalidatePath(`/communities/${communityId}/clinics`);
  return { ok: true, message: `Permintaan email undangan untuk ${invite.full_name} berhasil dikirim. Minta coach memeriksa Spam/Promosi jika belum masuk.` };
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

type GuestCoachInvite = {
  guest_coach_id: string;
  full_name: string;
  email: string | null;
  assigned_user_id: string | null;
  access_revoked_at: string | null;
};

async function sendClinicGuestInvite({
  adminClient,
  email,
  fullName,
  assignedUserId,
  redirectTo,
}: {
  adminClient: ReturnType<typeof createSupabaseAdminClient>;
  email: string | null;
  fullName: string;
  assignedUserId: string | null;
  redirectTo: string | null;
}) {
  if (!email || !redirectTo) return false;

  if (assignedUserId) return sendCoachingClinicGuestActivationLink(email);

  if (adminClient) {
    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo,
    });
    if (!error && data.user) return true;
  }

  // The coach may have created a Google account after the clinic row was saved,
  // or the initial auth invite may already have created the account.
  return sendCoachingClinicGuestActivationLink(email);
}
