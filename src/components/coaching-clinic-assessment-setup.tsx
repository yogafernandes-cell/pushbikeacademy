"use client";

import { useEffect, useState } from "react";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { createClient } from "@/lib/supabase/client";
import type { ClinicAssessmentTemplate } from "@/lib/coaching-clinic-assessment";

type DraftIndicator = { key: string; title: string; details: string; ratingLabels: string };
type DraftMaterial = { key: string; title: string; details: string; indicators: DraftIndicator[] };

const inputClass = "min-h-11 w-full rounded-xl border border-[#ddd8cd] bg-[#fbfaf7] px-3 text-sm text-[#17211e] outline-none focus:border-[#254a37] disabled:opacity-60 dark:border-border dark:bg-background dark:text-foreground";
const defaultRatingLabels = "Perlu latihan\nBerkembang\nKonsisten";

function draftKey() {
  return crypto.randomUUID();
}

function newIndicator(): DraftIndicator {
  return { key: draftKey(), title: "", details: "", ratingLabels: defaultRatingLabels };
}

function newMaterial(): DraftMaterial {
  return { key: draftKey(), title: "", details: "", indicators: [newIndicator()] };
}

export function CoachingClinicAssessmentSetup({
  clinicId,
  onClose,
  onSaved,
}: {
  clinicId: string;
  onClose: () => void;
  onSaved?: () => void | Promise<void>;
}) {
  const [materials, setMaterials] = useState<DraftMaterial[]>([]);
  const [editable, setEditable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function loadTemplate() {
    setLoading(true);
    const { data, error: loadError } = await createClient().rpc("get_coaching_clinic_assessment_template", {
      p_clinic_id: clinicId,
    });
    setLoading(false);
    if (loadError || !data) {
      setError("Materi dan indikator klinik belum dapat dimuat.");
      return;
    }
    setError("");
    const template = data as ClinicAssessmentTemplate;
    setEditable(template.editable);
    setMaterials(template.materials.map((material) => ({
      key: material.id,
      title: material.title,
      details: material.details,
      indicators: material.indicators.map((indicator) => ({
        key: indicator.id,
        title: indicator.title,
        details: indicator.details,
        ratingLabels: indicator.rating_labels.join("\n"),
      })),
    })));
  }

  useEffect(() => {
    let active = true;
    void createClient().rpc("get_coaching_clinic_assessment_template", {
      p_clinic_id: clinicId,
    }).then(({ data, error: loadError }) => {
      if (!active) return;
      setLoading(false);
      if (loadError || !data) {
        setError("Materi dan indikator klinik belum dapat dimuat.");
        return;
      }
      const template = data as ClinicAssessmentTemplate;
      setEditable(template.editable);
      setMaterials(template.materials.map((material) => ({
        key: material.id,
        title: material.title,
        details: material.details,
        indicators: material.indicators.map((indicator) => ({
          key: indicator.id,
          title: indicator.title,
          details: indicator.details,
          ratingLabels: indicator.rating_labels.join("\n"),
        })),
      })));
    });
    return () => { active = false; };
  }, [clinicId]);

  function updateMaterial(key: string, patch: Partial<DraftMaterial>) {
    setMaterials((current) => current.map((material) => material.key === key ? { ...material, ...patch } : material));
  }

  function updateIndicator(materialKey: string, indicatorKey: string, patch: Partial<DraftIndicator>) {
    setMaterials((current) => current.map((material) => material.key === materialKey
      ? { ...material, indicators: material.indicators.map((indicator) => indicator.key === indicatorKey ? { ...indicator, ...patch } : indicator) }
      : material));
  }

  async function saveTemplate() {
    const payload = materials.map((material) => ({
      title: material.title.trim(),
      details: material.details.trim(),
      indicators: material.indicators.map((indicator) => ({
        title: indicator.title.trim(),
        details: indicator.details.trim(),
        rating_labels: indicator.ratingLabels.split("\n").map((label) => label.trim()).filter(Boolean),
      })),
    }));
    const indicatorCount = payload.reduce((total, material) => total + material.indicators.length, 0);
    if (payload.length > 12 || indicatorCount > 48
      || payload.some((material) => material.title.length < 2 || material.title.length > 120
        || material.details.length > 1000 || material.indicators.length < 1 || material.indicators.length > 12
        || material.indicators.some((indicator) => indicator.title.length < 2 || indicator.title.length > 160
          || indicator.details.length > 1000 || indicator.rating_labels.length < 2
          || indicator.rating_labels.length > 5 || indicator.rating_labels.some((label) => label.length > 80)))) {
      const message = "Periksa judul materi, indikator, dan rubrik. Setiap indikator perlu 2–5 pilihan nilai.";
      setError(message);
      notifyActionFeedback({ kind: "error", message });
      return;
    }

    setSaving(true);
    setError("");
    const { error: saveError } = await createClient().rpc("save_coaching_clinic_assessment_template", {
      p_clinic_id: clinicId,
      p_materials: payload,
    });
    setSaving(false);
    if (saveError) {
      const message = saveError.code === "55000"
        ? "Materi tidak dapat diubah setelah coach mulai menyimpan nilai indikator."
        : "Materi dan indikator belum tersimpan. Periksa akses admin dan data yang diisi.";
      setError(message);
      notifyActionFeedback({ kind: "error", message });
      return;
    }
    const message = "Materi dan indikator Coaching Clinic berhasil disimpan.";
    notifyActionFeedback({ kind: "success", message });
    await loadTemplate();
    await onSaved?.();
  }

  return <section className="space-y-4 rounded-2xl border border-[#e8e2d8] bg-[#f4f1e9] p-4 dark:border-border dark:bg-muted/30">
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="text-lg font-black">Materi dan indikator klinik</h2><p className="text-sm text-muted-foreground">Buat rubrik khusus untuk klinik ini. Nilainya tidak masuk ke kurikulum komunitas.</p></div>
      <button className="text-sm font-semibold underline" onClick={onClose} type="button">Tutup</button>
    </div>
    {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    {loading ? <p className="text-sm text-muted-foreground">Memuat materi klinik…</p> : <>
      {!editable && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Rubrik hanya bisa diubah sebelum penilaian indikator pertama disimpan. Nilai yang sudah ada dipertahankan.</p>}
      {materials.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-muted-foreground dark:bg-card">Belum ada materi. Tambahkan materi lalu isi indikator yang akan diamati.</p>}
      <div className="space-y-4">{materials.map((material, materialIndex) => <article className="space-y-3 rounded-xl border border-[#e8e2d8] bg-white p-4 dark:border-border dark:bg-card" key={material.key}>
        <div className="flex items-center justify-between gap-2"><h3 className="font-black">Materi {materialIndex + 1}</h3><button className="text-xs font-semibold text-red-700 underline disabled:opacity-50" disabled={!editable} onClick={() => setMaterials((current) => current.filter((item) => item.key !== material.key))} type="button">Hapus materi</button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold">Nama materi<input className={inputClass} disabled={!editable} maxLength={120} onChange={(event) => updateMaterial(material.key, { title: event.target.value })} value={material.title} /></label>
          <label className="space-y-1 text-sm font-semibold">Keterangan materi<input className={inputClass} disabled={!editable} maxLength={1000} onChange={(event) => updateMaterial(material.key, { details: event.target.value })} value={material.details} /></label>
        </div>
        <div className="space-y-3">{material.indicators.map((indicator, indicatorIndex) => <div className="grid gap-3 rounded-lg bg-[#f7f5f0] p-3 dark:bg-muted/30 sm:grid-cols-2" key={indicator.key}>
          <div className="flex items-center justify-between gap-2 sm:col-span-2"><p className="text-sm font-bold">Indikator {indicatorIndex + 1}</p><button className="text-xs font-semibold text-red-700 underline disabled:opacity-50" disabled={!editable} onClick={() => updateMaterial(material.key, { indicators: material.indicators.filter((item) => item.key !== indicator.key) })} type="button">Hapus indikator</button></div>
          <label className="space-y-1 text-sm font-semibold">Nama indikator<input className={inputClass} disabled={!editable} maxLength={160} onChange={(event) => updateIndicator(material.key, indicator.key, { title: event.target.value })} value={indicator.title} /></label>
          <label className="space-y-1 text-sm font-semibold">Petunjuk penilaian<input className={inputClass} disabled={!editable} maxLength={1000} onChange={(event) => updateIndicator(material.key, indicator.key, { details: event.target.value })} value={indicator.details} /></label>
          <label className="space-y-1 text-sm font-semibold sm:col-span-2">Pilihan tingkat penilaian <span className="font-normal text-muted-foreground">(satu pilihan per baris, urut dari awal ke mahir)</span><textarea className={`${inputClass} min-h-24 py-2`} disabled={!editable} maxLength={404} onChange={(event) => updateIndicator(material.key, indicator.key, { ratingLabels: event.target.value })} value={indicator.ratingLabels} /></label>
        </div>)}
          <button className="min-h-9 rounded-lg border border-[#d9ded8] px-3 text-xs font-bold disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={!editable || material.indicators.length >= 12} onClick={() => updateMaterial(material.key, { indicators: [...material.indicators, newIndicator()] })} type="button">Tambah indikator</button>
        </div>
      </article>)}</div>
      <div className="flex flex-wrap gap-2">
        <button className="min-h-10 rounded-xl border border-[#d9ded8] bg-white px-4 text-sm font-bold disabled:opacity-50 dark:bg-card pba-uiverse-btn pba-uiverse-btn-sm" disabled={!editable || materials.length >= 12} onClick={() => setMaterials((current) => [...current, newMaterial()])} type="button">Tambah materi</button>
        {editable && <button className="min-h-10 rounded-xl bg-[#204b35] px-4 text-sm font-bold text-white disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={saving} onClick={() => void saveTemplate()} type="button">{saving ? "Menyimpan…" : "Simpan materi dan indikator"}</button>}
      </div>
    </>}
  </section>;
}
