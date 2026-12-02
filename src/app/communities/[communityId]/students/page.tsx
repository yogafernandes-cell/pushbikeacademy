import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  StudentManager,
  type LevelOption,
  type ParentOption,
  type StudentRecord,
} from "@/components/student-manager";
import { requireCommunityAdmin } from "@/lib/communities/admin";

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
        "id, name, birth_date, gender, photo_path, emergency_contact_name, emergency_contact_phone, medical_notes, plate_number, current_level_id, parent_user_id, is_active",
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
      .createSignedUrls(photoPaths, 3600);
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
      .select("max_students")
      .eq("code", communityPlanRow.plan)
      .maybeSingle();
    if (planRow && typeof planRow.max_students === "number") {
      maxStudents = planRow.max_students;
    }
  }

  const parentIds = parentMemberships?.map((membership) => membership.user_id) ?? [];
  const { data: parentProfiles } = parentIds.length > 0
    ? await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", parentIds)
      .order("full_name")
    : { data: [] };

  const parentOptions: ParentOption[] = (parentProfiles ?? []).map((profile) => ({
    id: profile.id,
    name: profile.full_name || "Orang tua",
  }));

  const levelOptions: LevelOption[] = (levelsData ?? []).map((level) => ({
    id: level.id,
    name: level.name,
  }));

  const studentRecords: StudentRecord[] = rawStudents.map((row) => {
    const photoPath = typeof row.photo_path === "string" ? row.photo_path : null;
    return {
      id: String(row.id),
      name: String(row.name ?? ""),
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
      is_active: Boolean(row.is_active),
    };
  });

  const loadError = studentsError || parentsError;

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              className="text-sm font-semibold uppercase tracking-[0.16em] text-primary"
              href={`/communities/${communityId}`}
            >
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">Operasional komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Rider</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Data Rider tetap bisa dilihat.
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data Rider belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <section className="mt-8 space-y-6">
            <StudentManager
              canWrite={canWrite}
              communityId={communityId}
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
