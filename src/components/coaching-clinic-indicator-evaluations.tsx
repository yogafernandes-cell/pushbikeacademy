"use client";

import { useState, type FormEvent } from "react";
import type { ClinicAssessmentIndicator, ClinicAssessmentMaterial, ClinicAssessmentResult } from "@/lib/coaching-clinic-assessment";

const fieldClass = "min-h-10 w-full rounded-lg border border-[#ddd8cd] bg-white px-3 text-sm text-[#17211e] outline-none focus:border-[#254a37] dark:border-border dark:bg-background dark:text-foreground";

export function CoachingClinicIndicatorEvaluations({
  registrationId,
  materials,
  results,
  busy,
  onSave,
}: {
  registrationId: string;
  materials: ClinicAssessmentMaterial[];
  results: ClinicAssessmentResult[];
  busy: boolean;
  onSave: (indicatorId: string, levelIndex: number, note: string) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState<Record<string, { levelIndex: string; note: string }>>(() => Object.fromEntries(results
      .filter((result) => result.registration_id === registrationId)
      .map((result) => [result.indicator_id, {
        levelIndex: String(result.level_index),
        note: result.note,
      }])));

  if (materials.length === 0) {
    return <p className="mt-4 rounded-lg bg-[#f7f5f0] p-3 text-sm text-muted-foreground dark:bg-muted/30">Admin belum menambahkan materi dan indikator untuk klinik ini.</p>;
  }

  async function submit(event: FormEvent<HTMLFormElement>, indicator: ClinicAssessmentIndicator) {
    event.preventDefault();
    const draft = drafts[indicator.id];
    if (!draft?.levelIndex) return;
    await onSave(indicator.id, Number(draft.levelIndex), draft.note);
  }

  function updateDraft(indicatorId: string, patch: Partial<{ levelIndex: string; note: string }>) {
    setDrafts((current) => ({
      ...current,
      [indicatorId]: { levelIndex: current[indicatorId]?.levelIndex ?? "", note: current[indicatorId]?.note ?? "", ...patch },
    }));
  }

  return <section className="mt-4 space-y-3 border-t border-[#eee9e0] pt-4">
    <h4 className="font-black">Penilaian materi klinik</h4>
    {materials.map((material) => <div className="space-y-2 rounded-lg bg-[#f7f5f0] p-3 dark:bg-muted/30" key={material.id}>
      <div><p className="text-sm font-bold">{material.title}</p>{material.details && <p className="text-xs text-muted-foreground">{material.details}</p>}</div>
      {material.indicators.map((indicator) => {
        const draft = drafts[indicator.id] ?? { levelIndex: "", note: "" };
        return <form className="space-y-2 rounded-lg border border-[#e8e2d8] bg-white p-3 dark:border-border dark:bg-card" key={indicator.id} onSubmit={(event) => void submit(event, indicator)}>
          <div><p className="text-sm font-bold">{indicator.title}</p>{indicator.details && <p className="text-xs text-muted-foreground">{indicator.details}</p>}</div>
          <label className="block space-y-1 text-xs font-semibold">Hasil indikator<select className={fieldClass} onChange={(event) => updateDraft(indicator.id, { levelIndex: event.target.value })} required value={draft.levelIndex}><option value="">Pilih tingkat</option>{indicator.rating_labels.map((label, index) => <option key={`${index}:${label}`} value={index + 1}>{label}</option>)}</select></label>
          <label className="block space-y-1 text-xs font-semibold">Catatan coach<textarea className={`${fieldClass} min-h-16 py-2`} maxLength={1000} onChange={(event) => updateDraft(indicator.id, { note: event.target.value })} value={draft.note} /></label>
          <button className="min-h-9 rounded-lg bg-[#204b35] px-3 text-xs font-bold text-white disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={busy || !draft.levelIndex} type="submit">Simpan hasil indikator</button>
        </form>;
      })}
    </div>)}
  </section>;
}
