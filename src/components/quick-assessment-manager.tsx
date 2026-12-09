"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { AssessmentClass, AssessmentIndicator } from "@/components/assessment-manager";
import { FormModal } from "@/components/form-modal";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

type ValueMap = Record<string, string>;

export function QuickAssessmentManager({
  communityId,
  classes,
  indicators,
  userId,
  canWrite,
}: {
  communityId: string;
  classes: AssessmentClass[];
  indicators: AssessmentIndicator[];
  userId: string;
  canWrite: boolean;
}) {
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [skillId, setSkillId] = useState("");
  const [values, setValues] = useState<ValueMap>({});
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedClass = classes.find((item) => item.id === classId);
  const selectedStudent = selectedClass?.students.find((item) => item.id === studentId);
  const availableIndicators = useMemo(() => indicators.filter((item) => item.skillId), [indicators]);
  const skillOptions = useMemo(() => {
    const unique = new Map<string, { id: string; name: string; levelName: string }>();
    for (const item of availableIndicators) {
      if (item.skillId && !unique.has(item.skillId)) unique.set(item.skillId, { id: item.skillId, name: item.skillName, levelName: item.levelName });
    }
    return [...unique.values()].sort((a, b) => a.levelName.localeCompare(b.levelName, "id") || a.name.localeCompare(b.name, "id"));
  }, [availableIndicators]);
  const skillIndicators = availableIndicators.filter((item) => item.skillId === skillId);

  function choose(field: "class" | "student" | "skill", value: string) {
    if (field === "class") {
      setClassId(value);
      setStudentId("");
      setSkillId("");
    } else if (field === "student") {
      setStudentId(value);
    } else {
      setSkillId(value);
      setValues({});
    }
    setError("");
    setMessage("");
  }

  function setValue(indicatorId: string, value: string) {
    setValues((current) => ({ ...current, [indicatorId]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStudent || !skillIndicators.length) return;
    const rows: {
      community_id: string;
      student_id: string;
      indicator_id: string;
      recorded_by: string;
      value_num: number | null;
      value_text: string | null;
      condition_note: null;
    }[] = [];
    for (const indicator of skillIndicators) {
      const value = values[indicator.id]?.trim();
      if (!value) continue;
      const config = asRecord(indicator.config);
      const min = asNumber(config.min);
      const max = asNumber(config.max);
      const rubricLevels = Array.isArray(config.levels) ? config.levels.filter((item): item is string => typeof item === "string") : [];
      const numericValue = indicator.type === "rubric" ? value.split("::", 1)[0] : value;
      const numeric = Number(numericValue);
      if (indicator.type === "checklist" && value !== "0" && value !== "1") {
        setError(`Pilih Bisa atau Belum bisa untuk ${indicator.name}.`);
        notifyActionFeedback({ kind: "error", message: `Pilih Bisa atau Belum bisa untuk ${indicator.name}.` });
        return;
      }
      if (indicator.type === "rubric" && (!Number.isInteger(numeric) || numeric < 1 || numeric > rubricLevels.length || value.split("::").slice(1).join("::") !== rubricLevels[numeric - 1])) {
        setError(`Pilih tahap rubrik yang tersedia untuk ${indicator.name}.`);
        notifyActionFeedback({ kind: "error", message: `Pilih tahap rubrik yang tersedia untuk ${indicator.name}.` });
        return;
      }
      if (indicator.type !== "checklist" && (!Number.isFinite(numeric)
        || (indicator.type === "score" && (min === null || max === null || numeric < min || numeric > max)))) {
        setError(`Nilai ${indicator.name} tidak sesuai pengaturan indikator.`);
        notifyActionFeedback({ kind: "error", message: `Nilai ${indicator.name} tidak sesuai pengaturan indikator.` });
        return;
      }
      rows.push({
        community_id: communityId,
        student_id: selectedStudent.id,
        indicator_id: indicator.id,
        recorded_by: userId,
        value_num: Number.isFinite(numeric) ? numeric : null,
      value_text: indicator.type === "rubric" ? value.split("::").slice(1).join("::") : null,
        condition_note: null,
      });
    }
    if (rows.length === 0) {
      setError("Isi minimal satu indikator sebelum menyimpan.");
      notifyActionFeedback({ kind: "error", message: "Isi minimal satu indikator sebelum menyimpan." });
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const { error: saveError } = await createClient().from("assessment_results").insert(rows);
      if (saveError) {
        setError("Nilai belum tersimpan. Periksa koneksi, lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Nilai belum tersimpan. Periksa koneksi, lalu coba lagi." });
        return;
      }
      setMessage(`${rows.length} nilai untuk ${selectedStudent.name} berhasil disimpan.`);
      notifyActionFeedback({ kind: "success", message: `${rows.length} nilai untuk ${selectedStudent.name} berhasil disimpan.` });
      setValues({});
    } catch {
      setError("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-primary/25 bg-card p-5 sm:p-6">
      <h2 className="text-lg font-bold">Penilaian cepat</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">Pilih kelas, Rider, dan skill. Isi indikator yang dinilai, lalu simpan sekaligus.</p>
      {!canWrite && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Komunitas hanya-baca; nilai baru tidak dapat disimpan.</p>}
      {canWrite && <button className="mt-4 min-h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground pba-uiverse-btn" onClick={() => setFormOpen(true)} type="button">Input nilai cepat</button>}
      <FormModal open={formOpen} onClose={() => setFormOpen(false)} title="Penilaian cepat" description="Pilih kelas, Rider, dan skill. Isi indikator yang dinilai, lalu simpan sekaligus.">
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-semibold">Kelas
          <select className="h-11 rounded-xl border border-input bg-background px-3 font-normal" onChange={(event) => choose("class", event.target.value)} value={classId}>
            <option value="">Pilih kelas</option>
            {classes.filter((item) => item.id !== "all").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">Rider
          <select className="h-11 rounded-xl border border-input bg-background px-3 font-normal" disabled={!selectedClass} onChange={(event) => choose("student", event.target.value)} value={studentId}>
            <option value="">Pilih Rider</option>
            {selectedClass?.students.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">Skill
          <select className="h-11 rounded-xl border border-input bg-background px-3 font-normal" disabled={!selectedStudent} onChange={(event) => choose("skill", event.target.value)} value={skillId}>
            <option value="">Pilih skill</option>
            {skillOptions.map((item) => <option key={item.id} value={item.id}>{item.levelName} · {item.name}</option>)}
          </select>
        </label>
      </div>

      {skillId && skillIndicators.length === 0 && <p className="mt-4 text-sm text-muted-foreground">Belum ada indikator aktif untuk skill ini.</p>}
      {selectedStudent && skillIndicators.length > 0 && (
        <form className="mt-5 space-y-3" onSubmit={save}>
          {skillIndicators.map((indicator) => {
            const config = asRecord(indicator.config);
            const min = asNumber(config.min);
            const max = asNumber(config.max);
            const rubricLevels = Array.isArray(config.levels) ? config.levels.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim()) : [];
            const value = values[indicator.id] ?? "";
            const configReady = indicator.type === "checklist"
              || (indicator.type === "score" && min !== null && max !== null && max > min)
              || (indicator.type === "rubric" && rubricLevels.length >= 2)
              || (indicator.type === "measured" && Boolean(indicator.unit?.trim()));
            return (
              <div className="rounded-xl border border-border bg-background p-3" key={indicator.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">{indicator.name}</span>
                  <span className="text-xs text-muted-foreground">{indicator.unit ? `Satuan: ${indicator.unit}` : typeLabel(indicator.type)}</span>
                </div>
                {!configReady ? (
                  <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">Pengaturan indikator belum lengkap. Minta admin memperbaiki kurikulum.</p>
                ) : indicator.type === "checklist" ? (
                  <div className="mt-3 flex gap-2">
                    <ChoiceButton active={value === "1"} disabled={saving} label="Bisa" onClick={() => setValue(indicator.id, "1")} />
                    <ChoiceButton active={value === "0"} disabled={saving} label="Belum bisa" onClick={() => setValue(indicator.id, "0")} />
                  </div>
                ) : indicator.type === "rubric" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {rubricLevels.map((label, index) => <ChoiceButton active={value === `${index + 1}::${label}`} disabled={saving} key={label} label={`${index + 1}. ${label}`} onClick={() => setValue(indicator.id, `${index + 1}::${label}`)} />)}
                  </div>
                ) : indicator.type === "score" && min !== null && max !== null && Number.isInteger(min) && Number.isInteger(max) && max >= min && max - min <= 6 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {Array.from({ length: max - min + 1 }, (_, index) => String(min + index)).map((score) => <ChoiceButton active={value === score} disabled={saving} key={score} label={score} onClick={() => setValue(indicator.id, score)} />)}
                  </div>
                ) : (
                  <input aria-label={`Nilai ${indicator.name}`} className="mt-3 h-11 w-full rounded-xl border border-input bg-background px-3 sm:max-w-48" disabled={saving} max={max ?? undefined} min={min ?? undefined} onChange={(event) => setValue(indicator.id, event.target.value)} placeholder="Isi nilai" step="any" type="number" value={value} />
                )}
              </div>
            );
          })}
          {error && <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          {message && <p aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{message}</p>}
          <button className="min-h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn" disabled={!canWrite || saving} type="submit">{saving ? "Menyimpan…" : "Simpan nilai"}</button>
        </form>
      )}
      </FormModal>
    </section>
  );
}

function ChoiceButton({ active, disabled, label, onClick }: { active: boolean; disabled: boolean; label: string; onClick: () => void }) {
  return <button aria-pressed={active} className={`min-h-10 rounded-lg border px-3 text-sm font-semibold transition ${active ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"} disabled:opacity-60`} disabled={disabled} onClick={onClick} type="button">{label}</button>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function typeLabel(type: AssessmentIndicator["type"]) {
  return type === "score" ? "Skor" : type === "rubric" ? "Rubrik" : type === "checklist" ? "Ceklis" : "Angka ukur";
}
