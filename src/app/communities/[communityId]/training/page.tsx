import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { CommunityTrainingManager } from "@/components/community-training-manager";
import { createClient } from "@/lib/supabase/server";
import { getTrialState, type CommunityStatus } from "@/lib/trial";
import { CommunityPageHeader } from "@/components/community-page-header";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";
import { getGuardianStudentIds } from "@/lib/communities/guardians";
import { isCommunityOwner } from "@/lib/communities/owner";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Jadwal Latihan | Pushbike Academy Indonesia",
};

type PageProps = { params: Promise<{ communityId: string }> };

export default function CommunityTrainingPage({ params }: PageProps) {
  return (
    <Suspense fallback={<PageLoader label="Memuat latihan…" />}>
      <CommunityTrainingContent params={params} />
    </Suspense>
  );
}

async function CommunityTrainingContent({ params }: PageProps) {
  await connection();
  const { communityId } = await params;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase.from("communities")
      .select("id, name, status, trial_ends_at, subscription_ends_at, settings")
      .eq("id", communityId)
      .maybeSingle(),
    supabase.from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .in("role", ["admin", "coach", "parent"]),
  ]);
  if (!community || !memberships?.length) notFound();

  const activeRole = await getActiveCommunityWorkspaceRole(
    communityId,
    memberships.map((membership) => membership.role),
  );
  if (!activeRole) redirect("/dashboard");
  const isStaff = activeRole === "admin" || activeRole === "coach";
  const isParent = activeRole === "parent";
  const isOwner = activeRole === "admin" && await isCommunityOwner(supabase, communityId, userId);
  const canWrite = !getTrialState(community.status as CommunityStatus, community.trial_ends_at, community.subscription_ends_at).isReadOnly;
  const parentStudentIds = isParent
    ? await getGuardianStudentIds(supabase, communityId, userId)
    : { studentIds: [] as string[], error: null };
  const [{ data: eventRows, error: eventError }, studentResult, coachResult] = await Promise.all([
    supabase.from("community_trainings")
      .select("id, title, details, starts_at, location, cancelled_at, coach_user_id")
      .eq("community_id", communityId)
      .order("starts_at", { ascending: false })
      .limit(100),
    !isParent
      ? Promise.resolve({ data: [], error: null })
      : parentStudentIds.studentIds.length === 0
        ? Promise.resolve({ data: [], error: parentStudentIds.error })
        : supabase.from("students")
        .select("id, name, is_active")
        .eq("community_id", communityId)
        .in("id", parentStudentIds.studentIds)
        .order("name"),
    supabase.rpc("get_community_training_coaches", { p_community_id: communityId }),
  ]);

  const coachRows = (coachResult.data ?? []) as { user_id: string; full_name: string }[];
  const coaches = coachRows.map((coach) => ({ userId: coach.user_id, fullName: coach.full_name }));
  const coachNameById = new Map(coaches.map((coach) => [coach.userId, coach.fullName]));
  const students = (studentResult.data ?? []).map((student) => ({
    id: student.id,
    name: student.name,
    isActive: student.is_active,
  }));
  const eventIds = (eventRows ?? []).map((event) => event.id);
  let parentResponses: {
    trainingId: string;
    studentId: string;
    rsvpStatus: "attending" | "not_attending";
    attendanceStatus: "present" | "excused" | "sick" | "absent" | null;
    fieldCategory: string | null;
  }[] = [];
  let roster: {
    trainingId: string;
    studentId: string;
    studentName: string;
    rsvpStatus: "attending" | "not_attending";
    fieldCategory: string | null;
    attendanceStatus: "present" | "excused" | "sick" | "absent" | null;
  }[] = [];
  let participantError: unknown = null;

  if (eventIds.length > 0 && isStaff) {
    const { data, error } = await supabase.rpc("get_community_training_roster", { p_community_id: communityId });
    participantError = error;
    const rosterRows = (data ?? []) as {
      training_id: string;
      student_id: string;
      student_name: string;
      rsvp_status: string;
      field_category: string | null;
      attendance_status: string | null;
    }[];
    roster = rosterRows.map((row) => ({
      trainingId: row.training_id,
      studentId: row.student_id,
      studentName: row.student_name,
      rsvpStatus: row.rsvp_status as "attending" | "not_attending",
      fieldCategory: row.field_category,
      attendanceStatus: row.attendance_status as "present" | "excused" | "sick" | "absent" | null,
    }));
  }
  if (eventIds.length > 0 && isParent && students.length > 0) {
    const { data, error } = await supabase.rpc("get_my_community_training_responses", {
      p_community_id: communityId,
      p_training_ids: eventIds,
    });
    participantError = error;
    const parentResponseRows = (data ?? []) as {
      training_id: string;
      student_id: string;
      rsvp_status: string;
      attendance_status: string | null;
      field_category: string | null;
    }[];
    parentResponses = parentResponseRows.map((row) => ({
      trainingId: row.training_id,
      studentId: row.student_id,
      rsvpStatus: row.rsvp_status as "attending" | "not_attending",
      attendanceStatus: row.attendance_status as "present" | "excused" | "sick" | "absent" | null,
      fieldCategory: row.field_category,
    }));
  }

  const loadError = Boolean(eventError || studentResult.error || participantError || coachResult.error);
  const communitySettings = community?.settings && typeof community.settings === "object" && !Array.isArray(community.settings)
    ? community.settings as Record<string, unknown>
    : {};
  const communityLocation = typeof communitySettings.training_location === "string" ? communitySettings.training_location : "";
  const events = (eventRows ?? []).map((event) => ({
    id: event.id,
    title: event.title,
    details: event.details,
    startsAt: event.starts_at,
    location: event.location,
    cancelledAt: event.cancelled_at,
    coachUserId: event.coach_user_id,
    coachName: event.coach_user_id ? coachNameById.get(event.coach_user_id) ?? null : null,
  }));
  const nowIso = new Date().toISOString();
  const nearestTraining = events
    .filter((event) => !event.cancelledAt && Date.parse(event.startsAt) > Date.parse(nowIso))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];

  return (
    <main className="community-theme min-h-screen bg-[#f7f5f0] px-3 py-2 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl space-y-4">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section={isStaff ? "Operasional komunitas" : "Untuk orang tua"} title="Jadwal Latihan" description={communityLocation || nearestTraining?.location || undefined} stickyBrand />

        {loadError && <p aria-live="polite" className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">Sebagian data jadwal belum termuat. Bagian yang berhasil dimuat tetap ditampilkan; coba muat ulang untuk memperbarui data.</p>}
        <CommunityTrainingManager
          canWrite={canWrite}
          canManageLocation={isOwner}
          canAssignCoach={activeRole === "admin"}
          communityId={communityId}
          communityLocation={communityLocation}
          coaches={coaches}
          currentUserId={userId}
          events={events}
          isStaff={isStaff}
          nowIso={nowIso}
          parentResponses={parentResponses}
          roster={roster}
          students={students}
        />
      </div>
    </main>
  );
}
