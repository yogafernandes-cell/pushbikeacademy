import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
import {
  StudentManager,
  type GuardianLink,
  type LevelOption,
  type ParentOption,
  type StudentRecord,
} from "@/components/student-manager";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin, getCurrentTimestamp, getGuardianWhatsappShareUrl } from "@/lib/communities/member-activation";
import { PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS } from "@/lib/supabase/storage";

export const metadata: Metadata = {
  title: "Rider | Pushbike Academy Indonesia",
};

export default function StudentsPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat Rider…" />}
    >
      <StudentsContent params={params} />
    </Suspense>
  );
}

async function StudentsContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, canWrite } = await requireCommunityAdmin(communityId);

  const [
    extendedStudentsRes,
    { data: parentMemberships, error: parentsError },
    { data: levelsData },
    { data: communityPlanRow },
  ] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, name, nickname, birth_date, gender, photo_path, emergency_contact_name, emergency_contact_phone, medical_notes, plate_number, current_level_id, parent_user_id, is_active",
      )
      .eq("community_id", communityId)
      .order("name"),
    supabase
      .from("memberships")
      .select("user_id")
      .eq("community_id", communityId)
      .eq("role", "parent"),
    supabase
      .from("levels")
      .select("id, name, sort_order")
      .eq("community_id", communityId)
      .order("sort_order"),
    supabase
      .from("communities")
      .select("plan")
      .eq("id", communityId)
      .maybeSingle(),
  ]);

  let rawStudents: Array<Record<string, unknown>> = [];
  let studentsError = extendedStudentsRes.error;
  if (!studentsError && extendedStudentsRes.data) {
    rawStudents = extendedStudentsRes.data as Array<Record<string, unknown>>;
  } else if (studentsError) {
    // Fallback if migration for extended Rider fields has not been pushed yet
    const fallbackRes = await supabase
      .from("students")
      .select("id, name, birth_date, current_level_id, parent_user_id, is_active")
      .eq("community_id", communityId)
      .order("name");
    if (!fallbackRes.error && fallbackRes.data) {
      rawStudents = fallbackRes.data as Array<Record<string, unknown>>;
      studentsError = null;
    }
  }

  const photoPaths = rawStudents
    .map((row) => (typeof row.photo_path === "string" ? row.photo_path : null))
    .filter((path): path is string => Boolean(path));

  const signedUrlMap = new Map<string, string>();
  if (photoPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("student-photos")
      .createSignedUrls(photoPaths, PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS);
    for (const item of signedUrls ?? []) {
      if (item.path && item.signedUrl) {
        signedUrlMap.set(item.path, item.signedUrl);
      }
    }
  }

  let maxStudents: number | null = null;
  if (communityPlanRow?.plan) {
    const { data: planRow } = await supabase
      .from("subscription_plans")
      .select("max_riders")
      .eq("code", communityPlanRow.plan)
      .maybeSingle();
    if (planRow && typeof planRow.max_riders === "number") {
      maxStudents = planRow.max_riders;
    }
  }

  const parentIds = parentMemberships?.map((membership) => membership.user_id) ?? [];
  const { data: parentProfiles } = parentIds.length > 0
    ? await supabase
      .from("profiles")
      .select("id, full_name, phone")
      .in("id", parentIds)
      .order("full_name")
    : { data: [] };

  const parentOptions: ParentOption[] = (parentProfiles ?? []).map((profile) => ({
    id: profile.id,
    name: profile.full_name || "Orang tua",
    phone: profile.phone,
  }));

  const studentIds = rawStudents.map((row) => String(row.id)).filter(Boolean);
  const guardianLinksRes = studentIds.length > 0
    ? await supabase
      .from("student_guardians")
      .select("student_id, parent_user_id, invite_sent_at, invite_expires_at")
      .eq("community_id", communityId)
      .in("student_id", studentIds)
    : { data: [], error: null };
  const legacyGuardianRows = rawStudents
    .filter((row) => typeof row.parent_user_id === "string")
    .map((row) => ({
      student_id: String(row.id),
      parent_user_id: String(row.parent_user_id),
      invite_sent_at: null,
      invite_expires_at: null,
    }));
  const guardianRows = guardianLinksRes.error ? legacyGuardianRows : guardianLinksRes.data ?? [];
  const guardianUserIds = [...new Set(guardianRows.map((row) => row.parent_user_id))];
  const guardianProfileIds = [...new Set([...parentIds, ...guardianUserIds])];
  const { data: guardianProfiles } = guardianProfileIds.length > 0
    ? await supabase.from("profiles").select("id, full_name").in("id", guardianProfileIds)
    : { data: [] };
  const guardianNameById = new Map((guardianProfiles ?? []).map((profile) => [profile.id, profile.full_name || "Orang tua"]));
  const adminClient = createSupabaseAdminClient();
  const accountById = new Map<string, { email: string | null; confirmed: boolean | null }>();
  if (adminClient) {
    for (let offset = 0; offset < guardianUserIds.length; offset += 10) {
      const batch = guardianUserIds.slice(offset, offset + 10);
      const results = await Promise.all(batch.map(async (id) => {
        const { data } = await adminClient.auth.admin.getUserById(id);
        return [id, { email: data.user?.email ?? null, confirmed: data.user ? Boolean(data.user.email_confirmed_at) : null }] as const;
      }));
      for (const [id, account] of results) accountById.set(id, account);
    }
  }
  let appOrigin: string | null = null;
  try {
    appOrigin = await getAppOrigin();
  } catch {
    appOrigin = null;
  }
  const guardiansByStudentId = new Map<string, GuardianLink[]>();
  const currentTimestamp = getCurrentTimestamp();
  for (const link of guardianRows) {
    const account = accountById.get(link.parent_user_id);
    const expiresAt = link.invite_expires_at ? Date.parse(link.invite_expires_at) : NaN;
    const invitationStatus: GuardianLink["invitationStatus"] = account?.confirmed
      ? "accepted"
      : !link.invite_sent_at
        ? "not_sent"
        : Number.isFinite(expiresAt) && expiresAt <= currentTimestamp
          ? "expired"
          : "sent";
    const student = rawStudents.find((row) => String(row.id) === link.student_id);
    const guardian: GuardianLink = {
      id: link.parent_user_id,
      name: guardianNameById.get(link.parent_user_id) ?? "Orang tua",
      email: account?.email ?? null,
      invitationStatus,
      whatsappShareUrl: appOrigin && student
        ? getGuardianWhatsappShareUrl({
          origin: appOrigin,
          communityId,
          communityName: community.name,
          studentId: link.student_id,
          studentName: String(student.name ?? "Rider"),
        })
        : null,
    };
    const entries = guardiansByStudentId.get(link.student_id) ?? [];
    entries.push(guardian);
    guardiansByStudentId.set(link.student_id, entries);
  }

  const levelOptions: LevelOption[] = (levelsData ?? []).map((level) => ({
    id: level.id,
    name: level.name,
  }));

  const studentRecords: StudentRecord[] = rawStudents.map((row) => {
    const photoPath = typeof row.photo_path === "string" ? row.photo_path : null;
    return {
      id: String(row.id),
      name: String(row.name ?? ""),
      nickname: typeof row.nickname === "string" ? row.nickname : null,
      birth_date: typeof row.birth_date === "string" ? row.birth_date : null,
      gender: typeof row.gender === "string" ? row.gender : null,
      photo_path: photoPath,
      photo_url: photoPath ? (signedUrlMap.get(photoPath) ?? null) : null,
      emergency_contact_name:
        typeof row.emergency_contact_name === "string" ? row.emergency_contact_name : null,
      emergency_contact_phone:
        typeof row.emergency_contact_phone === "string" ? row.emergency_contact_phone : null,
      medical_notes: typeof row.medical_notes === "string" ? row.medical_notes : null,
      plate_number: typeof row.plate_number === "string" ? row.plate_number : null,
      current_level_id: typeof row.current_level_id === "string" ? row.current_level_id : null,
      parent_user_id: typeof row.parent_user_id === "string" ? row.parent_user_id : null,
      guardians: guardiansByStudentId.get(String(row.id)) ?? [],
      is_active: Boolean(row.is_active),
    };
  });

  const loadError = studentsError || parentsError;

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Anggota komunitas" title="Daftar Rider" description="Atur Rider, level, dan akun wali yang terhubung." />

        {!canWrite && (
          <p className="mb-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Data Rider tetap bisa dilihat.
          </p>
        )}

        {loadError ? (
          <p className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data Rider belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <section className="mt-3 space-y-4">
            <StudentManager
              canWrite={canWrite}
              communityId={communityId}
              communityName={community.name}
              levels={levelOptions}
              maxStudents={maxStudents}
              parents={parentOptions}
              students={studentRecords}
            />
          </section>
        )}
      </div>
    </main>
  );
}
