import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { AttendanceManager, type AttendanceRecord, type AttendanceStatus, type AttendanceStudent } from "@/components/attendance-manager";
import { AttendanceCheckinQr } from "@/components/attendance-checkin-qr";
import { requireCommunityStaff } from "@/lib/communities/staff";

export const metadata: Metadata = {
  title: "Catat Absensi | Pushbike Academy Indonesia",
};

type PageProps = {
  params: Promise<{ communityId: string; classId: string }>;
  searchParams: Promise<{ date?: string }>;
};

export default function ClassAttendancePage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<PageLoader label="Memuat absensi…" />}>
      <ClassAttendanceContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ClassAttendanceContent({ params, searchParams }: PageProps) {
  const [{ communityId, classId }, query] = await Promise.all([params, searchParams]);
  const { supabase, community, canWrite } = await requireCommunityStaff(communityId);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const selectedDate = isValidDate(query.date) ? query.date : today;

  const [
    { data: classRecord },
    { data: enrollments, error: enrollmentError },
    { data: session, error: sessionError },
  ] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name")
      .eq("id", classId)
      .eq("community_id", communityId)
      .maybeSingle(),
    supabase
      .from("enrollments")
      .select("student_id")
      .eq("community_id", communityId)
      .eq("class_id", classId),
    supabase
      .from("sessions")
      .select("id, session_notes")
      .eq("community_id", communityId)
      .eq("class_id", classId)
      .eq("session_date", selectedDate)
      .maybeSingle(),
  ]);

  if (!classRecord) notFound();

  const { data: attendanceRows, error: attendanceError } = session
    ? await supabase
      .from("attendances")
      .select("student_id, status")
      .eq("community_id", communityId)
      .eq("session_id", session.id)
    : { data: [], error: null };
  const studentIds = new Set([
    ...(enrollments?.map((enrollment) => enrollment.student_id) ?? []),
    ...(attendanceRows?.map((row) => row.student_id) ?? []),
  ]);
  const { data: studentRows, error: studentsError } = studentIds.size > 0
    ? await supabase
      .from("students")
      .select("id, name, is_active, plate_number, photo_path, emergency_contact_name, emergency_contact_phone, medical_notes")
      .eq("community_id", communityId)
      .in("id", [...studentIds])
      .order("name")
    : { data: [], error: null };

  const photoPaths = (studentRows ?? [])
    .map((s) => s.photo_path)
    .filter((p): p is string => Boolean(p));
  const photoUrlByPath = new Map<string, string>();
  if (photoPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("student-photos")
      .createSignedUrls(photoPaths, 60 * 60);
    for (const entry of signedUrls ?? []) {
      if (entry.path && entry.signedUrl) photoUrlByPath.set(entry.path, entry.signedUrl);
    }
  }

  const students: AttendanceStudent[] = (studentRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    is_active: row.is_active,
    plateNumber: row.plate_number ?? null,
    photoUrl: row.photo_path ? (photoUrlByPath.get(row.photo_path) ?? null) : null,
    emergencyContactName: row.emergency_contact_name ?? null,
    emergencyContactPhone: row.emergency_contact_phone ?? null,
    medicalNotes: row.medical_notes ?? null,
  }));
  const studentErrors = enrollmentError || studentsError || sessionError;
  const attendance: AttendanceRecord[] = (attendanceRows ?? []).map((row) => ({
    studentId: row.student_id,
    status: row.status as AttendanceStatus,
  }));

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
              <p className="community-section-label">Absensi kelas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{classRecord.name}</h1>
            </div>
            <Link className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground" href={`/communities/${communityId}/attendance`}>
              Pilih kelas lain
            </Link>
          </div>
        </header>

        <form className="mt-6 flex flex-wrap items-end gap-3" method="get">
          <label className="grid gap-2 text-sm font-medium">
            Tanggal pertemuan
            <input className="h-11 rounded-xl border border-input bg-background px-3" defaultValue={selectedDate} name="date" required type="date" />
          </label>
          <button className="h-11 rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-muted" type="submit">
            Tampilkan
          </button>
        </form>

        {studentErrors || attendanceError ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data absensi belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <>
            {selectedDate === today && <AttendanceCheckinQr canWrite={canWrite} classId={classId} communityId={communityId} />}
            <AttendanceManager
              attendance={attendance}
              canWrite={canWrite}
              classId={classId}
              communityId={communityId}
              date={selectedDate}
              key={`${classId}:${selectedDate}:${session?.id ?? "new"}`}
              initialSessionNotes={session?.session_notes ?? ""}
              sessionId={session?.id ?? null}
              students={students}
            />
          </>
        )}
      </div>
    </main>
  );
}

function isValidDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
