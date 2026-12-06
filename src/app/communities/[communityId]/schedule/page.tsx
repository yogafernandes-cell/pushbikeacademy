import { PageLoader } from "@/components/page-loader";
import { ParentAbsenceForm } from "@/components/parent-absence-form";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireCommunityParent } from "@/lib/communities/parent";
import { getGuardianStudentIds } from "@/lib/communities/guardians";

export const metadata: Metadata = {
  title: "Jadwal dan Kehadiran | Pushbike Academy Indonesia",
};

type PageProps = {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ student?: string }>;
};

type AttendanceStatus = "present" | "excused" | "sick" | "absent";

const attendanceLabels: Record<AttendanceStatus, string> = {
  present: "Hadir",
  excused: "Izin",
  sick: "Sakit",
  absent: "Tidak hadir",
};

export default function ParentSchedulePage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<PageLoader label="Memuat jadwal…" />}>
      <ParentScheduleContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ParentScheduleContent({ params, searchParams }: PageProps) {
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
  const { supabase, community, userId } = await requireCommunityParent(communityId);
  const { studentIds, error: guardianLinksError } = await getGuardianStudentIds(supabase, communityId, userId);
  const { data: students, error: studentsError } = studentIds.length > 0
    ? await supabase
      .from("students")
      .select("id, name, is_active")
      .eq("community_id", communityId)
      .in("id", studentIds)
      .order("name")
    : { data: [], error: guardianLinksError };

  const selectedStudent = students?.find((student) => student.id === query.student) ?? students?.[0] ?? null;
  let classes: { id: string; name: string; schedule: string | null; location: string | null; is_active: boolean }[] = [];
  let sessions: { id: string; class_id: string; session_date: string }[] = [];
  let attendanceBySession = new Map<string, AttendanceStatus>();
  let loadError: unknown = studentsError;

  if (selectedStudent && !studentsError) {
    const { data: enrollments, error: enrollmentsError } = await supabase
      .from("enrollments")
      .select("class_id")
      .eq("community_id", communityId)
      .eq("student_id", selectedStudent.id);
    loadError = loadError || enrollmentsError;
    const classIds = [...new Set((enrollments ?? []).map((enrollment) => enrollment.class_id))];

    if (classIds.length > 0 && !enrollmentsError) {
      const [classResult, sessionResult] = await Promise.all([
        supabase
          .from("classes")
          .select("id, name, schedule, location, is_active")
          .eq("community_id", communityId)
          .in("id", classIds)
          .order("name"),
        supabase
          .from("sessions")
          .select("id, class_id, session_date")
          .eq("community_id", communityId)
          .in("class_id", classIds)
          .order("session_date", { ascending: false })
          .limit(100),
      ]);
      classes = classResult.data ?? [];
      sessions = sessionResult.data ?? [];
      loadError = loadError || classResult.error || sessionResult.error;

      if (sessions.length > 0) {
        const { data: attendances, error: attendanceError } = await supabase
          .from("attendances")
          .select("session_id, status")
          .eq("community_id", communityId)
          .eq("student_id", selectedStudent.id)
          .in("session_id", sessions.map((session) => session.id));
        loadError = loadError || attendanceError;
        attendanceBySession = new Map((attendances ?? []).map((attendance) => [
          attendance.session_id,
          attendance.status as AttendanceStatus,
        ]));
      }
    }
  }

  const classNames = new Map(classes.map((classRecord) => [classRecord.id, classRecord.name]));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const presentCount = sessions.filter((session) => attendanceBySession.get(session.id) === "present").length;
  const unrecordedCount = sessions.filter((session) => session.session_date <= today && !attendanceBySession.has(session.id)).length;

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-5 sm:pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="community-section-label">Untuk orang tua</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Jadwal dan kehadiran</h1>
            </div>
            <Link className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-muted" href={`/communities/${communityId}/progress${selectedStudent ? `?student=${selectedStudent.id}` : ""}`}>
              Lihat progres Rider
            </Link>
          </div>
        </header>

        {loadError ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Jadwal atau kehadiran belum dapat dimuat. Coba muat ulang halaman.</p>
        ) : students && students.length > 0 ? (
          <>
            <form className="mt-5 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-end sm:p-5" method="get">
              <label className="space-y-2 text-sm font-medium" htmlFor="student">
                <span>Pilih Rider</span>
                <select className="h-11 w-full rounded-xl border border-input bg-background px-3" defaultValue={selectedStudent?.id} id="student" name="student">
                  {students.map((student) => <option key={student.id} value={student.id}>{student.name}{student.is_active ? "" : " · Nonaktif"}</option>)}
                </select>
              </label>
              <button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground" type="submit">Tampilkan</button>
            </form>

            {selectedStudent && (
              <>
                <section aria-label="Ringkasan kehadiran" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Kelas terdaftar</p><p className="mt-1 text-2xl font-semibold">{classes.length}</p></div>
                  <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Hadir</p><p className="mt-1 text-2xl font-semibold">{presentCount}</p></div>
                  <div className="col-span-2 rounded-2xl border border-border bg-card p-4 sm:col-span-1"><p className="text-xs text-muted-foreground">Belum dicatat</p><p className="mt-1 text-2xl font-semibold">{unrecordedCount}</p></div>
                </section>

                <section className="mt-8" aria-labelledby="parent-classes-heading">
                  <h2 className="text-xl font-semibold tracking-tight" id="parent-classes-heading">Jadwal kelas</h2>
                  {classes.length > 0 ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {classes.map((classRecord) => (
                        <article className="rounded-2xl border border-border bg-card p-4 sm:p-5" key={classRecord.id}>
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-semibold">{classRecord.name}</h3>
                            {!classRecord.is_active && <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">Kelas nonaktif</span>}
                          </div>
                          <p className="mt-3 text-sm leading-6 text-muted-foreground">{classRecord.schedule || "Jadwal belum diatur."}</p>
                          {classRecord.location && <p className="mt-1 text-sm text-muted-foreground">Lokasi: {classRecord.location}</p>}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 rounded-2xl border border-dashed border-border p-5 text-sm leading-6 text-muted-foreground">Rider ini belum terdaftar di kelas. Hubungi admin komunitas untuk memastikan jadwalnya.</p>
                  )}
                </section>

                <section className="mt-8" aria-labelledby="parent-attendance-heading">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-semibold tracking-tight" id="parent-attendance-heading">Riwayat kehadiran</h2>
                      <p className="mt-1 text-sm text-muted-foreground">Pertemuan tanpa catatan ditampilkan sebagai belum dicatat, bukan tidak hadir.</p>
                    </div>
                    <p className="text-xs text-muted-foreground">Maksimal 100 pertemuan terbaru</p>
                  </div>
                  {sessions.length > 0 ? (
                    <ol className="mt-4 space-y-3">
                      {sessions.map((session) => {
                        const status = attendanceBySession.get(session.id);
                        const isUpcoming = session.session_date > today;
                        return (
                          <li className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between" key={session.id}>
                            <div>
                              <p className="font-medium">{classNames.get(session.class_id) ?? "Kelas"}</p>
                              <p className="mt-1 text-sm text-muted-foreground">{formatDate(session.session_date)}</p>
                            </div>
                            <span className={`inline-flex w-fit rounded-full px-3 py-1 text-sm font-medium ${status ? statusClassName(status) : "bg-muted text-muted-foreground"}`}>
                              {status ? attendanceLabels[status] : isUpcoming ? "Akan datang" : "Belum dicatat"}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="mt-4 rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Belum ada pertemuan yang tercatat.</p>
                  )}
                </section>

                {selectedStudent.is_active && classes.length > 0 && (
                  <ParentAbsenceForm
                    classes={classes.filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name }))}
                    communityId={communityId}
                    studentId={selectedStudent.id}
                    studentName={selectedStudent.name}
                    today={today}
                  />
                )}
              </>
            )}
          </>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-border p-6 text-center">
            <h2 className="font-semibold">Belum ada Rider yang tertaut</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Minta admin komunitas menautkan akun Anda ke data Rider.</p>
          </div>
        )}
      </div>
    </main>
  );
}

function statusClassName(status: AttendanceStatus) {
  return {
    present: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
    excused: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100",
    sick: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100",
    absent: "bg-destructive/10 text-destructive",
  }[status];
}

function formatDate(value: string) {
  return new Date(`${value}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}
