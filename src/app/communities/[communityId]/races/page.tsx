import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  RaceResultsManager,
  type RaceResultItem,
} from "@/components/race-results-manager";
import { RaceEventsManager, type RaceEventItem } from "@/components/race-events-manager";
import { getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";
import { StudentProfileTabs } from "@/components/student-profile-tabs";

export const metadata: Metadata = {
  title: "Riwayat Lomba | Pushbike Academy Indonesia",
};

export default function CommunityRacesPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ student?: string; profile?: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat riwayat lomba…" />}
    >
      <CommunityRacesContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CommunityRacesContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ student?: string; profile?: string }>;
}) {
  await connection();
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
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

  const activeRole = await getActiveCommunityWorkspaceRole(
    communityId,
    (memberships ?? []).map((membership) => membership.role),
  );
  if (!activeRole) redirect("/dashboard");
  const isStaff = activeRole === "admin" || activeRole === "coach";
  if (!community || !isStaff) notFound();
  const profileMode = activeRole === "admin" && query.profile === "1" && Boolean(query.student);

  let raceQuery = supabase
    .from("race_results")
    .select("id, student_id, event_name, event_date, category, position, notes, source, students(name)")
    .eq("community_id", communityId)
    .order("event_date", { ascending: false });
  if (profileMode && query.student) raceQuery = raceQuery.eq("student_id", query.student);

  const [{ data: activeStudents }, { data: profileStudent }, { data: raceRows }, { data: eventRows }] = await Promise.all([
    supabase
      .from("students")
      .select("id, name")
      .eq("community_id", communityId)
      .eq("is_active", true)
      .order("name"),
    profileMode && query.student
      ? supabase.from("students").select("id, name").eq("community_id", communityId).eq("id", query.student).maybeSingle()
      : Promise.resolve({ data: null }),
    raceQuery,
    supabase
      .from("race_events")
      .select("id, title, event_date, location, category_info, registration_url, notes")
      .eq("community_id", communityId)
      .order("event_date", { ascending: true }),
  ]);
  if (profileMode && !profileStudent) notFound();
  const students = [...(activeStudents ?? [])];
  if (profileStudent && !students.some((student) => student.id === profileStudent.id)) students.push(profileStudent);

  const upcomingEvents: RaceEventItem[] = (eventRows ?? []).map((ev) => ({
    id: ev.id,
    title: ev.title,
    eventDate: ev.event_date,
    location: ev.location,
    categoryInfo: ev.category_info,
    registrationUrl: ev.registration_url,
    notes: ev.notes,
  }));

  const results: RaceResultItem[] = (raceRows ?? []).map((r) => {
    const st = Array.isArray(r.students) ? r.students[0] : r.students;
    return {
      id: r.id,
      student_id: r.student_id,
      student_name: st?.name ?? "Rider",
      event_name: r.event_name,
      event_date: r.event_date,
      category: r.category,
      position: r.position,
      notes: r.notes,
      source: (r.source as "manual" | "racepushbike") ?? "manual",
    };
  });

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke {community.name}</BackLink>
            <h1 className="mt-1 text-2xl font-bold text-[#17211e] dark:text-[#edf2ee]">
              {profileMode ? `Riwayat Lomba · ${profileStudent?.name ?? "Rider"}` : "Riwayat Lomba & Prestasi"}
            </h1>
            <p className="text-sm text-[#748078] dark:text-[#9aa89e]">
              {profileMode ? "Riwayat lomba Rider ini." : "Catat hasil lomba Rider secara manual (siap disambungkan ke racepushbike.com)."}
            </p>
          </div>
          <ThemeToggle />
        </div>

        {profileMode && profileStudent && <StudentProfileTabs activeTab="races" communityId={communityId} studentId={profileStudent.id} />}

        {!profileMode && <RaceEventsManager
            canWrite={isStaff}
            communityId={communityId}
            events={upcomingEvents}
            userId={userId}
          />}

        <RaceResultsManager
          communityId={communityId}
          userId={userId}
          students={profileMode && profileStudent ? [profileStudent] : students}
          results={results}
          initialStudentId={profileMode ? profileStudent?.id : undefined}
        />
      </div>
    </main>
  );
}
