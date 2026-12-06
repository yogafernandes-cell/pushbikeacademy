import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { AssessmentManager, type AssessmentClass, type AssessmentIndicator } from "@/components/assessment-manager";
import { QuickAssessmentManager } from "@/components/quick-assessment-manager";
import { requireCommunityStaff } from "@/lib/communities/staff";

export const metadata: Metadata = {
  title: "Penilaian | Pushbike Academy Indonesia",
};

export default function AssessmentsPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat penilaian…" />}>
      <AssessmentsContent params={params} />
    </Suspense>
  );
}

async function AssessmentsContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, roles, userId, canWrite } = await requireCommunityStaff(communityId);
  const [classesResult, studentsResult, levelsResult] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name")
      .eq("community_id", communityId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("students")
      .select("id, name, current_level_id")
      .eq("community_id", communityId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("levels")
      .select("id, name, sort_order")
      .eq("community_id", communityId)
      .order("sort_order")
      .order("name"),
  ]);

  const classIds = (classesResult.data ?? []).map((classRecord) => classRecord.id);
  const enrollmentResult = classIds.length > 0
    ? await supabase
      .from("enrollments")
      .select("class_id, student_id")
      .eq("community_id", communityId)
      .in("class_id", classIds)
    : { data: [], error: null };

  const levelIds = (levelsResult.data ?? []).map((level) => level.id);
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

  const studentById = new Map((studentsResult.data ?? []).map((student) => [student.id, student]));
  const studentIdsByClass = new Map<string, Set<string>>();
  for (const enrollment of enrollmentResult.data ?? []) {
    const studentIds = studentIdsByClass.get(enrollment.class_id) ?? new Set<string>();
    if (studentById.has(enrollment.student_id)) studentIds.add(enrollment.student_id);
    studentIdsByClass.set(enrollment.class_id, studentIds);
  }
  const classes: AssessmentClass[] = (classesResult.data ?? []).map((classRecord) => ({
    id: classRecord.id,
    name: classRecord.name,
    students: [...(studentIdsByClass.get(classRecord.id) ?? [])]
      .map((studentId) => studentById.get(studentId))
      .filter((student): student is NonNullable<typeof student> => Boolean(student))
      .sort((left, right) => left.name.localeCompare(right.name, "id")),
  }));
  if (roles.includes("admin")) {
    classes.unshift({
      id: "all",
      name: "Semua Rider",
      students: (studentsResult.data ?? []).map(({ id, name, current_level_id }) => ({
        id,
        name,
        currentLevelId: current_level_id ?? null,
      })),
    });
  }

  const levels = (levelsResult.data ?? []).map((level) => ({
    id: level.id,
    name: level.name,
  }));

  const levelNameById = new Map((levelsResult.data ?? []).map((level) => [level.id, level.name]));
  const skillById = new Map((skillResult.data ?? []).map((skill) => [skill.id, skill]));
  const indicators: AssessmentIndicator[] = (indicatorResult.data ?? []).flatMap((indicator) => {
    if (indicator.is_archived) return [];
    const skill = skillById.get(indicator.skill_id);
    const levelName = skill ? levelNameById.get(skill.level_id) : undefined;
    if (!skill || !levelName) return [];
    return [{
      id: indicator.id,
      skillId: skill.id,
      name: indicator.name,
      type: indicator.type,
      unit: indicator.unit,
      direction: indicator.direction,
      target: indicator.target === null ? null : Number(indicator.target),
      config: indicator.config,
      skillName: skill.name,
      levelName,
    }];
  });

  const loadError = classesResult.error || studentsResult.error || enrollmentResult.error
    || levelsResult.error || skillResult.error || indicatorResult.error;

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="community-section-label">Progres Rider</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Penilaian</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Catat kemampuan Rider berdasarkan indikator kurikulum komunitas.
          </p>
        </header>

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Riwayat penilaian tetap bisa dilihat.
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data penilaian belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <>
            {roles.includes("coach") && (
              <QuickAssessmentManager canWrite={canWrite} classes={classes} communityId={communityId} indicators={indicators} userId={userId} />
            )}
            <section className="mt-8">
              <AssessmentManager
                canWrite={canWrite}
                classes={classes}
                communityId={communityId}
                indicators={indicators}
                isAdmin={roles.includes("admin")}
                levels={levels}
                userId={userId}
              />
            </section>
          </>
        )}
      </div>
    </main>
  );
}
