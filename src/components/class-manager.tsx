"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { RupiahInput } from "@/components/rupiah-input";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type CoachOption = {
  id: string;
  name: string;
};

export type StudentOption = {
  id: string;
  name: string;
  is_active: boolean;
};

export type ClassRecord = {
  id: string;
  name: string;
  schedule: string | null;
  location: string | null;
  capacity: number | null;
  coach_user_id: string | null;
  is_active: boolean;
  registration_fee: number;
  registration_open: boolean;
};

export type EnrollmentRecord = {
  class_id: string;
  student_id: string;
};

type ClassManagerProps = {
  communityId: string;
  classes: ClassRecord[];
  coaches: CoachOption[];
  students: StudentOption[];
  enrollments: EnrollmentRecord[];
  canWrite: boolean;
};

type ClassFormProps = {
  communityId: string;
  coaches: CoachOption[];
  canWrite: boolean;
  classRecord?: ClassRecord | null;
  onCreated: () => void;
};

function ClassForm({ communityId, coaches, canWrite, classRecord, onCreated }: ClassFormProps) {
  const isEditMode = !!classRecord;
  const [name, setName] = useState(classRecord?.name ?? "");
  const [schedule, setSchedule] = useState(classRecord?.schedule ?? "");
  const [location, setLocation] = useState(classRecord?.location ?? "");
  const [capacity, setCapacity] = useState(classRecord?.capacity?.toString() ?? "");
  const [registrationFee, setRegistrationFee] = useState(classRecord?.registration_fee?.toString() ?? "0");
  const [registrationOpen, setRegistrationOpen] = useState(classRecord?.registration_open ?? true);
  const [coachUserId, setCoachUserId] = useState(classRecord?.coach_user_id ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      if (isEditMode && classRecord) {
        const { error } = await createClient()
          .from("classes")
          .update({
            name: name.trim(),
            schedule: schedule.trim() || null,
            location: location.trim() || null,
            capacity: capacity ? Number(capacity) : null,
            registration_fee: registrationFee ? Number(registrationFee) : 0,
            registration_open: registrationOpen,
            coach_user_id: coachUserId || null,
          })
          .eq("id", classRecord.id)
          .eq("community_id", communityId);

        if (error) {
          const detail = error.message ? ` (${error.message})` : "";
          setErrorMessage(`Kelas belum berhasil diubah. Periksa kembali data kelas dan coach.${detail}`);
          notifyActionFeedback({ kind: "error", message: `Kelas belum berhasil diubah.${detail}` });
          return;
        }

        notifyActionFeedback({ kind: "success", message: "Kelas berhasil diubah." });
      } else {
        const { error } = await createClient()
          .from("classes")
          .insert({
            community_id: communityId,
            name: name.trim(),
            schedule: schedule.trim() || null,
            location: location.trim() || null,
            capacity: capacity ? Number(capacity) : null,
            registration_fee: registrationFee ? Number(registrationFee) : 0,
            registration_open: registrationOpen,
            coach_user_id: coachUserId || null,
          });

        if (error) {
          setErrorMessage("Kelas belum berhasil dibuat. Periksa kembali data kelas dan coach.");
          notifyActionFeedback({ kind: "error", message: "Kelas belum berhasil dibuat. Periksa kembali data kelas dan coach." });
          return;
        }

        setName("");
        setSchedule("");
        setLocation("");
        setCapacity("");
        setRegistrationFee("0");
        setRegistrationOpen(true);
        setCoachUserId("");
        notifyActionFeedback({ kind: "success", message: "Kelas berhasil dibuat." });
      }

      onCreated();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="rounded-2xl border border-border bg-card p-5 sm:p-6" onSubmit={handleSubmit}>
      <h2 className="font-semibold">{isEditMode ? "Ubah kelas" : "Buat kelas"}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2 text-sm font-medium">
          Nama kelas
          <input
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={100}
            minLength={1}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Coach <span className="font-normal text-muted-foreground">(opsional)</span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            onChange={(event) => setCoachUserId(event.target.value)}
            value={coachUserId}
          >
            <option value="">Belum ditentukan</option>
            {coaches.map((coach) => (
              <option key={coach.id} value={coach.id}>{coach.name}</option>
            ))}
          </select>
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Jadwal <span className="font-normal text-muted-foreground">(opsional)</span>
          <input
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={160}
            onChange={(event) => setSchedule(event.target.value)}
            placeholder="Contoh: Sabtu, pukul 08.00"
            value={schedule}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Lokasi <span className="font-normal text-muted-foreground">(opsional)</span>
          <input
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={160}
            onChange={(event) => setLocation(event.target.value)}
            value={location}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Kapasitas <span className="font-normal text-muted-foreground">(opsional)</span>
          <input
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            min={1}
            max={500}
            onChange={(event) => setCapacity(event.target.value)}
            type="number"
            value={capacity}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Biaya pendaftaran Member (Rp)
          <RupiahInput
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            onValueChange={setRegistrationFee}
            value={registrationFee}
          />
          <span className="block text-xs font-normal text-muted-foreground">Isi 0 jika gratis, atau nominal biaya pendaftaran reguler.</span>
        </label>

        <label className="flex items-center gap-2.5 text-sm font-medium sm:col-span-2">
          <input
            checked={registrationOpen}
            className="size-4 rounded border-input"
            disabled={!canWrite || isSubmitting}
            onChange={(event) => setRegistrationOpen(event.target.checked)}
            type="checkbox"
          />
          <span>Buka pendaftaran mandiri (tampilkan kelas ini di formulir pendaftaran wali)</span>
        </label>
      </div>

      {coaches.length === 0 && (
        <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
          Belum ada coach terdaftar. Kelas tetap bisa dibuat/diubah tanpa coach, lalu coach dapat diatur di jadwal latihan atau nanti di sini.
        </p>
      )}
      {errorMessage && (
        <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      <button
        className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
        disabled={!canWrite || isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Menyimpan…" : isEditMode ? "Simpan perubahan" : "Buat kelas"}
      </button>
    </form>
  );
}

type ClassRosterProps = {
  communityId: string;
  classId: string;
  students: StudentOption[];
  enrolledStudentIds: string[];
  canWrite: boolean;
};

function ClassRoster({ communityId, classId, students, enrolledStudentIds, canWrite }: ClassRosterProps) {
  const router = useRouter();
  const [rosterOpen, setRosterOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set(enrolledStudentIds));
  const [pendingIds, setPendingIds] = useState(() => new Set<string>());
  const [errorMessage, setErrorMessage] = useState("");

  async function setEnrollment(studentId: string, shouldEnroll: boolean) {
    setErrorMessage("");
    setPendingIds((current) => new Set(current).add(studentId));

    try {
      const supabase = createClient();
      const result = shouldEnroll
        ? await supabase.from("enrollments").insert({
          community_id: communityId,
          class_id: classId,
          student_id: studentId,
        })
        : await supabase
          .from("enrollments")
          .delete()
          .eq("community_id", communityId)
          .eq("class_id", classId)
          .eq("student_id", studentId);

      if (result.error) {
        setErrorMessage("Pendaftaran Rider ke kelas belum berhasil. Coba lagi.");
        return;
      }

      setSelectedIds((current) => {
        const next = new Set(current);
        if (shouldEnroll) next.add(studentId);
        else next.delete(studentId);
        return next;
      });
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(studentId);
        return next;
      });
    }
  }

  return (
    <div className="mt-5 border-t border-border pt-4">
      <button className="min-h-10 rounded-xl border border-border px-3 text-sm font-medium hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => setRosterOpen(true)} type="button">
        Rider kelas ({selectedIds.size})
      </button>
      <FormModal open={rosterOpen} onClose={() => setRosterOpen(false)} title={`Rider kelas (${selectedIds.size})`} description="Pilih Rider yang terdaftar di kelas ini.">
      {students.length > 0 ? (
        <div className="grid gap-2 p-1 sm:grid-cols-2">
          {students.map((student) => {
            const isEnrolled = selectedIds.has(student.id);
            return (
              <label className={`flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm ${!student.is_active ? "text-muted-foreground" : ""}`} key={student.id}>
                <input
                  checked={isEnrolled}
                  disabled={!canWrite || pendingIds.has(student.id) || (!student.is_active && !isEnrolled)}
                  onChange={(event) => setEnrollment(student.id, event.target.checked)}
                  type="checkbox"
                />
                <span className="min-w-0 flex-1 truncate">{student.name}</span>
                {!student.is_active && <span className="text-xs">Nonaktif</span>}
              </label>
            );
          })}
        </div>
      ) : (
        <p className="p-1 text-sm text-muted-foreground">Tambahkan Rider terlebih dahulu untuk mengisi kelas.</p>
      )}
      {errorMessage && (
        <p aria-live="polite" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      </FormModal>
    </div>
  );
}

export function ClassManager({
  communityId,
  classes,
  coaches,
  students,
  enrollments,
  canWrite,
}: ClassManagerProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRecord | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [showClassList, setShowClassList] = useState(true);
  const [classActionId, setClassActionId] = useState<string | null>(null);
  const [classActionError, setClassActionError] = useState<string | null>(null);
  const coachNames = new Map(coaches.map((coach) => [coach.id, coach.name]));
  const activeClasses = classes.filter((classRecord) => classRecord.is_active);
  const inactiveClasses = classes.filter((classRecord) => !classRecord.is_active);
  const visibleClasses = showInactive ? [...activeClasses, ...inactiveClasses] : activeClasses;
  const enrollmentByClass = new Map<string, string[]>();
  for (const enrollment of enrollments) {
    const studentIds = enrollmentByClass.get(enrollment.class_id) ?? [];
    studentIds.push(enrollment.student_id);
    enrollmentByClass.set(enrollment.class_id, studentIds);
  }

  async function setClassActive(classRecord: ClassRecord, isActive: boolean) {
    if (!isActive && !window.confirm(`Nonaktifkan kelompok “${classRecord.name}”? Rider dan riwayat kelas tetap tersimpan.`)) return;
    setClassActionError(null);
    setClassActionId(classRecord.id);
    const { error } = await createClient().from("classes")
      .update({ is_active: isActive })
      .eq("id", classRecord.id)
      .eq("community_id", communityId);
    if (error) setClassActionError("Status kelompok belum berhasil diperbarui. Coba lagi.");
    setClassActionId(null);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      {canWrite && (
        <>
          <button className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 pba-uiverse-btn" onClick={() => setCreateOpen(true)} type="button">
            Buat kelas
          </button>
          <FormModal open={createOpen} onClose={() => setCreateOpen(false)} title="Buat kelas" description="Atur nama kelas, coach, jadwal, lokasi, dan kapasitas.">
            <ClassForm
              canWrite={canWrite}
              coaches={coaches}
              communityId={communityId}
              onCreated={() => { setCreateOpen(false); router.refresh(); }}
            />
          </FormModal>
          <FormModal open={editOpen} onClose={() => { setEditOpen(false); setEditingClass(null); }} title="Ubah kelas" description="Ubah nama, coach, jadwal, lokasi, kapasitas, dan pengaturan pendaftaran kelas.">
            <ClassForm
              key={String(editingClass?.id ?? "")}
              canWrite={canWrite}
              coaches={coaches}
              communityId={communityId}
              classRecord={editingClass ?? undefined}
              onCreated={() => { setEditOpen(false); setEditingClass(null); router.refresh(); }}
            />
          </FormModal>
        </>
      )}

      <section aria-labelledby="class-list-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold" id="class-list-heading">Kelompok kelas</h2>
            <p className="mt-1 text-sm text-muted-foreground">{activeClasses.length} kelompok aktif</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {visibleClasses.length > 1 && (
              <button
                className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
                onClick={() => setShowClassList((value) => !value)}
                type="button"
              >
                {showClassList ? "Sembunyikan" : `Tampilkan (${visibleClasses.length})`}
              </button>
            )}
            {inactiveClasses.length > 0 && (
              <button className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => setShowInactive((value) => !value)} type="button">
                {showInactive ? "Sembunyikan kelompok nonaktif" : `Tampilkan kelompok nonaktif (${inactiveClasses.length})`}
              </button>
            )}
          </div>
        </div>
        {classActionError && <p aria-live="assertive" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{classActionError}</p>}

        {!showClassList ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border bg-card/50 p-4 text-sm text-muted-foreground">
            Daftar kelas disembunyikan ({visibleClasses.length} kelas).
          </p>
        ) : visibleClasses.length > 0 ? (
          <div className="mt-4 space-y-3">
            {visibleClasses.map((classRecord) => (
              <article className="rounded-2xl border border-border bg-card p-5 sm:p-6" key={classRecord.id}>
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{classRecord.name}</h3>
                      {!classRecord.is_active && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">Nonaktif · riwayat tersimpan</span>}
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      coach: {classRecord.coach_user_id ? coachNames.get(classRecord.coach_user_id) ?? "Akun tertaut" : "Belum ditautkan"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      {classRecord.schedule && <span>{classRecord.schedule}</span>}
                      {classRecord.location && <span>{classRecord.location}</span>}
                      {classRecord.capacity && <span>Kapasitas {classRecord.capacity}</span>}
                      {classRecord.registration_fee && classRecord.registration_fee > 0 && (
                        <span>Biaya pendaftaran Rp {classRecord.registration_fee}</span>
                      )}
                      {!classRecord.registration_open && (
                        <span>Pendaftaran tertutup</span>
                      )}
                    </div>
                  </div>
                  {canWrite && (
                    <>
                      <button
                        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm"
                        disabled={classActionId === classRecord.id}
                        onClick={() => void setClassActive(classRecord, !classRecord.is_active)}
                        type="button"
                      >
                        {classActionId === classRecord.id ? "Menyimpan…" : classRecord.is_active ? "Nonaktifkan" : "Aktifkan kembali"}
                      </button>
                      <button
                        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm"
                        disabled={classActionId === classRecord.id}
                        onClick={() => {
                          setEditingClass(classRecord);
                          setEditOpen(true);
                        }}
                        type="button"
                      >
                        Ubah
                      </button>
                    </>
                  )}
                </div>
                <ClassRoster
                  canWrite={canWrite && classRecord.is_active}
                  classId={classRecord.id}
                  communityId={communityId}
                  enrolledStudentIds={enrollmentByClass.get(classRecord.id) ?? []}
                  key={`${classRecord.id}:${(enrollmentByClass.get(classRecord.id) ?? []).slice().sort().join(",")}`}
                  students={students}
                />
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">{classes.length === 0 ? "Belum ada kelompok kelas" : "Belum ada kelompok aktif"}</p>
            <p className="mt-1 text-sm text-muted-foreground">{classes.length === 0 ? "Tautkan coach, lalu buat kelompok kelas pertama." : "Tampilkan kelompok nonaktif untuk mengaktifkan kembali kelompok lama."}</p>
          </div>
        )}
      </section>
    </div>
  );
}
