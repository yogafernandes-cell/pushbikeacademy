import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";
import { getGuardianStudentIds } from "@/lib/communities/guardians";
import { StudentProfileTabs } from "@/components/student-profile-tabs";
import { ProgressView, type ProgressLevel, type ProgressNote, type ProgressRace, type ProgressRaceEvent, type ProgressRecommendation, type ProgressResult, type ProgressStudent } from "@/components/progress-view";
import { SharedClinicReports } from "@/components/shared-clinic-reports";

export const metadata: Metadata = {
  title: "Progres Rider | Pushbike Academy Indonesia",
};

type PageProps = {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ student?: string; startDate?: string; endDate?: string; profile?: string }>;
};

export default function ProgressPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<PageLoader label="Memuat progres…" />}>
      <ProgressContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProgressContent({ params, searchParams }: PageProps) {
  await connection();
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
  const parsedStartDate = isDateOnly(query.startDate) ? query.startDate : null;
  const parsedEndDate = isDateOnly(query.endDate) ? query.endDate : null;
  const invalidDateRange = Boolean(
    (query.startDate && !parsedStartDate)
    || (query.endDate && !parsedEndDate)
    || (parsedStartDate && parsedEndDate && parsedStartDate > parsedEndDate),
  );
  const startDate = invalidDateRange ? null : parsedStartDate;
  const endDate = invalidDateRange ? null : parsedEndDate;

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase.from("communities").select("id, name").eq("id", communityId).maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId),
  ]);

  if (!community || !memberships?.length) notFound();
  const activeRole = await getActiveCommunityWorkspaceRole(
    communityId,
    memberships.map((membership) => membership.role),
  );
  if (!activeRole) redirect("/dashboard");
  const isStaff = activeRole === "admin" || activeRole === "coach";
  if (!isStaff && activeRole !== "parent") notFound();
  const profileMode = activeRole === "admin" && query.profile === "1";
  const parentStudentIds = activeRole === "parent"
    ? await getGuardianStudentIds(supabase, communityId, userId)
    : { studentIds: [] as string[], error: null };

  const studentQuery = supabase
    .from("students")
    .select("id, name, nickname, is_active, current_level_id")
    .eq("community_id", communityId)
    .order("name");
  const { data: studentRows, error: studentsError } = isStaff
    ? await (profileMode ? studentQuery : studentQuery.eq("is_active", true))
    : parentStudentIds.studentIds.length > 0
      ? await studentQuery.in("id", parentStudentIds.studentIds)
      : { data: [], error: parentStudentIds.error };

  const students: ProgressStudent[] = (studentRows ?? []).map((student) => ({
    id: student.id,
    name: student.name,
    nickname: student.nickname,
    isActive: student.is_active,
    currentLevelId: student.current_level_id,
  }));
  const selectedStudent = query.student
    ? students.find((student) => student.id === query.student) ?? null
    : students[0] ?? null;
  const hasExplicitStudent = Boolean(query.student);
  if ((profileMode || (activeRole === "parent" && hasExplicitStudent)) && !selectedStudent) notFound();

  let levels: ProgressLevel[] = [];
  let results: ProgressResult[] = [];
  let notes: ProgressNote[] = [];
  let recommendations: ProgressRecommendation[] = [];
  let races: ProgressRace[] = [];
  let raceEvents: ProgressRaceEvent[] = [];
  let loadError: unknown = studentsError;

  if (selectedStudent && !studentsError) {
    const { data: levelRows, error: levelsError } = await supabase
      .from("levels")
      .select("id, name, sort_order, pass_rule")
      .eq("community_id", communityId)
      .order("sort_order")
      .order("name");
    const levelIds = (levelRows ?? []).map((level) => level.id);
    const skillResult = levelIds.length > 0
      ? await supabase
        .from("skills")
        .select("id, level_id, name, sort_order")
        .eq("community_id", communityId)
        .in("level_id", levelIds)
        .order("sort_order")
        .order("name")
      : { data: [], error: null };
    const skillIds = (skillResult.data ?? []).map((skill) => skill.id);
    const indicatorResult = skillIds.length > 0
      ? await supabase
        .from("indicators")
      .select("id, skill_id, name, type, unit, direction, target, config, sort_order, is_archived")
        .eq("community_id", communityId)
        .in("skill_id", skillIds)
        .order("sort_order")
        .order("name")
      : { data: [], error: null };

    const indicatorsBySkill = new Map<string, ProgressLevel["skills"][number]["indicators"]>();
    for (const indicator of indicatorResult.data ?? []) {
      const indicators = indicatorsBySkill.get(indicator.skill_id) ?? [];
      indicators.push({
        id: indicator.id,
        name: indicator.name,
        type: indicator.type,
        unit: indicator.unit,
        direction: indicator.direction,
        target: indicator.target === null ? null : Number(indicator.target),
        config: indicator.config,
        isArchived: indicator.is_archived,
      });
      indicatorsBySkill.set(indicator.skill_id, indicators);
    }

    const skillsByLevel = new Map<string, ProgressLevel["skills"]>();
    for (const skill of skillResult.data ?? []) {
      const skills = skillsByLevel.get(skill.level_id) ?? [];
      skills.push({
        id: skill.id,
        name: skill.name,
        sortOrder: skill.sort_order,
        indicators: indicatorsBySkill.get(skill.id) ?? [],
      });
      skillsByLevel.set(skill.level_id, skills);
    }

    levels = (levelRows ?? []).map((level) => ({
      id: level.id,
      name: level.name,
      sortOrder: level.sort_order,
      passRule: level.pass_rule,
      skills: skillsByLevel.get(level.id) ?? [],
    }));

    const resultPages: ProgressResult[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      let resultQuery = supabase
        .from("assessment_results")
        .select("id, indicator_id, value_num, value_text, condition_note, assessed_at")
        .eq("community_id", communityId)
        .eq("student_id", selectedStudent.id)
        .order("assessed_at")
        .order("id");
      if (startDate) resultQuery = resultQuery.gte("assessed_at", `${startDate}T00:00:00+07:00`);
      if (endDate) resultQuery = resultQuery.lte("assessed_at", `${endDate}T23:59:59.999+07:00`);
      const { data: resultRows, error: resultError } = await resultQuery.range(offset, offset + pageSize - 1);
      if (resultError) {
        loadError = resultError;
        break;
      }
      resultPages.push(...(resultRows ?? []).map((result) => ({
        id: result.id,
        indicatorId: result.indicator_id,
        valueNum: result.value_num === null ? null : Number(result.value_num),
        valueText: result.value_text,
        conditionNote: result.condition_note,
        assessedAt: result.assessed_at,
      })));
      if (!resultRows || resultRows.length < pageSize) break;
    }
    results = resultPages;

    let notesQuery = supabase
      .from("coach_notes")
      .select("id, body, created_at")
      .eq("community_id", communityId)
      .eq("student_id", selectedStudent.id)
      .eq("visible_to_parent", true)
      .order("created_at", { ascending: false });
    let recommendationsQuery = supabase
      .from("exercise_recommendations")
      .select("id, exercise_id, custom_text, note, created_at")
      .eq("community_id", communityId)
      .eq("student_id", selectedStudent.id)
      .order("created_at", { ascending: false });
    if (startDate) {
      notesQuery = notesQuery.gte("created_at", `${startDate}T00:00:00+07:00`);
      recommendationsQuery = recommendationsQuery.gte("created_at", `${startDate}T00:00:00+07:00`);
    }
    if (endDate) {
      notesQuery = notesQuery.lte("created_at", `${endDate}T23:59:59.999+07:00`);
      recommendationsQuery = recommendationsQuery.lte("created_at", `${endDate}T23:59:59.999+07:00`);
    }
    const [notesResult, recommendationsResult] = await Promise.all([notesQuery, recommendationsQuery]);
    const exerciseIds = [...new Set((recommendationsResult.data ?? [])
      .map((recommendation) => recommendation.exercise_id)
      .filter((id): id is string => Boolean(id)))];
    const exercisesResult = exerciseIds.length > 0
      ? await supabase
        .from("exercises")
        .select("id, name, description, dosage")
        .in("id", exerciseIds)
      : { data: [], error: null };
    const exerciseById = new Map((exercisesResult.data ?? []).map((exercise) => [exercise.id, exercise]));
    notes = (notesResult.data ?? []).map((note) => ({
      id: note.id,
      body: note.body,
      createdAt: note.created_at,
    }));
    recommendations = (recommendationsResult.data ?? []).map((recommendation) => {
      const exercise = recommendation.exercise_id ? exerciseById.get(recommendation.exercise_id) : undefined;
      return {
        id: recommendation.id,
        customText: recommendation.custom_text,
        note: recommendation.note,
        createdAt: recommendation.created_at,
        exercise: exercise ? {
          name: exercise.name,
          description: exercise.description,
          dosage: exercise.dosage,
        } : null,
      };
    });
    const [{ data: raceRows }, { data: eventRows }] = await Promise.all([
      supabase
        .from("race_results")
        .select("id, event_name, event_date, category, position, notes")
        .eq("community_id", communityId)
        .eq("student_id", selectedStudent.id)
        .order("event_date", { ascending: false }),
      supabase
        .from("race_events")
        .select("id, title, event_date, location, category_info, registration_url, notes")
        .eq("community_id", communityId)
        .order("event_date", { ascending: true })
        .limit(10),
    ]);

    races = (raceRows ?? []).map((row) => ({
      id: row.id,
      eventName: row.event_name,
      eventDate: row.event_date,
      category: row.category,
      position: row.position,
      notes: row.notes,
    }));

    raceEvents = (eventRows ?? []).map((ev) => ({
      id: ev.id,
      title: ev.title,
      eventDate: ev.event_date,
      location: ev.location,
      categoryInfo: ev.category_info,
      registrationUrl: ev.registration_url,
      notes: ev.notes,
    }));

    loadError = loadError || levelsError || skillResult.error || indicatorResult.error
      || notesResult.error || recommendationsResult.error || exercisesResult.error;
  }

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section={isStaff ? "Operasional komunitas" : "Untuk orang tua"} title="Progres Rider" description={selectedStudent ? `Perkembangan ${selectedStudent.name} dari hasil penilaian coach.` : "Lihat capaian keterampilan dan riwayat penilaian Rider."} />
        {!isStaff && selectedStudent && (
          <div className="mb-3 flex flex-wrap gap-2">
            <Link className="inline-flex min-h-11 items-center rounded-xl border border-[#e9e1d5] bg-white px-3 text-xs font-bold text-[#344137] dark:border-border dark:bg-card dark:text-foreground" href={`/communities/${communityId}/schedule?student=${selectedStudent.id}`}>
              Jadwal dan kehadiran
            </Link>
            {activeRole === "parent" && hasExplicitStudent && students.length > 1 && (
              <Link className="inline-flex min-h-11 items-center rounded-xl border border-[#e9e1d5] bg-white px-3 text-xs font-bold text-[#344137] dark:border-border dark:bg-card dark:text-foreground" href={`/communities/${communityId}/progress`}>
                Pilih Rider lain
              </Link>
            )}
          </div>
        )}

        {profileMode && selectedStudent && <StudentProfileTabs activeTab="progress" communityId={communityId} studentId={selectedStudent.id} />}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data progres belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <section className="mt-4">
            <ProgressView communityId={communityId} communityName={community.name} dateRangeError={invalidDateRange} endDate={parsedEndDate ?? ""} levels={levels} lockStudentSelection={activeRole === "parent" && hasExplicitStudent} notes={notes} profileMode={profileMode} raceEvents={raceEvents} races={races} recommendations={recommendations} results={results} selectedStudent={selectedStudent} showCsvExport={isStaff} startDate={parsedStartDate ?? ""} students={profileMode && selectedStudent ? [selectedStudent] : students} />
            {isStaff && selectedStudent && <SharedClinicReports communityId={communityId} studentId={selectedStudent.id} />}
          </section>
        )}
      </div>
    </main>
  );
}

function isDateOnly(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
