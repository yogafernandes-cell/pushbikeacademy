"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type AttendanceStatus = "present" | "excused" | "sick" | "absent";

export type AttendanceStudent = {
  id: string;
  name: string;
  is_active: boolean;
  plateNumber?: string | null;
  photoUrl?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  medicalNotes?: string | null;
};

export type AttendanceRecord = {
  studentId: string;
  status: AttendanceStatus;
};

type AttendanceManagerProps = {
  communityId: string;
  classId: string;
  date: string;
  sessionId: string | null;
  initialSessionNotes?: string;
  students: AttendanceStudent[];
  attendance: AttendanceRecord[];
  canWrite: boolean;
};

const statusOptions: { value: AttendanceStatus; label: string }[] = [
  { value: "present", label: "Hadir" },
  { value: "excused", label: "Izin" },
  { value: "sick", label: "Sakit" },
  { value: "absent", label: "Alpa" },
];

export function AttendanceManager({
  communityId,
  classId,
  date,
  sessionId,
  initialSessionNotes = "",
  students,
  attendance,
  canWrite,
}: AttendanceManagerProps) {
  const router = useRouter();
  const savedStatusByStudent = useMemo(
    () => new Map(attendance.map((record) => [record.studentId, record.status])),
    [attendance],
  );
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus | "">>(() =>
    Object.fromEntries(attendance.map((record) => [record.studentId, record.status])),
  );
  const [sessionNotes, setSessionNotes] = useState(initialSessionNotes);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const markedCount = Object.values(statuses).filter(Boolean).length;

  async function saveAttendance() {
    setErrorMessage("");
    setMessage("");
    setIsSaving(true);

    try {
      const supabase = createClient();
      const { data: session, error: sessionError } = await supabase
        .from("sessions")
        .upsert(
          { community_id: communityId, class_id: classId, session_date: date, session_notes: sessionNotes.trim() },
          { onConflict: "class_id,session_date" },
        )
        .select("id")
        .single();

      if (sessionError || !session) {
        setErrorMessage("Pertemuan belum berhasil disimpan. Coba lagi saat koneksi stabil.");
        notifyActionFeedback({ kind: "error", message: "Pertemuan belum berhasil disimpan. Coba lagi saat koneksi stabil." });
        return;
      }

      const markedRows = students.flatMap((student) => {
        const status = statuses[student.id];
        return status
          ? [{ community_id: communityId, session_id: session.id, student_id: student.id, status }]
          : [];
      });
      const clearIds = students
        .filter((student) => !statuses[student.id] && savedStatusByStudent.has(student.id))
        .map((student) => student.id);

      if (markedRows.length > 0) {
        const { error } = await supabase
          .from("attendances")
          .upsert(markedRows, { onConflict: "session_id,student_id" });
        if (error) {
          setErrorMessage("Catatan absensi belum berhasil disimpan. Coba lagi saat koneksi stabil.");
          notifyActionFeedback({ kind: "error", message: "Catatan absensi belum berhasil disimpan. Coba lagi saat koneksi stabil." });
          return;
        }
      }

      if (clearIds.length > 0) {
        const { error } = await supabase
          .from("attendances")
          .delete()
          .eq("community_id", communityId)
          .eq("session_id", session.id)
          .in("student_id", clearIds);
        if (error) {
          setErrorMessage("Sebagian perubahan tersimpan, tetapi catatan yang dikosongkan belum terhapus. Muat ulang lalu coba lagi.");
          notifyActionFeedback({ kind: "error", message: "Sebagian perubahan tersimpan, tetapi catatan yang dikosongkan belum terhapus. Muat ulang lalu coba lagi." });
          return;
        }
      }

      setMessage("Absensi tersimpan.");
      notifyActionFeedback({ kind: "success", message: "Absensi berhasil disimpan." });
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba simpan lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba simpan lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="mt-8">
      {!canWrite && (
        <p className="mb-5 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
          Komunitas dalam mode baca saja. Absensi ini hanya bisa dilihat.
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Daftar Rider</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {markedCount} dari {students.length} Rider sudah dicatat. Yang kosong belum dicatat.
          </p>
        </div>
        <button
          className="h-11 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
          disabled={!canWrite || isSaving || students.length === 0 || (!sessionId && markedCount === 0 && !sessionNotes.trim())}
          onClick={saveAttendance}
          type="button"
        >
          {isSaving ? "Menyimpan…" : "Simpan absensi"}
        </button>
      </div>

      <div className="mb-5 rounded-2xl border border-border bg-card p-4">
        <label className="grid gap-1.5 text-sm font-medium">
          Materi / Catatan Latihan Hari Ini <span className="font-normal text-muted-foreground">(opsional)</span>
          <textarea
            className="min-h-20 rounded-xl border border-input bg-background p-3 text-sm"
            disabled={!canWrite || isSaving}
            maxLength={500}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="Misal: Fokus balance glide & tikungan U-turn, 2 anak baru trial"
            value={sessionNotes}
          />
        </label>
      </div>

      {students.length > 0 ? (
        <div className="space-y-3">
          {students.map((student) => (
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between" key={student.id}>
              <div className="flex min-w-0 items-start gap-3">
                {student.photoUrl ? (
                  <Image
                    alt={student.name}
                    className="size-11 shrink-0 rounded-xl object-cover"
                    height={44}
                    src={student.photoUrl}
                    unoptimized
                    width={44}
                  />
                ) : (
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-sm font-semibold text-muted-foreground">
                    {student.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{student.name}</span>
                    {student.plateNumber && (
                      <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        #{student.plateNumber}
                      </span>
                    )}
                    {!student.is_active && <span className="text-xs text-muted-foreground">Nonaktif</span>}
                  </div>
                  {student.medicalNotes && (
                    <p className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                      Medis: {student.medicalNotes}
                    </p>
                  )}
                  {(student.emergencyContactName || student.emergencyContactPhone) && (
                    <p className="text-xs text-muted-foreground">
                      Darurat: {student.emergencyContactName ?? "Wali"}
                      {student.emergencyContactPhone && (
                        <>
                          {" · "}
                          <a className="font-medium text-primary underline" href={`tel:${student.emergencyContactPhone}`}>
                            {student.emergencyContactPhone}
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>
              <select
                aria-label={`Status kehadiran ${student.name}`}
                className="h-11 w-full shrink-0 rounded-xl border border-input bg-background px-3 text-sm sm:max-w-xs"
                disabled={!canWrite || isSaving}
                onChange={(event) => setStatuses((current) => ({
                  ...current,
                  [student.id]: event.target.value as AttendanceStatus | "",
                }))}
                value={statuses[student.id] ?? ""}
              >
                <option value="">Belum dicatat</option>
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <p className="font-medium">Belum ada Rider di kelas ini</p>
          <p className="mt-1 text-sm text-muted-foreground">Admin perlu mendaftarkan Rider ke kelas terlebih dahulu.</p>
        </div>
      )}

      {errorMessage && (
        <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      {message && (
        <p aria-live="polite" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
          {message}
        </p>
      )}
    </section>
  );
}
