"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { InlineLoader } from "@/components/page-loader";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { useVoiceInput } from "@/hooks/use-voice-input";
import { Mic } from "lucide-react";

export type CoachingStudent = {
  id: string;
  name: string;
  age: number | null;
  isActive: boolean;
};

export type CoachingClass = {
  id: string;
  name: string;
  students: CoachingStudent[];
};

export type CoachingIndicator = {
  id: string;
  name: string;
  levelName: string;
  skillName: string;
};

export type CoachingExercise = {
  id: string;
  communityId: string | null;
  indicatorId: string | null;
  name: string;
  description: string | null;
  dosage: string | null;
  minAge: number | null;
  maxAge: number | null;
};

type CoachingManagerProps = {
  communityId: string;
  classes: CoachingClass[];
  indicators: CoachingIndicator[];
  exercises: CoachingExercise[];
  userId: string;
  isAdmin: boolean;
  canWrite: boolean;
};

type CoachNote = {
  id: string;
  body: string;
  visible_to_parent: boolean;
  author_id: string | null;
  created_at: string;
};

type ExerciseRecommendation = {
  id: string;
  exercise_id: string | null;
  custom_text: string | null;
  note: string | null;
  recommended_by: string | null;
  created_at: string;
};

type StudentCoachingProps = {
  communityId: string;
  student: CoachingStudent;
  exercises: CoachingExercise[];
  userId: string;
  isAdmin: boolean;
  canWrite: boolean;
};

const inputClassName = "h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const labelClassName = "block space-y-2 text-sm font-medium";
const primaryButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60";
const dangerButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl px-3 py-2 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60";

function formatDate(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function CoachingManager({ communityId, classes, indicators, exercises, userId, isAdmin, canWrite }: CoachingManagerProps) {
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const selectedClass = classes.find((classRecord) => classRecord.id === classId);
  const selectedStudent = selectedClass?.students.find((student) => student.id === studentId);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClassName}>
            Kelas
            <select className={inputClassName} onChange={(event) => {
              setClassId(event.target.value);
              setStudentId("");
            }} value={classId}>
              <option value="">Pilih kelas</option>
              {classes.map((classRecord) => <option key={classRecord.id} value={classRecord.id}>{classRecord.name}</option>)}
            </select>
          </label>
          <label className={labelClassName}>
            Rider
            <select className={inputClassName} disabled={!selectedClass} onChange={(event) => setStudentId(event.target.value)} value={studentId}>
              <option value="">Pilih Rider</option>
              {selectedClass?.students.map((student) => <option key={student.id} value={student.id}>{student.name}{student.isActive ? "" : " · Nonaktif"}</option>)}
            </select>
          </label>
        </div>
        {classes.length === 0 && <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Belum ada kelas aktif yang bisa dikelola.</p>}
        {selectedClass && selectedClass.students.length === 0 && <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Belum ada Rider di kelas ini.</p>}
      </section>

      {selectedStudent && (
        <StudentCoachingPanel
          canWrite={canWrite}
          communityId={communityId}
          exercises={exercises}
          isAdmin={isAdmin}
          key={selectedStudent.id}
          student={selectedStudent}
          userId={userId}
        />
      )}

      <ExerciseLibraryEditor canWrite={canWrite} communityId={communityId} exercises={exercises} indicators={indicators} />
    </div>
  );
}

function StudentCoachingPanel({ communityId, student, exercises, userId, isAdmin, canWrite }: StudentCoachingProps) {
  const [notes, setNotes] = useState<CoachNote[]>([]);
  const [recommendations, setRecommendations] = useState<ExerciseRecommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const refreshRecords = useCallback(async () => {
    const supabase = createClient();
    const [notesResult, recommendationsResult] = await Promise.all([
      supabase
        .from("coach_notes")
        .select("id, body, visible_to_parent, author_id, created_at")
        .eq("community_id", communityId)
        .eq("student_id", student.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("exercise_recommendations")
        .select("id, exercise_id, custom_text, note, recommended_by, created_at")
        .eq("community_id", communityId)
        .eq("student_id", student.id)
        .order("created_at", { ascending: false }),
    ]);
    if (notesResult.error || recommendationsResult.error) {
      setLoadError("Catatan atau rekomendasi belum dapat dimuat. Coba muat ulang halaman.");
      return;
    }
    setNotes((notesResult.data ?? []) as CoachNote[]);
    setRecommendations((recommendationsResult.data ?? []) as ExerciseRecommendation[]);
    setLoadError("");
  }, [communityId, student.id]);

  useEffect(() => {
    let isCurrent = true;
    async function loadRecords() {
      const supabase = createClient();
      const [notesResult, recommendationsResult] = await Promise.all([
        supabase
          .from("coach_notes")
          .select("id, body, visible_to_parent, author_id, created_at")
          .eq("community_id", communityId)
          .eq("student_id", student.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("exercise_recommendations")
          .select("id, exercise_id, custom_text, note, recommended_by, created_at")
          .eq("community_id", communityId)
          .eq("student_id", student.id)
          .order("created_at", { ascending: false }),
      ]);
      if (!isCurrent) return;
      if (notesResult.error || recommendationsResult.error) {
        setLoadError("Catatan atau rekomendasi belum dapat dimuat. Coba muat ulang halaman.");
      } else {
        setNotes((notesResult.data ?? []) as CoachNote[]);
        setRecommendations((recommendationsResult.data ?? []) as ExerciseRecommendation[]);
      }
      setIsLoading(false);
    }
    void loadRecords();
    return () => {
      isCurrent = false;
    };
  }, [communityId, student.id]);

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">Rider terpilih</p>
        <h2 className="mt-1 text-2xl font-semibold">{student.name}</h2>
        {!student.isActive && <p className="mt-1 text-sm text-muted-foreground">Rider nonaktif. Riwayat tetap tersedia.</p>}
      </div>

      {loadError && <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{loadError}</p>}
      {isLoading ? <InlineLoader label="Memuat catatan dan rekomendasi…" /> : <>
        <NoteSection canWrite={canWrite} communityId={communityId} isAdmin={isAdmin} notes={notes} onSaved={refreshRecords} studentId={student.id} userId={userId} />
        <RecommendationSection canWrite={canWrite} communityId={communityId} exercises={exercises} isAdmin={isAdmin} onSaved={refreshRecords} recommendations={recommendations} student={student} userId={userId} />
      </>}
    </section>
  );
}

function NoteSection({ communityId, studentId, notes, canWrite, isAdmin, userId, onSaved }: {
  communityId: string;
  studentId: string;
  notes: CoachNote[];
  canWrite: boolean;
  isAdmin: boolean;
  userId: string;
  onSaved: () => Promise<void>;
}) {
  const [body, setBody] = useState("");
  const [visibleToParent, setVisibleToParent] = useState(true);
  const [editing, setEditing] = useState<CoachNote | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const appendVoiceText = useCallback((transcript: string) => {
    const spokenText = transcript.trim();
    if (!spokenText) return;
    setBody((current) => `${current}${current && !/\s$/.test(current) ? " " : ""}${spokenText}`.slice(0, 3000));
  }, []);
  const voiceInput = useVoiceInput(appendVoiceText);

  function edit(note: CoachNote) {
    voiceInput.cancel();
    setEditing(note);
    setBody(note.body);
    setVisibleToParent(note.visible_to_parent);
    setErrorMessage("");
    setSuccessMessage("");
    setFormOpen(true);
  }

  function cancelEdit() {
    voiceInput.cancel();
    setEditing(null);
    setBody("");
    setVisibleToParent(true);
    setFormOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    const interimText = voiceInput.interimTranscript.trim();
    const noteBody = `${body}${interimText && body && !/\s$/.test(body) ? " " : ""}${interimText}`.trim();
    voiceInput.cancel();
    if (!noteBody) {
      setErrorMessage("Isi catatan sebelum menyimpan.");
      notifyActionFeedback({ kind: "error", message: "Isi catatan sebelum menyimpan." });
      return;
    }
    setIsSaving(true);
    try {
      const supabase = createClient();
      const result = editing
        ? await supabase.from("coach_notes").update({ body: noteBody, visible_to_parent: visibleToParent }).eq("community_id", communityId).eq("id", editing.id)
        : await supabase.from("coach_notes").insert({ community_id: communityId, student_id: studentId, body: noteBody, visible_to_parent: visibleToParent, author_id: userId });
      if (result.error) {
        setErrorMessage("Catatan belum berhasil disimpan. Periksa akses dan koneksi Supabase.");
        notifyActionFeedback({ kind: "error", message: "Catatan belum berhasil disimpan. Periksa akses dan koneksi Supabase." });
        return;
      }
      cancelEdit();
      const message = editing ? "Catatan diperbarui." : "Catatan tersimpan.";
      setSuccessMessage(message);
      notifyActionFeedback({ kind: "success", message });
      await onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  async function remove(note: CoachNote) {
    if (!window.confirm("Hapus catatan ini?")) return;
    setBusyId(note.id);
    setErrorMessage("");
    try {
      const { error } = await createClient().from("coach_notes").delete().eq("community_id", communityId).eq("id", note.id);
      if (error) {
        setErrorMessage("Catatan belum berhasil dihapus. Periksa akses, lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Catatan belum berhasil dihapus. Periksa akses, lalu coba lagi." });
        return;
      }
      if (editing?.id === note.id) cancelEdit();
      setSuccessMessage("Catatan dihapus.");
      notifyActionFeedback({ kind: "success", message: "Catatan dihapus." });
      await onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Catatan coach</h3>
        <p className="mt-1 text-sm text-muted-foreground">Pilih apakah catatan terlihat oleh orang tua.</p>
      </div>
      {canWrite && <button className={`${primaryButtonClassName} mt-4 pba-uiverse-btn`} onClick={() => setFormOpen(true)} type="button">Tambah catatan</button>}
      <FormModal open={formOpen} onClose={() => {
        if (voiceInput.isListening && !voiceInput.isStopping) voiceInput.stop();
        setFormOpen(false);
      }} title={editing ? "Ubah catatan coach" : "Tambah catatan coach"} description="Pilih apakah catatan dapat dilihat oleh orang tua.">
      {errorMessage && <p aria-live="assertive" className="mb-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="coach-note-body">Isi catatan</label>
          {voiceInput.isSupported && (
            <button
              aria-pressed={voiceInput.isListening}
              className={`${secondaryButtonClassName} ${voiceInput.isListening ? "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}`}
              disabled={!canWrite || isSaving || voiceInput.isStopping}
              onClick={voiceInput.isListening ? voiceInput.stop : voiceInput.start}
              type="button"
            >
              <Mic aria-hidden="true" className="mr-2" size={16} />
              {voiceInput.isStopping ? "Menghentikan..." : voiceInput.isListening ? "Merekam... Hentikan" : "Isi dengan suara"}
            </button>
          )}
          {voiceInput.error && <span aria-live="polite" className="block rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{voiceInput.error}</span>}
          <textarea
            className="min-h-28 w-full rounded-xl border border-input bg-background px-4 py-3 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            disabled={!canWrite || isSaving}
            id="coach-note-body"
            maxLength={3000}
            readOnly={voiceInput.isListening}
            required
            value={`${body}${voiceInput.interimTranscript && body && !/\s$/.test(body) ? " " : ""}${voiceInput.interimTranscript}`}
            onChange={(event) => setBody(event.target.value)}
          />
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input checked={visibleToParent} disabled={!canWrite || isSaving} onChange={(event) => setVisibleToParent(event.target.checked)} type="checkbox" />
          Terlihat oleh orang tua
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={primaryButtonClassName} disabled={!canWrite || isSaving} type="submit">{isSaving ? "Menyimpan…" : editing ? "Simpan perubahan" : "Tambah catatan"}</button>
          {editing && <button className={secondaryButtonClassName} disabled={isSaving} onClick={cancelEdit} type="button">Batal</button>}
        </div>
      </form>
      </FormModal>
      {errorMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      {successMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{successMessage}</p>}
      <div className="mt-5 space-y-3">
        {notes.length > 0 ? notes.map((note) => {
          const canEdit = canWrite && (isAdmin || note.author_id === userId);
          return (
            <article className="rounded-xl border border-border p-4" key={note.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap text-sm leading-6">{note.body}</p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <time dateTime={note.created_at}>{formatDate(note.created_at)}</time>
                    <span>{note.visible_to_parent ? "Terlihat oleh orang tua" : "Catatan internal"}</span>
                  </div>
                </div>
                {canEdit && <div className="flex gap-2">
                  <button className={secondaryButtonClassName} disabled={busyId === note.id} onClick={() => edit(note)} type="button">Ubah</button>
                  <button className={dangerButtonClassName} disabled={busyId === note.id} onClick={() => remove(note)} type="button">Hapus</button>
                </div>}
              </div>
            </article>
          );
        }) : <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Belum ada catatan.</p>}
      </div>
    </section>
  );
}

function RecommendationSection({ communityId, student, exercises, recommendations, canWrite, isAdmin, userId, onSaved }: {
  communityId: string;
  student: CoachingStudent;
  exercises: CoachingExercise[];
  recommendations: ExerciseRecommendation[];
  canWrite: boolean;
  isAdmin: boolean;
  userId: string;
  onSaved: () => Promise<void>;
}) {
  const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const [exerciseId, setExerciseId] = useState("");
  const [customText, setCustomText] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<ExerciseRecommendation | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const eligibleExercises = exercises.filter((exercise) => exercise.id === editing?.exercise_id || student.age === null
    || ((exercise.minAge === null || student.age >= exercise.minAge)
      && (exercise.maxAge === null || student.age <= exercise.maxAge)));

  function edit(recommendation: ExerciseRecommendation) {
    setEditing(recommendation);
    setExerciseId(recommendation.exercise_id ?? "");
    setCustomText(recommendation.custom_text ?? "");
    setNote(recommendation.note ?? "");
    setErrorMessage("");
    setSuccessMessage("");
    setFormOpen(true);
  }

  function cancelEdit() {
    setEditing(null);
    setExerciseId("");
    setCustomText("");
    setNote("");
    setFormOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    if (!exerciseId && !customText.trim()) {
      setErrorMessage("Pilih latihan dari pustaka atau isi instruksi latihan.");
      notifyActionFeedback({ kind: "error", message: "Pilih latihan dari pustaka atau isi instruksi latihan." });
      return;
    }
    setIsSaving(true);
    try {
      const supabase = createClient();
      const values = {
        exercise_id: exerciseId || null,
        custom_text: exerciseId ? null : customText.trim(),
        note: note.trim() || null,
      };
      const result = editing
        ? await supabase.from("exercise_recommendations").update(values).eq("community_id", communityId).eq("id", editing.id)
        : await supabase.from("exercise_recommendations").insert({
          ...values,
          community_id: communityId,
          student_id: student.id,
          recommended_by: userId,
        });
      if (result.error) {
        setErrorMessage("Rekomendasi belum berhasil disimpan. Periksa akses dan koneksi Supabase.");
        notifyActionFeedback({ kind: "error", message: "Rekomendasi belum berhasil disimpan. Periksa akses dan koneksi Supabase." });
        return;
      }
      cancelEdit();
      const message = editing ? "Rekomendasi diperbarui." : "Rekomendasi tersimpan.";
      setSuccessMessage(message);
      notifyActionFeedback({ kind: "success", message });
      await onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  async function remove(recommendation: ExerciseRecommendation) {
    if (!window.confirm("Hapus rekomendasi latihan ini?")) return;
    setBusyId(recommendation.id);
    setErrorMessage("");
    try {
      const { error } = await createClient()
        .from("exercise_recommendations")
        .delete()
        .eq("community_id", communityId)
        .eq("id", recommendation.id);
      if (error) {
        setErrorMessage("Rekomendasi belum berhasil dihapus. Periksa akses, lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Rekomendasi belum berhasil dihapus. Periksa akses, lalu coba lagi." });
        return;
      }
      if (editing?.id === recommendation.id) cancelEdit();
      setSuccessMessage("Rekomendasi dihapus.");
      notifyActionFeedback({ kind: "success", message: "Rekomendasi dihapus." });
      await onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Rekomendasi latihan di rumah</h3>
        <p className="mt-1 text-sm text-muted-foreground">Pilih latihan yang sesuai usia Rider atau tulis instruksi sendiri.</p>
      </div>
      {canWrite && <button className={`${primaryButtonClassName} mt-4 pba-uiverse-btn`} onClick={() => setFormOpen(true)} type="button">Kirim rekomendasi</button>}
      <FormModal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Ubah rekomendasi latihan" : "Rekomendasi latihan di rumah"} description="Pilih latihan dari pustaka atau tulis instruksi untuk wali.">
      {errorMessage && <p aria-live="assertive" className="mb-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      <form className="space-y-4" onSubmit={submit}>
        <label className={labelClassName}>
          Latihan dari pustaka <span className="font-normal text-muted-foreground">(opsional)</span>
          <select className={inputClassName} disabled={!canWrite || isSaving} onChange={(event) => {
            setExerciseId(event.target.value);
            if (event.target.value) setCustomText("");
          }} value={exerciseId}>
            <option value="">Tulis instruksi bebas</option>
            {eligibleExercises.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
          </select>
          {student.age !== null && <span className="block text-xs font-normal text-muted-foreground">Daftar mengikuti usia Rider: {student.age} tahun.</span>}
        </label>
        {!exerciseId && <label className={labelClassName}>
          Instruksi latihan
          <textarea className="min-h-24 w-full rounded-xl border border-input bg-background px-4 py-3 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" disabled={!canWrite || isSaving} maxLength={2000} onChange={(event) => setCustomText(event.target.value)} placeholder="Contoh: Latih keseimbangan dengan lintasan pendek." required value={customText} />
        </label>}
        {exerciseId && exerciseById.get(exerciseId)?.dosage && <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Dosis: {exerciseById.get(exerciseId)?.dosage}</p>}
        <label className={labelClassName}>
          Catatan untuk orang tua <span className="font-normal text-muted-foreground">(opsional)</span>
          <textarea className="min-h-20 w-full rounded-xl border border-input bg-background px-4 py-3 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" disabled={!canWrite || isSaving} maxLength={1000} onChange={(event) => setNote(event.target.value)} value={note} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={primaryButtonClassName} disabled={!canWrite || isSaving} type="submit">{isSaving ? "Menyimpan…" : editing ? "Simpan perubahan" : "Kirim rekomendasi"}</button>
          {editing && <button className={secondaryButtonClassName} disabled={isSaving} onClick={cancelEdit} type="button">Batal</button>}
        </div>
      </form>
      </FormModal>
      {errorMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      {successMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{successMessage}</p>}
      <div className="mt-5 space-y-3">
        {recommendations.length > 0 ? recommendations.map((recommendation) => {
          const exercise = recommendation.exercise_id ? exerciseById.get(recommendation.exercise_id) : null;
          const canEdit = canWrite && (isAdmin || recommendation.recommended_by === userId);
          return (
            <article className="rounded-xl border border-border p-4" key={recommendation.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{exercise?.name ?? recommendation.custom_text ?? "Latihan"}</p>
                  {exercise?.description && <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{exercise.description}</p>}
                  {(exercise?.dosage || recommendation.note) && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{[exercise?.dosage, recommendation.note].filter(Boolean).join(" · ")}</p>}
                  <time className="mt-2 block text-xs text-muted-foreground" dateTime={recommendation.created_at}>{formatDate(recommendation.created_at)}</time>
                </div>
                {canEdit && <div className="flex gap-2">
                  <button className={secondaryButtonClassName} disabled={busyId === recommendation.id} onClick={() => edit(recommendation)} type="button">Ubah</button>
                  <button className={dangerButtonClassName} disabled={busyId === recommendation.id} onClick={() => remove(recommendation)} type="button">Hapus</button>
                </div>}
              </div>
            </article>
          );
        }) : <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Belum ada rekomendasi.</p>}
      </div>
    </section>
  );
}

function ExerciseLibraryEditor({ communityId, exercises, indicators, canWrite }: {
  communityId: string;
  exercises: CoachingExercise[];
  indicators: CoachingIndicator[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<CoachingExercise | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Pustaka latihan komunitas</h2>
      <p className="mt-1 text-sm text-muted-foreground">Latihan yang ditambahkan di sini bisa dipilih saat mengirim rekomendasi.</p>
      {canWrite && <>
        <button className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => { setEditing(null); setFormOpen(true); }} type="button">Tambah latihan</button>
        <FormModal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title={editing ? "Ubah latihan" : "Tambah latihan"}>
          <ExerciseForm canWrite={canWrite} communityId={communityId} exercise={editing ?? undefined} indicators={indicators} onCancel={editing ? () => { setEditing(null); setFormOpen(false); } : undefined} onSaved={() => {
            setEditing(null);
            setFormOpen(false);
            router.refresh();
          }} />
        </FormModal>
      </>}
      <div className="mt-4 space-y-2">
        {exercises.length > 0 ? exercises.map((exercise) => (
          <article className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-4" key={exercise.id}>
            <div>
              <p className="font-medium">{exercise.name}{exercise.communityId === null && <span className="ml-2 text-xs font-normal text-muted-foreground">Template platform</span>}</p>
              {exercise.description && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{exercise.description}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {exercise.dosage ?? "Dosis belum diatur"}{exercise.minAge !== null || exercise.maxAge !== null ? ` · Usia ${exercise.minAge ?? "—"}–${exercise.maxAge ?? "—"} tahun` : ""}
              </p>
            </div>
            {exercise.communityId === communityId && canWrite && <button className={secondaryButtonClassName} onClick={() => { setEditing(exercise); setFormOpen(true); }} type="button">Ubah</button>}
          </article>
        )) : <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Belum ada latihan di pustaka. Tambahkan latihan komunitas atau tunggu template platform.</p>}
      </div>
    </section>
  );
}

function ExerciseForm({ communityId, indicators, exercise, canWrite, onCancel, onSaved }: {
  communityId: string;
  indicators: CoachingIndicator[];
  exercise?: CoachingExercise;
  canWrite: boolean;
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(exercise?.name ?? "");
  const [description, setDescription] = useState(exercise?.description ?? "");
  const [dosage, setDosage] = useState(exercise?.dosage ?? "");
  const [minAge, setMinAge] = useState(exercise?.minAge === null || exercise?.minAge === undefined ? "" : String(exercise.minAge));
  const [maxAge, setMaxAge] = useState(exercise?.maxAge === null || exercise?.maxAge === undefined ? "" : String(exercise.maxAge));
  const [indicatorId, setIndicatorId] = useState(exercise?.indicatorId ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const min = minAge ? Number(minAge) : null;
    const max = maxAge ? Number(maxAge) : null;
    if (!name.trim() || (min !== null && (!Number.isInteger(min) || min < 0)) || (max !== null && (!Number.isInteger(max) || max < 0)) || (min !== null && max !== null && max < min)) {
      setErrorMessage("Periksa nama dan rentang usia latihan.");
      notifyActionFeedback({ kind: "error", message: "Periksa nama dan rentang usia latihan." });
      return;
    }
    setIsSaving(true);
    try {
      const supabase = createClient();
      const values = {
        name: name.trim(),
        description: description.trim() || null,
        dosage: dosage.trim() || null,
        min_age: min,
        max_age: max,
        indicator_id: indicatorId || null,
      };
      const result = exercise
        ? await supabase.from("exercises").update(values).eq("community_id", communityId).eq("id", exercise.id)
        : await supabase.from("exercises").insert({ ...values, community_id: communityId });
      if (result.error) {
        setErrorMessage("Latihan belum berhasil disimpan. Periksa data dan akses komunitas.");
        notifyActionFeedback({ kind: "error", message: "Latihan belum berhasil disimpan. Periksa data dan akses komunitas." });
        return;
      }
      notifyActionFeedback({ kind: "success", message: exercise ? "Latihan berhasil diperbarui." : "Latihan baru berhasil dibuat." });
      onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="rounded-xl border border-border bg-background p-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${labelClassName} sm:col-span-2`}>
          Nama latihan
          <input className={inputClassName} disabled={!canWrite || isSaving} maxLength={160} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className={labelClassName}>
          Deskripsi <span className="font-normal text-muted-foreground">(opsional)</span>
          <textarea className="min-h-24 w-full rounded-xl border border-input bg-background px-4 py-3 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" disabled={!canWrite || isSaving} maxLength={2000} onChange={(event) => setDescription(event.target.value)} value={description} />
        </label>
        <label className={labelClassName}>
          Dosis <span className="font-normal text-muted-foreground">(opsional)</span>
          <textarea className="min-h-24 w-full rounded-xl border border-input bg-background px-4 py-3 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" disabled={!canWrite || isSaving} maxLength={500} onChange={(event) => setDosage(event.target.value)} placeholder="Contoh: 3 putaran, 2 kali seminggu" value={dosage} />
        </label>
        <label className={labelClassName}>
          Indikator terkait <span className="font-normal text-muted-foreground">(opsional)</span>
          <select className={inputClassName} disabled={!canWrite || isSaving} onChange={(event) => setIndicatorId(event.target.value)} value={indicatorId}>
            <option value="">Tidak ditautkan</option>
            {indicators.map((indicator) => <option key={indicator.id} value={indicator.id}>{indicator.levelName} · {indicator.skillName} · {indicator.name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClassName}>
            Usia minimum
            <input className={inputClassName} disabled={!canWrite || isSaving} max={18} min={0} onChange={(event) => setMinAge(event.target.value)} type="number" value={minAge} />
          </label>
          <label className={labelClassName}>
            Usia maksimum
            <input className={inputClassName} disabled={!canWrite || isSaving} max={18} min={0} onChange={(event) => setMaxAge(event.target.value)} type="number" value={maxAge} />
          </label>
        </div>
      </div>
      {errorMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={primaryButtonClassName} disabled={!canWrite || isSaving} type="submit">{isSaving ? "Menyimpan…" : exercise ? "Simpan latihan" : "Tambah ke pustaka"}</button>
        {onCancel && <button className={secondaryButtonClassName} disabled={isSaving} onClick={onCancel} type="button">Batal</button>}
      </div>
    </form>
  );
}
