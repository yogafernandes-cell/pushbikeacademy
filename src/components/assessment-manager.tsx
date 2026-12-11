"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { InlineLoader } from "@/components/page-loader";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type AssessmentIndicatorType = "score" | "checklist" | "rubric" | "measured";
export type AssessmentDirection = "higher_better" | "lower_better";

export type AssessmentStudent = {
  id: string;
  name: string;
  currentLevelId?: string | null;
};

export type AssessmentLevelOption = {
  id: string;
  name: string;
};

export type AssessmentClass = {
  id: string;
  name: string;
  students: AssessmentStudent[];
};

export type AssessmentIndicator = {
  id: string;
  skillId?: string;
  name: string;
  type: AssessmentIndicatorType;
  unit: string | null;
  direction: AssessmentDirection;
  target: number | null;
  config: unknown;
  skillName: string;
  levelName: string;
};

type AssessmentManagerProps = {
  communityId: string;
  classes: AssessmentClass[];
  indicators: AssessmentIndicator[];
  levels?: AssessmentLevelOption[];
  userId: string;
  isAdmin: boolean;
  canWrite: boolean;
};

type AssessmentResult = {
  id: string;
  value_num: number | null;
  value_text: string | null;
  condition_note: string | null;
  recorded_by: string | null;
  assessed_at: string;
};

type AssessmentEntryProps = {
  communityId: string;
  student: AssessmentStudent;
  indicator: AssessmentIndicator;
  userId: string;
  isAdmin: boolean;
  canWrite: boolean;
};

const inputClassName = "h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const labelClassName = "block space-y-2 text-sm font-medium";
const buttonClassName = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60";
const dangerButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl px-3 py-2 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60";

function readConfig(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function configNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function rubricLabels(indicator: AssessmentIndicator): string[] {
  const labels = readConfig(indicator.config).levels;
  return Array.isArray(labels)
    ? labels.filter((label): label is string => typeof label === "string" && Boolean(label.trim())).map((label) => label.trim())
    : [];
}

function formatAssessedAt(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function displayResult(result: AssessmentResult, indicator: AssessmentIndicator) {
  if (indicator.type === "checklist") return result.value_num === 1 ? "Bisa" : "Belum bisa";
  if (indicator.type === "rubric" && result.value_text) return result.value_text;
  if (result.value_num === null) return result.value_text ?? "—";
  return indicator.unit ? `${result.value_num} ${indicator.unit}` : String(result.value_num);
}

export function AssessmentManager({
  communityId,
  classes,
  indicators,
  levels = [],
  userId,
  isAdmin,
  canWrite,
}: AssessmentManagerProps) {
  const [mode, setMode] = useState<"individual" | "bulk">("individual");
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [indicatorId, setIndicatorId] = useState("");
  const selectedClass = classes.find((classRecord) => classRecord.id === classId);
  const selectedStudent = selectedClass?.students.find((student) => student.id === studentId);
  const selectedIndicator = indicators.find((indicator) => indicator.id === indicatorId);
  const orderedIndicators = useMemo(
    () => [...indicators].sort((left, right) => left.levelName.localeCompare(right.levelName, "id")
      || left.skillName.localeCompare(right.skillName, "id")
      || left.name.localeCompare(right.name, "id")),
    [indicators],
  );

  return (
    <div className="space-y-6">
      {/* Tab switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          aria-pressed={mode === "individual"}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${mode === "individual" ? "bg-primary text-primary-foreground" : "hover:bg-muted"} pba-uiverse-btn pba-uiverse-btn-sm`}
          onClick={() => setMode("individual")}
          type="button"
        >
          Per Rider
        </button>
        <button
          aria-pressed={mode === "bulk"}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${mode === "bulk" ? "bg-primary text-primary-foreground" : "hover:bg-muted"} pba-uiverse-btn pba-uiverse-btn-sm`}
          onClick={() => setMode("bulk")}
          type="button"
        >
          Penilaian massal
        </button>
      </div>

      {mode === "individual" ? (
        <>
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className={labelClassName}>
                Kelas
                <select className={inputClassName} onChange={(event) => {
                  setClassId(event.target.value);
                  setStudentId("");
                }} value={classId}>
                  <option value="">Pilih kelas</option>
                  {classes.map((classRecord) => (
                    <option key={classRecord.id} value={classRecord.id}>{classRecord.name}</option>
                  ))}
                </select>
              </label>
              <label className={labelClassName}>
                Rider
                <select className={inputClassName} disabled={!selectedClass} onChange={(event) => setStudentId(event.target.value)} value={studentId}>
                  <option value="">Pilih Rider</option>
                  {selectedClass?.students.map((student) => (
                    <option key={student.id} value={student.id}>{student.name}</option>
                  ))}
                </select>
              </label>
              <label className={labelClassName}>
                Indikator
                <select className={inputClassName} disabled={!selectedStudent} onChange={(event) => setIndicatorId(event.target.value)} value={indicatorId}>
                  <option value="">Pilih indikator</option>
                  {orderedIndicators.map((indicator) => (
                    <option key={indicator.id} value={indicator.id}>
                      {indicator.levelName} · {indicator.skillName} · {indicator.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {classes.length === 0 && <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Belum ada kelas aktif yang bisa dinilai.</p>}
            {selectedClass && selectedClass.students.length === 0 && <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Belum ada Rider aktif yang terdaftar di kelas ini.</p>}
            {indicators.length === 0 && <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Belum ada indikator kurikulum. Admin perlu menambahkannya di halaman Kurikulum.</p>}
          </section>

          {selectedStudent && levels.length > 0 && (
            <StudentLevelUpdater
              canWrite={canWrite}
              communityId={communityId}
              key={selectedStudent.id}
              levels={levels}
              student={selectedStudent}
            />
          )}

          {selectedStudent && selectedIndicator && (
            <AssessmentEntry
              canWrite={canWrite}
              communityId={communityId}
              indicator={selectedIndicator}
              isAdmin={isAdmin}
              key={`${selectedStudent.id}:${selectedIndicator.id}`}
              student={selectedStudent}
              userId={userId}
            />
          )}
        </>
      ) : (
        <BulkAssessmentForm
          canWrite={canWrite}
          classes={classes}
          communityId={communityId}
          indicators={orderedIndicators}
          isAdmin={isAdmin}
          userId={userId}
        />
      )}
    </div>
  );
}

function AssessmentEntry({ communityId, student, indicator, userId, isAdmin, canWrite }: AssessmentEntryProps) {
  const config = readConfig(indicator.config);
  const minValue = configNumber(config.min);
  const maxValue = configNumber(config.max);
  const rubrics = rubricLabels(indicator);
  const configReady = indicator.type === "score"
    ? minValue !== null && maxValue !== null && maxValue > minValue
    : indicator.type === "rubric"
      ? rubrics.length >= 2
      : indicator.type === "measured"
        ? Boolean(indicator.unit?.trim())
        : true;

  const [value, setValue] = useState("");
  const [conditionNote, setConditionNote] = useState("");
  const [editingResult, setEditingResult] = useState<AssessmentResult | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [history, setHistory] = useState<AssessmentResult[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyResultId, setBusyResultId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const refreshHistory = useCallback(async () => {
    const { data, error } = await createClient()
      .from("assessment_results")
      .select("id, value_num, value_text, condition_note, recorded_by, assessed_at")
      .eq("community_id", communityId)
      .eq("student_id", student.id)
      .eq("indicator_id", indicator.id)
      .order("assessed_at", { ascending: false })
      .limit(10);

    if (error) {
      setErrorMessage("Riwayat penilaian belum dapat dimuat. Coba muat ulang halaman.");
      setHistory([]);
    } else {
      setHistory((data ?? []) as AssessmentResult[]);
    }
    setIsLoadingHistory(false);
  }, [communityId, indicator.id, student.id]);

  useEffect(() => {
    let isCurrent = true;
    async function loadHistory() {
      const { data, error } = await createClient()
        .from("assessment_results")
        .select("id, value_num, value_text, condition_note, recorded_by, assessed_at")
        .eq("community_id", communityId)
        .eq("student_id", student.id)
        .eq("indicator_id", indicator.id)
        .order("assessed_at", { ascending: false })
        .limit(10);
      if (!isCurrent) return;
      if (error) {
        setErrorMessage("Riwayat penilaian belum dapat dimuat. Coba muat ulang halaman.");
        setHistory([]);
      } else {
        setHistory((data ?? []) as AssessmentResult[]);
      }
      setIsLoadingHistory(false);
    }
    void loadHistory();
    return () => {
      isCurrent = false;
    };
  }, [communityId, indicator.id, student.id]);

  function makeValues() {
    if (indicator.type === "checklist") {
      if (value !== "0" && value !== "1") return { error: "Pilih apakah Rider sudah bisa melakukan skill ini." };
      return { values: { value_num: Number(value), value_text: null, condition_note: null } };
    }

    if (!value.trim() || !Number.isFinite(Number(value))) {
      return { error: "Isi nilai penilaian dengan angka yang valid." };
    }
    const numericValue = Number(value);

    if (indicator.type === "score" && (minValue === null || maxValue === null || numericValue < minValue || numericValue > maxValue)) {
      return { error: `Nilai harus berada di antara ${minValue ?? "batas minimum"} dan ${maxValue ?? "batas maksimum"}.` };
    }
    if (indicator.type === "rubric" && (!Number.isInteger(numericValue) || numericValue < 1 || numericValue > rubrics.length)) {
      return { error: "Pilih tahap rubrik yang tersedia." };
    }
    if (indicator.type === "measured" && !indicator.unit?.trim()) {
      return { error: "Satuan indikator belum diatur. Perbaiki indikator di halaman Kurikulum." };
    }

    return {
      values: {
        value_num: numericValue,
        value_text: indicator.type === "rubric" ? rubrics[numericValue - 1] : null,
        condition_note: indicator.type === "measured" ? conditionNote.trim() || null : null,
      },
    };
  }

  function beginCorrection(result: AssessmentResult) {
    setEditingResult(result);
    setValue(result.value_num === null ? "" : String(result.value_num));
    setConditionNote(result.condition_note ?? "");
    setErrorMessage("");
    setSuccessMessage("");
    setFormOpen(true);
  }

  function cancelCorrection() {
    setEditingResult(null);
    setValue("");
    setConditionNote("");
    setErrorMessage("");
    setFormOpen(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    if (!configReady) {
      const message = "Pengaturan indikator belum lengkap. Perbaiki indikator di halaman Kurikulum.";
      setErrorMessage(message);
      notifyActionFeedback({ kind: "error", message });
      return;
    }

    const parsed = makeValues();
    if (!parsed.values) {
      const message = parsed.error ?? "Nilai belum valid.";
      setErrorMessage(message);
      notifyActionFeedback({ kind: "error", message });
      return;
    }

    setIsSaving(true);
    try {
      const supabase = createClient();
      const result = editingResult
        ? await supabase
          .from("assessment_results")
          .update(parsed.values)
          .eq("community_id", communityId)
          .eq("id", editingResult.id)
        : await supabase.from("assessment_results").insert({
          ...parsed.values,
          community_id: communityId,
          student_id: student.id,
          indicator_id: indicator.id,
          recorded_by: userId,
        });

      if (result.error) {
        const message = "Penilaian belum berhasil disimpan. Periksa akses dan koneksi Supabase.";
        setErrorMessage(message);
        notifyActionFeedback({ kind: "error", message });
        return;
      }

      const message = editingResult ? "Koreksi penilaian tersimpan." : "Penilaian tersimpan.";
      setSuccessMessage(message);
      notifyActionFeedback({ kind: "success", message });
      setEditingResult(null);
      setValue("");
      setConditionNote("");
      setFormOpen(false);
      await refreshHistory();
    } catch {
      const message = "Koneksi belum siap. Periksa jaringan, lalu coba lagi.";
      setErrorMessage(message);
      notifyActionFeedback({ kind: "error", message });
    } finally {
      setIsSaving(false);
    }
  }

  async function removeResult(result: AssessmentResult) {
    if (!window.confirm("Hapus hasil penilaian ini? Riwayat ini tidak dapat dipulihkan.")) return;
    setErrorMessage("");
    setSuccessMessage("");
    setBusyResultId(result.id);
    try {
      const { error } = await createClient()
        .from("assessment_results")
        .delete()
        .eq("community_id", communityId)
        .eq("id", result.id);
      if (error) {
        const message = "Hasil penilaian belum berhasil dihapus. Periksa akses, lalu coba lagi.";
        setErrorMessage(message);
        notifyActionFeedback({ kind: "error", message });
        return;
      }
      if (editingResult?.id === result.id) cancelCorrection();
      setSuccessMessage("Hasil penilaian dihapus.");
      notifyActionFeedback({ kind: "success", message: "Hasil penilaian dihapus." });
      await refreshHistory();
    } catch {
      const message = "Koneksi belum siap. Periksa jaringan, lalu coba lagi.";
      setErrorMessage(message);
      notifyActionFeedback({ kind: "error", message });
    } finally {
      setBusyResultId(null);
    }
  }

  const targetLabel = indicator.target === null
    ? null
    : indicator.type === "rubric" && Number.isInteger(indicator.target)
      ? `Tahap target: ${rubrics[indicator.target - 1] ?? indicator.target}`
      : `Target: ${indicator.target}${indicator.unit ? ` ${indicator.unit}` : ""}`;

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <p className="text-sm font-semibold text-primary">{indicator.levelName} · {indicator.skillName}</p>
        <h2 className="mt-1 text-xl font-semibold">{indicator.name}</h2>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{indicatorTypeLabel(indicator.type)}</span>
          {indicator.unit && <span>Satuan: {indicator.unit}</span>}
          {indicator.type !== "checklist" && <span>Arah: {indicator.direction === "higher_better" ? "makin besar" : "makin kecil"} lebih baik</span>}
          {targetLabel && <span>{targetLabel}</span>}
        </div>
        {indicator.type === "measured" && typeof config.condition === "string" && config.condition && (
          <p className="mt-3 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Kondisi tes: {config.condition}</p>
        )}
      </div>

      {canWrite && <button className={`${buttonClassName} mt-5 pba-uiverse-btn`} onClick={() => setFormOpen(true)} type="button">Tambah penilaian</button>}
      {successMessage && <p aria-live="polite" className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{successMessage}</p>}
      <FormModal open={formOpen} onClose={() => setFormOpen(false)} title={editingResult ? "Koreksi penilaian" : "Tambah penilaian"} description={`${student.name} · ${indicator.name}`}>
      <form className="p-1" onSubmit={handleSubmit}>
        <h3 className="font-semibold">{editingResult ? "Koreksi penilaian" : "Tambah penilaian"}</h3>
        {editingResult && <p className="mt-1 text-sm text-muted-foreground">Waktu asli penilaian tetap dipakai saat koreksi.</p>}

        {indicator.type === "score" && (
          <label className={`${labelClassName} mt-4 max-w-md`}>
            Nilai {minValue !== null && maxValue !== null ? `(rentang ${minValue}–${maxValue})` : ""}
            <input className={inputClassName} disabled={!canWrite || !configReady || isSaving} max={maxValue ?? undefined} min={minValue ?? undefined} onChange={(event) => setValue(event.target.value)} required step="any" type="number" value={value} />
          </label>
        )}

        {indicator.type === "checklist" && (
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Apakah Rider sudah bisa?</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[{ value: "1", label: "Bisa" }, { value: "0", label: "Belum bisa" }].map((option) => (
                <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm transition hover:bg-muted ${value === option.value ? "border-primary bg-primary/5" : ""}`} key={option.value}>
                  <input checked={value === option.value} disabled={!canWrite || isSaving} name="checklist-value" onChange={(event) => setValue(event.target.value)} type="radio" value={option.value} />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {indicator.type === "rubric" && (
          <label className={`${labelClassName} mt-4 max-w-xl`}>
            Tahap kemampuan
            <select className={inputClassName} disabled={!canWrite || !configReady || isSaving} onChange={(event) => setValue(event.target.value)} required value={value}>
              <option value="">Pilih tahap</option>
              {rubrics.map((label, index) => <option key={`${index}:${label}`} value={index + 1}>{index + 1}. {label}</option>)}
            </select>
          </label>
        )}

        {indicator.type === "measured" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={labelClassName}>
              Nilai ({indicator.unit})
              <input className={inputClassName} disabled={!canWrite || !configReady || isSaving} onChange={(event) => setValue(event.target.value)} required step="any" type="number" value={value} />
            </label>
            <label className={labelClassName}>
              Kondisi tes <span className="font-normal text-muted-foreground">(opsional)</span>
              <input className={inputClassName} disabled={!canWrite || isSaving} maxLength={200} onChange={(event) => setConditionNote(event.target.value)} placeholder={typeof config.condition === "string" ? config.condition : ""} value={conditionNote} />
            </label>
          </div>
        )}

        {!configReady && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Pengaturan indikator belum lengkap. Admin perlu memperbaikinya di halaman Kurikulum.</p>}
        {canWrite && <p className="mt-4 text-xs text-muted-foreground">Waktu penilaian dicatat otomatis saat disimpan.</p>}
        {!canWrite && <p className="mt-4 text-sm text-muted-foreground">Komunitas dalam mode baca saja. Penilaian baru tidak dapat disimpan.</p>}

        {errorMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
        {successMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{successMessage}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button className={buttonClassName} disabled={!canWrite || !configReady || isSaving} type="submit">{isSaving ? "Menyimpan…" : editingResult ? "Simpan koreksi" : "Simpan penilaian"}</button>
          {editingResult && <button className={secondaryButtonClassName} disabled={isSaving} onClick={cancelCorrection} type="button">Batal koreksi</button>}
        </div>
      </form>
      </FormModal>

      <section aria-labelledby="assessment-history-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-semibold" id="assessment-history-heading">Riwayat penilaian</h3>
            <p className="mt-1 text-sm text-muted-foreground">10 hasil terbaru untuk Rider dan indikator ini.</p>
          </div>
          <span className="text-sm text-muted-foreground">{history.length} hasil</span>
        </div>

        {isLoadingHistory ? (
          <InlineLoader label="Memuat riwayat…" />
        ) : history.length > 0 ? (
          <div className="mt-4 space-y-3">
            {history.map((result) => {
              const canCorrect = canWrite && (isAdmin || result.recorded_by === userId);
              return (
                <article className="rounded-xl border border-border p-4" key={result.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{displayResult(result, indicator)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{formatAssessedAt(result.assessed_at)}</p>
                      {result.condition_note && <p className="mt-2 text-sm text-muted-foreground">Kondisi: {result.condition_note}</p>}
                    </div>
                    {canCorrect && <div className="flex flex-wrap gap-2">
                      <button className={secondaryButtonClassName} disabled={isSaving || busyResultId === result.id} onClick={() => beginCorrection(result)} type="button">Koreksi</button>
                      <button className={dangerButtonClassName} disabled={isSaving || busyResultId === result.id} onClick={() => removeResult(result)} type="button">Hapus</button>
                    </div>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Belum ada hasil penilaian untuk pilihan ini.</p>
        )}
      </section>
    </section>
  );
}

function indicatorTypeLabel(type: AssessmentIndicatorType) {
  switch (type) {
    case "score": return "Skor angka";
    case "checklist": return "Ceklis";
    case "rubric": return "Rubrik bertahap";
    case "measured": return "Angka terukur";
  }
}

function StudentLevelUpdater({
  communityId,
  student,
  levels,
  canWrite,
}: {
  communityId: string;
  student: AssessmentStudent;
  levels: AssessmentLevelOption[];
  canWrite: boolean;
}) {
  const [levelId, setLevelId] = useState(student.currentLevelId ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function saveLevel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setIsSaving(true);
    try {
      const { error: updateError } = await createClient()
        .from("students")
        .update({ current_level_id: levelId || null })
        .eq("community_id", communityId)
        .eq("id", student.id);

      if (updateError) {
        const errorMessage = "Level Rider belum berhasil diperbarui.";
        setError(errorMessage);
        notifyActionFeedback({ kind: "error", message: errorMessage });
        return;
      }
      setMessage("Level Rider berhasil diperbarui.");
      notifyActionFeedback({ kind: "success", message: "Level Rider berhasil diperbarui." });
    } catch {
      const errorMessage = "Koneksi belum siap. Periksa jaringan, lalu coba lagi.";
      setError(errorMessage);
      notifyActionFeedback({ kind: "error", message: errorMessage });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="rounded-2xl border border-border bg-card p-4 sm:p-5" onSubmit={saveLevel}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="grid flex-1 gap-1.5 text-sm font-medium">
          <span>Level Rider: {student.name}</span>
          <select
            className={inputClassName}
            disabled={!canWrite || isSaving}
            onChange={(e) => setLevelId(e.target.value)}
            value={levelId}
          >
            <option value="">Belum ditentukan</option>
            {levels.map((level) => (
              <option key={level.id} value={level.id}>{level.name}</option>
            ))}
          </select>
        </label>
        {canWrite && (
          <button className={`${buttonClassName} w-full sm:w-auto pba-uiverse-btn`} disabled={isSaving} type="submit">
            {isSaving ? "Menyimpan…" : "Simpan level"}
          </button>
        )}
      </div>
      {error && <p aria-live="polite" className="mt-3 rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
      {message && <p aria-live="polite" className="mt-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{message}</p>}
    </form>
  );
}

type BulkAssessmentFormProps = {
  communityId: string;
  classes: AssessmentClass[];
  indicators: AssessmentIndicator[];
  userId: string;
  isAdmin: boolean;
  canWrite: boolean;
};

type BulkValueMap = Record<string, string>; // studentId -> value string

function BulkAssessmentForm({ communityId, classes, indicators, userId, canWrite }: BulkAssessmentFormProps) {
  const [bulkClassId, setBulkClassId] = useState("");
  const [bulkIndicatorId, setBulkIndicatorId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [values, setValues] = useState<BulkValueMap>({});
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const selectedClass = classes.find((c) => c.id === bulkClassId);
  const selectedIndicator = indicators.find((i) => i.id === bulkIndicatorId);

  const config = selectedIndicator ? readConfig(selectedIndicator.config) : {};
  const minValue = configNumber(config.min);
  const maxValue = configNumber(config.max);
  const rubrics = selectedIndicator ? rubricLabels(selectedIndicator) : [];
  const configReady = !selectedIndicator ? false
    : selectedIndicator.type === "score"
      ? minValue !== null && maxValue !== null && maxValue > minValue
      : selectedIndicator.type === "rubric"
        ? rubrics.length >= 2
        : selectedIndicator.type === "measured"
          ? Boolean(selectedIndicator.unit?.trim())
          : true;

  function resetForm() {
    setBulkClassId("");
    setBulkIndicatorId("");
    setValues({});
    setErrorMessage("");
    setSuccessMessage("");
  }

  function setStudentValue(studentId: string, value: string) {
    setValues((prev) => ({ ...prev, [studentId]: value }));
  }

  async function handleBulkSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedClass || !selectedIndicator) return;
    setErrorMessage("");
    setSuccessMessage("");

    // Collect only filled entries
    const entries: { studentId: string; value: string }[] = [];
    for (const student of selectedClass.students) {
      const val = values[student.id]?.trim() ?? "";
      if (val === "") continue;
      entries.push({ studentId: student.id, value: val });
    }

    if (entries.length === 0) {
      setErrorMessage("Isi minimal satu nilai sebelum menyimpan.");
      notifyActionFeedback({ kind: "error", message: "Isi minimal satu nilai sebelum menyimpan." });
      return;
    }

    // Validate each entry
    const rows: {
      community_id: string;
      student_id: string;
      indicator_id: string;
      recorded_by: string;
      value_num: number | null;
      value_text: string | null;
      condition_note: null;
    }[] = [];

    for (const { studentId, value } of entries) {
      if (selectedIndicator.type === "checklist") {
        if (value !== "0" && value !== "1") {
          setErrorMessage("Pilih Bisa atau Belum bisa untuk semua Rider yang diisi.");
          notifyActionFeedback({ kind: "error", message: "Pilih Bisa atau Belum bisa untuk semua Rider yang diisi." });
          return;
        }
        rows.push({ community_id: communityId, student_id: studentId, indicator_id: bulkIndicatorId, recorded_by: userId, value_num: Number(value), value_text: null, condition_note: null });
      } else if (!Number.isFinite(Number(value))) {
        setErrorMessage("Semua nilai harus berupa angka yang valid.");
        notifyActionFeedback({ kind: "error", message: "Semua nilai harus berupa angka yang valid." });
        return;
      } else {
        const num = Number(value);
        if (selectedIndicator.type === "score" && (minValue !== null && maxValue !== null) && (num < minValue || num > maxValue)) {
          setErrorMessage(`Nilai harus di antara ${minValue} dan ${maxValue}.`);
          notifyActionFeedback({ kind: "error", message: `Nilai harus di antara ${minValue} dan ${maxValue}.` });
          return;
        }
        if (selectedIndicator.type === "rubric" && (!Number.isInteger(num) || num < 1 || num > rubrics.length)) {
          setErrorMessage("Pilih tahap rubrik yang tersedia.");
          notifyActionFeedback({ kind: "error", message: "Pilih tahap rubrik yang tersedia." });
          return;
        }
        rows.push({
          community_id: communityId,
          student_id: studentId,
          indicator_id: bulkIndicatorId,
          recorded_by: userId,
          value_num: num,
          value_text: selectedIndicator.type === "rubric" ? rubrics[num - 1] : null,
          condition_note: null,
        });
      }
    }

    setIsSaving(true);
    try {
      const { error } = await createClient().from("assessment_results").insert(rows);
      if (error) {
        setErrorMessage("Penilaian massal belum berhasil disimpan. Periksa koneksi, lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Penilaian massal belum berhasil disimpan. Periksa koneksi, lalu coba lagi." });
        return;
      }
      setSuccessMessage(`${rows.length} penilaian berhasil disimpan.`);
      notifyActionFeedback({ kind: "success", message: `${rows.length} penilaian berhasil disimpan.` });
      setValues({});
      setFormOpen(false);
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="font-semibold">Penilaian massal</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Pilih satu kelas dan satu indikator, lalu isi nilai untuk semua Rider sekaligus.
      </p>

      {!canWrite && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          Komunitas dalam mode baca saja. Penilaian baru tidak dapat disimpan.
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className={labelClassName}>
          Kelas
          <select
            className={inputClassName}
            disabled={isSaving}
            onChange={(event) => {
              setBulkClassId(event.target.value);
              setValues({});
              setErrorMessage("");
              setSuccessMessage("");
            }}
            value={bulkClassId}
          >
            <option value="">Pilih kelas</option>
            {classes.filter((c) => c.id !== "all").map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>

        <label className={labelClassName}>
          Indikator
          <select
            className={inputClassName}
            disabled={isSaving || !bulkClassId}
            onChange={(event) => {
              setBulkIndicatorId(event.target.value);
              setValues({});
              setErrorMessage("");
              setSuccessMessage("");
            }}
            value={bulkIndicatorId}
          >
            <option value="">Pilih indikator</option>
            {indicators.map((indicator) => (
              <option key={indicator.id} value={indicator.id}>
                {indicator.levelName} · {indicator.skillName} · {indicator.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {selectedClass && selectedIndicator && (
        <>
          {!configReady && (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
              Pengaturan indikator belum lengkap. Admin perlu memperbaikinya di halaman Kurikulum.
            </p>
          )}

          {selectedClass.students.length === 0 ? (
            <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
              Belum ada Rider aktif di kelas ini.
            </p>
          ) : configReady && canWrite ? (
            <>
            <button className={`${buttonClassName} mt-4 pba-uiverse-btn`} onClick={() => setFormOpen(true)} type="button">Input nilai Rider</button>
            {successMessage && <p aria-live="polite" className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{successMessage}</p>}
            <FormModal open={formOpen} onClose={() => setFormOpen(false)} title="Penilaian massal" description={`${selectedClass.name} · ${selectedIndicator.name}`}>
            <form className="p-1" onSubmit={handleBulkSave}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {indicatorTypeLabel(selectedIndicator.type)}
                  {selectedIndicator.unit && ` · Satuan: ${selectedIndicator.unit}`}
                </p>
                <span className="text-xs text-muted-foreground">{selectedClass.students.length} Rider</span>
              </div>

              <div className="space-y-2">
                {selectedClass.students.map((student) => {
                  const val = values[student.id] ?? "";
                  return (
                    <div
                      className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background px-4 py-3"
                      key={student.id}
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{student.name}</span>

                      {selectedIndicator.type === "checklist" ? (
                        <div className="flex gap-2">
                          {[{ value: "1", label: "Bisa" }, { value: "0", label: "Belum bisa" }].map((opt) => (
                            <label
                              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${val === opt.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
                              key={opt.value}
                            >
                              <input
                                checked={val === opt.value}
                                className="sr-only"
                                disabled={isSaving}
                                name={`checklist-${student.id}`}
                                onChange={() => setStudentValue(student.id, opt.value)}
                                type="radio"
                                value={opt.value}
                              />
                              {opt.label}
                            </label>
                          ))}
                        </div>
                      ) : selectedIndicator.type === "rubric" ? (
                        <select
                          className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                          disabled={isSaving}
                          onChange={(event) => setStudentValue(student.id, event.target.value)}
                          value={val}
                        >
                          <option value="">—</option>
                          {rubrics.map((label, idx) => (
                            <option key={`${idx}:${label}`} value={idx + 1}>{idx + 1}. {label}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className="h-9 w-28 rounded-lg border border-input bg-background px-3 text-sm"
                          disabled={isSaving}
                          max={maxValue ?? undefined}
                          min={minValue ?? undefined}
                          onChange={(event) => setStudentValue(student.id, event.target.value)}
                          placeholder="—"
                          step="any"
                          type="number"
                          value={val}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {errorMessage && (
                <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>
              )}
              {successMessage && (
                <p aria-live="polite" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{successMessage}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button className={buttonClassName} disabled={isSaving} type="submit">
                  {isSaving ? "Menyimpan…" : "Simpan semua nilai"}
                </button>
                <button className={secondaryButtonClassName} disabled={isSaving} onClick={resetForm} type="button">
                  Reset pilihan
                </button>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Rider yang kolom nilainya kosong tidak akan disimpan.</p>
            </form>
            </FormModal>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
