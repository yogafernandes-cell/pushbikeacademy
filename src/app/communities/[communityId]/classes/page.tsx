import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { ClassManager, type ClassRecord, type CoachOption, type EnrollmentRecord, type StudentOption } from "@/components/class-manager";
import { CommunityMemberLinkForm } from "@/components/community-member-link-form";
import { requireCommunityAdmin } from "@/lib/communities/admin";

export const metadata: Metadata = {
  title: "Kelas | Pushbike Academy Indonesia",
};

export default function ClassesPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat kelas…" />}>
      <ClassesContent params={params} />
    </Suspense>
  );
}

async function ClassesContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, canWrite } = await requireCommunityAdmin(communityId);
  const [
    { data: classes, error: classesError },
    { data: coachMemberships, error: coachesError },
    { data: students, error: studentsError },
    { data: enrollments, error: enrollmentsError },
  ] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name, schedule, location, capacity, coach_user_id, is_active")
      .eq("community_id", communityId)
      .order("name"),
    supabase
      .from("memberships")
      .select("user_id")
      .eq("community_id", communityId)
      .eq("role", "coach"),
    supabase
      .from("students")
      .select("id, name, is_active")
      .eq("community_id", communityId)
      .order("name"),
    supabase
      .from("enrollments")
      .select("class_id, student_id")
      .eq("community_id", communityId),
  ]);

  const coachIds = coachMemberships?.map((membership) => membership.user_id) ?? [];
  const { data: coachProfiles, error: profilesError } = coachIds.length > 0
    ? await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", coachIds)
      .order("full_name")
    : { data: [], error: null };

  const coachOptions: CoachOption[] = (coachProfiles ?? []).map((profile) => ({
    id: profile.id,
    name: profile.full_name || "Coach",
  }));
  const classRecords: ClassRecord[] = classes ?? [];
  const studentOptions: StudentOption[] = students ?? [];
  const enrollmentRecords: EnrollmentRecord[] = enrollments ?? [];
  const loadError = classesError || coachesError || studentsError || enrollmentsError || profilesError;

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
              <p className="text-sm font-semibold text-primary">Operasional komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Kelas</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Data kelas tetap bisa dilihat.
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data kelas belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <section className="mt-8 space-y-6">
            <div className="rounded-xl border border-[#dce7db] bg-[#edf5eb] px-4 py-3 text-sm leading-6 text-[#355f39] dark:border-[#2c4430] dark:bg-[#1a291e] dark:text-[#b7dab6]">
              <p className="font-semibold">Kelas menyimpan kelompok dan daftar Rider tetap.</p>
              <p className="mt-1">Nonaktifkan kelompok yang sudah tidak dipakai; Rider dan riwayatnya tetap tersimpan. Untuk latihan pada tanggal tertentu dengan RSVP wali dan riwayat otomatis, buka <Link className="font-semibold underline underline-offset-2" href={`/communities/${communityId}/training`}>Latihan komunitas</Link>.</p>
            </div>
            {canWrite && (
              <CommunityMemberLinkForm canWrite={canWrite} communityId={communityId} role="coach" />
            )}
            <ClassManager
              canWrite={canWrite}
              classes={classRecords}
              coaches={coachOptions}
              communityId={communityId}
              enrollments={enrollmentRecords}
              students={studentOptions}
            />
          </section>
        )}
      </div>
    </main>
  );
}
