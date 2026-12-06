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
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Latihan Komunitas | Pushbike Academy Indonesia",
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
      .select("id, name, status, trial_ends_at, subscription_ends_at")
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
  const canWrite = !getTrialState(community.status as CommunityStatus, community.trial_ends_at, community.subscription_ends_at).isReadOnly;
  const parentStudentIds = isParent
    ? await getGuardianStudentIds(supabase, communityId, userId)
    : { studentIds: [] as string[], error: null };
  const [{ data: eventRows, error: eventError }, studentResult] = await Promise.all([
    supabase.from("community_trainings")
      .select("id, title, details, starts_at, location, cancelled_at")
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
  ]);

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
    const { data, error } = await supabase.from("community_training_participants")
      .select("training_id, student_id, rsvp_status, attendance_status")
      .eq("community_id", communityId)
      .in("training_id", eventIds)
      .in("student_id", students.map((student) => student.id));
    participantError = error;
    parentResponses = (data ?? []).map((row) => ({
      trainingId: row.training_id,
      studentId: row.student_id,
      rsvpStatus: row.rsvp_status as "attending" | "not_attending",
      attendanceStatus: row.attendance_status,
    }));
  }

  const loadError = Boolean(eventError || studentResult.error || participantError);
  const events = (eventRows ?? []).map((event) => ({
    id: event.id,
    title: event.title,
    details: event.details,
    startsAt: event.starts_at,
    location: event.location,
    cancelledAt: event.cancelled_at,
  }));

  return (
    <main className="community-theme min-h-screen bg-[#f7f5f0] px-3 py-2 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl space-y-4">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section={isStaff ? "Operasional komunitas" : "Untuk orang tua"} title="Jadwal Latihan" description="Undangan, RSVP, peserta, dan kehadiran Rider dalam satu tempat." />

        {loadError ? (
          <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Data latihan belum dapat dimuat. Coba muat ulang halaman.</p>
        ) : (
          <CommunityTrainingManager
            canWrite={canWrite}
            communityId={communityId}
            events={events}
            isParent={isParent}
            isStaff={isStaff}
            nowIso={new Date().toISOString()}
            parentResponses={parentResponses}
            roster={roster}
            students={students}
          />
        )}
      </div>
    </main>
  );
}
