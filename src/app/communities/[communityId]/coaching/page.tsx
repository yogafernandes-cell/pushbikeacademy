import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { CoachingManager, type CoachingClass, type CoachingExercise, type CoachingIndicator } from "@/components/coaching-manager";
import { requireCommunityStaff } from "@/lib/communities/staff";
import { loadCurriculumTree } from "@/lib/curriculum";

export const metadata: Metadata = {
  title: "Catatan dan Latihan | Pushbike Academy Indonesia",
};

export default function CoachingPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat catatan…" />}>
      <CoachingContent params={params} />
    </Suspense>
  );
}

async function CoachingContent({ params }: { params: Promise<{ communityId: string }> }) {
  const { communityId } = await params;
  const { supabase, community, roles, userId, canWrite } = await requireCommunityStaff(communityId);
  const [classesResult, studentsResult, treeResult, exercisesResult] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name")
      .eq("community_id", communityId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("students")
      .select("id, name, birth_date, is_active")
      .eq("community_id", communityId)
      .order("name"),
    loadCurriculumTree(supabase, communityId),
    supabase
      .from("exercises")
      .select("id, community_id, indicator_id, name, description, dosage, min_age, max_age")
      .or(`community_id.is.null,community_id.eq.${communityId}`)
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

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const studentById = new Map((studentsResult.data ?? []).map((student) => [student.id, {
    id: student.id,
    name: student.name,
    isActive: student.is_active,
    age: getAge(student.birth_date, today),
  }]));
  const studentsByClass = new Map<string, Set<string>>();
  for (const enrollment of enrollmentResult.data ?? []) {
    const ids = studentsByClass.get(enrollment.class_id) ?? new Set<string>();
    if (studentById.has(enrollment.student_id)) ids.add(enrollment.student_id);
    studentsByClass.set(enrollment.class_id, ids);
  }
  const classes: CoachingClass[] = (classesResult.data ?? []).map((classRecord) => ({
    id: classRecord.id,
    name: classRecord.name,
    students: [...(studentsByClass.get(classRecord.id) ?? [])]
      .map((id) => studentById.get(id))
      .filter((student): student is NonNullable<typeof student> => Boolean(student))
      .sort((left, right) => left.name.localeCompare(right.name, "id")),
  }));
  if (roles.includes("admin")) {
    classes.unshift({
      id: "all",
      name: "Semua Rider",
      students: [...studentById.values()].sort((left, right) => left.name.localeCompare(right.name, "id")),
    });
  }

  const indicators: CoachingIndicator[] = treeResult.levels.flatMap((level) => level.skills.flatMap((skill) =>
      skill.indicators.filter((indicator) => !indicator.is_archived).map((indicator) => ({
      id: indicator.id,
      name: indicator.name,
      levelName: level.name,
      skillName: skill.name,
    })),
  ));
  const exercises: CoachingExercise[] = (exercisesResult.data ?? []).map((exercise) => ({
    id: exercise.id,
    communityId: exercise.community_id,
    indicatorId: exercise.indicator_id,
    name: exercise.name,
    description: exercise.description,
    dosage: exercise.dosage,
    minAge: exercise.min_age,
    maxAge: exercise.max_age,
  }));
  const loadError = classesResult.error || studentsResult.error || enrollmentResult.error || treeResult.error || exercisesResult.error;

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
              <p className="text-sm font-semibold text-primary">Untuk admin dan coach</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Catatan dan latihan</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Data belum dapat dimuat. Coba muat ulang halaman.</p>
        ) : (
          <section className="mt-8">
            <CoachingManager
              canWrite={canWrite}
              classes={classes}
              communityId={communityId}
              exercises={exercises}
              indicators={indicators}
              isAdmin={roles.includes("admin")}
              userId={userId}
            />
          </section>
        )}
      </div>
    </main>
  );
}

function getAge(birthDate: string | null, today: string) {
  if (!birthDate) return null;
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [year, month, day] = today.split("-").map(Number);
  return year - birthYear - (month < birthMonth || (month === birthMonth && day < birthDay) ? 1 : 0);
}
