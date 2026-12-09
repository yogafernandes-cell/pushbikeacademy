"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CurriculumIndicator, CurriculumLevel, CurriculumSkill, IndicatorDirection, IndicatorType } from "@/lib/curriculum";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
export type { CurriculumIndicator, CurriculumLevel, CurriculumSkill } from "@/lib/curriculum";

type ManagerProps = {
  communityId: string | null;
  levels: CurriculumLevel[];
  canWrite: boolean;
  templates?: CurriculumLevel[];
  curriculum?: { id: string; name: string } | null;
};

type LevelFormProps = {
  communityId: string | null;
  curriculumId?: string | null;
  canWrite: boolean;
  level?: Pick<CurriculumLevel, "id" | "name" | "sort_order">;
  nextOrder: number;
  onCancel?: () => void;
  onSaved: () => void;
};

type SkillFormProps = {
  communityId: string | null;
  levelId: string;
  canWrite: boolean;
  skill?: Pick<CurriculumSkill, "id" | "name" | "sort_order">;
  nextOrder: number;
  onCancel?: () => void;
  onSaved: () => void;
};

type IndicatorFormProps = {
  communityId: string | null;
  skillId: string;
  canWrite: boolean;
  indicator?: CurriculumIndicator;
  hasResults?: boolean;
  nextOrder: number;
  onCancel?: () => void;
  onSaved: () => void;
};

const inputClassName = "h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const labelClassName = "block space-y-2 text-sm font-medium";
const primaryButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60";
const dangerButtonClassName = "inline-flex min-h-10 items-center justify-center rounded-xl px-3 py-2 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60";

function copyName(name: string, maxLength: number) {
  const suffix = " (salinan)";
  return `${name.slice(0, Math.max(1, maxLength - suffix.length)).trimEnd()}${suffix}`;
}

function configObject(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function nextSortOrder(items: Array<{ sort_order: number }>) {
  return items.length === 0 ? 1 : Math.max(...items.map((item) => item.sort_order)) + 1;
}

function LevelForm({ communityId, curriculumId, canWrite, level, nextOrder, onCancel, onSaved }: LevelFormProps) {
  const [name, setName] = useState(level?.name ?? "");
  const [sortOrder, setSortOrder] = useState(String(level?.sort_order ?? nextOrder));
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (!name.trim() || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0) {
      setErrorMessage("Isi nama level dan urutan bilangan bulat nol atau lebih.");
      notifyActionFeedback({ kind: "error", message: "Isi nama level dan urutan bilangan bulat nol atau lebih." });
      return;
    }
    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const values = { name: name.trim(), sort_order: Number(sortOrder) };
      const result = level
        ? communityId === null
          ? await supabase.from("levels").update(values).eq("id", level.id).is("community_id", null)
          : await supabase.from("levels").update(values).eq("community_id", communityId).eq("id", level.id)
        : await supabase.from("levels").insert({ ...values, community_id: communityId, curriculum_id: curriculumId ?? null });
      if (result.error) {
        setErrorMessage("Level belum berhasil disimpan. Periksa nama dan urutannya.");
        notifyActionFeedback({ kind: "error", message: "Level belum berhasil disimpan. Periksa nama dan urutannya." });
        return;
      }
      notifyActionFeedback({ kind: "success", message: level ? "Level berhasil diperbarui." : "Level berhasil ditambahkan." });
      onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="rounded-xl border border-border bg-background p-4" onSubmit={handleSubmit}>
      <h3 className="font-semibold">{level ? "Ubah level" : "Tambah level"}</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_10rem]">
        <label className={labelClassName}>
          Nama level
          <input className={inputClassName} disabled={!canWrite || isSubmitting} maxLength={100} minLength={1} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className={labelClassName}>
          Urutan
          <input className={inputClassName} disabled={!canWrite || isSubmitting} max={10000} min={0} onChange={(event) => setSortOrder(event.target.value)} required type="number" value={sortOrder} />
        </label>
      </div>
      {errorMessage && <p aria-live="polite" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={primaryButtonClassName} disabled={!canWrite || isSubmitting} type="submit">{isSubmitting ? "Menyimpan…" : "Simpan level"}</button>
        {onCancel && <button className={secondaryButtonClassName} onClick={onCancel} type="button">Batal</button>}
      </div>
    </form>
  );
}

function SkillForm({ communityId, levelId, canWrite, skill, nextOrder, onCancel, onSaved }: SkillFormProps) {
  const [name, setName] = useState(skill?.name ?? "");
  const [sortOrder, setSortOrder] = useState(String(skill?.sort_order ?? nextOrder));
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (!name.trim() || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0) {
      setErrorMessage("Isi nama skill dan urutan bilangan bulat nol atau lebih.");
      notifyActionFeedback({ kind: "error", message: "Isi nama skill dan urutan bilangan bulat nol atau lebih." });
      return;
    }
    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const values = { name: name.trim(), sort_order: Number(sortOrder) };
      const result = skill
        ? communityId === null
          ? await supabase.from("skills").update(values).eq("id", skill.id).is("community_id", null)
          : await supabase.from("skills").update(values).eq("community_id", communityId).eq("id", skill.id)
        : await supabase.from("skills").insert({ ...values, community_id: communityId, level_id: levelId });
      if (result.error) {
        setErrorMessage("Skill belum berhasil disimpan. Periksa nama dan urutannya.");
        notifyActionFeedback({ kind: "error", message: "Skill belum berhasil disimpan. Periksa nama dan urutannya." });
        return;
      }
      notifyActionFeedback({ kind: "success", message: skill ? "Skill berhasil diperbarui." : "Skill berhasil ditambahkan." });
      onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="rounded-xl border border-border bg-background p-4" onSubmit={handleSubmit}>
      <h4 className="font-semibold">{skill ? "Ubah skill" : "Tambah skill"}</h4>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_10rem]">
        <label className={labelClassName}>
          Nama skill
          <input className={inputClassName} disabled={!canWrite || isSubmitting} maxLength={120} minLength={1} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className={labelClassName}>
          Urutan
          <input className={inputClassName} disabled={!canWrite || isSubmitting} max={10000} min={0} onChange={(event) => setSortOrder(event.target.value)} required type="number" value={sortOrder} />
        </label>
      </div>
      {errorMessage && <p aria-live="polite" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={primaryButtonClassName} disabled={!canWrite || isSubmitting} type="submit">{isSubmitting ? "Menyimpan…" : "Simpan skill"}</button>
        {onCancel && <button className={secondaryButtonClassName} onClick={onCancel} type="button">Batal</button>}
      </div>
    </form>
  );
}

function IndicatorForm({ communityId, skillId, canWrite, indicator, hasResults = false, nextOrder, onCancel, onSaved }: IndicatorFormProps) {
  const oldConfig = configObject(indicator?.config);
  const [name, setName] = useState(indicator?.name ?? "");
  const [type, setType] = useState<IndicatorType>(indicator?.type ?? "score");
  const [unit, setUnit] = useState(indicator?.unit ?? "");
  const [direction, setDirection] = useState<IndicatorDirection>(indicator?.direction ?? "higher_better");
  const [target, setTarget] = useState(indicator?.target === null || indicator?.target === undefined ? "" : String(indicator.target));
  const [scoreMin, setScoreMin] = useState(String(oldConfig.min ?? 1));
  const [scoreMax, setScoreMax] = useState(String(oldConfig.max ?? 5));
  const [rubricLevels, setRubricLevels] = useState(Array.isArray(oldConfig.levels) ? oldConfig.levels.join("\n") : "Belum muncul\nMulai berkembang\nBerkembang\nSangat baik");
  const [condition, setCondition] = useState(typeof oldConfig.condition === "string" ? oldConfig.condition : "");
  const [sortOrder, setSortOrder] = useState(String(indicator?.sort_order ?? nextOrder));
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    const rubricOptions = rubricLevels.split("\n").map((item) => item.trim()).filter(Boolean);
    const targetValue = type === "checklist" ? 1 : Number(target);
    const minValue = Number(scoreMin);
    const maxValue = Number(scoreMax);
    if (!name.trim() || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0) {
      setErrorMessage("Isi nama indikator dan urutan bilangan bulat nol atau lebih.");
      notifyActionFeedback({ kind: "error", message: "Isi nama indikator dan urutan bilangan bulat nol atau lebih." });
      return;
    }
    if (type !== "checklist" && (!target.trim() || !Number.isFinite(targetValue))) {
      setErrorMessage("Isi target indikator dengan angka yang valid.");
      notifyActionFeedback({ kind: "error", message: "Isi target indikator dengan angka yang valid." });
      return;
    }
    if (type === "score" && (!Number.isFinite(minValue) || !Number.isFinite(maxValue) || maxValue <= minValue || targetValue < minValue || targetValue > maxValue)) {
      setErrorMessage("Rentang skor harus valid dan mencakup target.");
      notifyActionFeedback({ kind: "error", message: "Rentang skor harus valid dan mencakup target." });
      return;
    }
    if (type === "rubric" && (rubricOptions.length < 2 || !Number.isInteger(targetValue) || targetValue < 1 || targetValue > rubricOptions.length)) {
      setErrorMessage("Rubrik perlu minimal dua tahap. Target harus sesuai nomor tahap.");
      notifyActionFeedback({ kind: "error", message: "Rubrik perlu minimal dua tahap. Target harus sesuai nomor tahap." });
      return;
    }
    if (type === "measured" && !unit.trim()) {
      setErrorMessage("Isi satuan untuk indikator terukur.");
      notifyActionFeedback({ kind: "error", message: "Isi satuan untuk indikator terukur." });
      return;
    }

    const config = type === "score"
      ? { min: minValue, max: maxValue }
      : type === "rubric"
        ? { levels: rubricOptions }
        : type === "measured" && condition.trim()
          ? { condition: condition.trim() }
          : {};
    const values = {
      name: name.trim(),
      type,
      unit: type === "measured" || type === "score" ? unit.trim() || null : null,
      direction: type === "checklist" ? "higher_better" as const : direction,
      target: targetValue,
      config,
      sort_order: Number(sortOrder),
    };

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const result = indicator
        ? communityId === null
          ? await supabase.from("indicators").update(values).eq("id", indicator.id).is("community_id", null)
          : await supabase.from("indicators").update(values).eq("community_id", communityId).eq("id", indicator.id)
        : await supabase.from("indicators").insert({ ...values, community_id: communityId, skill_id: skillId });
      if (result.error) {
        setErrorMessage("Indikator belum berhasil disimpan. Periksa data dan koneksi Supabase.");
        notifyActionFeedback({ kind: "error", message: "Indikator belum berhasil disimpan. Periksa data dan koneksi Supabase." });
        return;
      }
      notifyActionFeedback({ kind: "success", message: indicator ? "Indikator berhasil diperbarui." : "Indikator berhasil ditambahkan." });
      onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  const lockedInterpretation = Boolean(indicator && hasResults);

  return (
    <form className="rounded-xl border border-border bg-background p-4" onSubmit={handleSubmit}>
      <h5 className="font-semibold">{indicator ? "Ubah indikator" : "Tambah indikator"}</h5>
      {lockedInterpretation && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm leading-5 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Indikator sudah punya hasil. Tipe, satuan, dan arah dikunci; hanya nama dan target yang dapat diubah.</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className={`${labelClassName} sm:col-span-2`}>
          Nama indikator
          <input className={inputClassName} disabled={!canWrite || isSubmitting} maxLength={160} minLength={1} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className={labelClassName}>
          Tipe penilaian
          <select className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} onChange={(event) => setType(event.target.value as IndicatorType)} value={type}>
            <option value="score">Skor angka</option>
            <option value="checklist">Ceklis</option>
            <option value="rubric">Rubrik bertahap</option>
            <option value="measured">Angka terukur</option>
          </select>
        </label>
        {type !== "checklist" && <label className={labelClassName}>
          Arah nilai yang lebih baik
          <select className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} onChange={(event) => setDirection(event.target.value as IndicatorDirection)} value={direction}>
            <option value="higher_better">Makin besar</option>
            <option value="lower_better">Makin kecil</option>
          </select>
        </label>}
        {type === "score" && <>
          <label className={labelClassName}>
            Skor minimum
            <input className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} onChange={(event) => setScoreMin(event.target.value)} required step="any" type="number" value={scoreMin} />
          </label>
          <label className={labelClassName}>
            Skor maksimum
            <input className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} onChange={(event) => setScoreMax(event.target.value)} required step="any" type="number" value={scoreMax} />
          </label>
          <label className={labelClassName}>
            Target
            <input className={inputClassName} disabled={!canWrite || isSubmitting} onChange={(event) => setTarget(event.target.value)} required step="any" type="number" value={target} />
          </label>
          <label className={labelClassName}>
            Satuan <span className="font-normal text-muted-foreground">(opsional)</span>
            <input className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} maxLength={40} onChange={(event) => setUnit(event.target.value)} value={unit} />
          </label>
        </>}
        {type === "checklist" && <p className="rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground sm:col-span-2">Target ceklis otomatis “bisa”.</p>}
        {type === "rubric" && <>
          <label className={`${labelClassName} sm:col-span-2`}>
            Tahap rubrik <span className="font-normal text-muted-foreground">(satu tahap per baris)</span>
            <textarea className="min-h-28 w-full rounded-xl border border-input bg-background px-4 py-3 outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" disabled={!canWrite || isSubmitting || lockedInterpretation} onChange={(event) => setRubricLevels(event.target.value)} value={rubricLevels} />
          </label>
          <label className={labelClassName}>
            Nomor target tahap
            <input className={inputClassName} disabled={!canWrite || isSubmitting} max={rubricLevels.split("\n").filter((item) => item.trim()).length} min={1} onChange={(event) => setTarget(event.target.value)} required step={1} type="number" value={target} />
          </label>
        </>}
        {type === "measured" && <>
          <label className={labelClassName}>
            Satuan
            <input className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} maxLength={40} onChange={(event) => setUnit(event.target.value)} placeholder="Contoh: meter atau detik" required value={unit} />
          </label>
          <label className={labelClassName}>
            Target
            <input className={inputClassName} disabled={!canWrite || isSubmitting} onChange={(event) => setTarget(event.target.value)} required step="any" type="number" value={target} />
          </label>
          <label className={`${labelClassName} sm:col-span-2`}>
            Kondisi tes <span className="font-normal text-muted-foreground">(opsional)</span>
            <input className={inputClassName} disabled={!canWrite || isSubmitting || lockedInterpretation} maxLength={160} onChange={(event) => setCondition(event.target.value)} placeholder="Contoh: di roller" value={condition} />
          </label>
        </>}
        <label className={labelClassName}>
          Urutan
          <input className={inputClassName} disabled={!canWrite || isSubmitting} max={10000} min={0} onChange={(event) => setSortOrder(event.target.value)} required type="number" value={sortOrder} />
        </label>
      </div>
      {errorMessage && <p aria-live="polite" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={primaryButtonClassName} disabled={!canWrite || isSubmitting} type="submit">{isSubmitting ? "Menyimpan…" : "Simpan indikator"}</button>
        {onCancel && <button className={secondaryButtonClassName} onClick={onCancel} type="button">Batal</button>}
      </div>
    </form>
  );
}

function TemplateCopyForm({
  communityId,
  curriculumId,
  templates,
  nextOrder,
  canWrite,
  onCopied,
}: {
  communityId: string;
  curriculumId: string;
  templates: CurriculumLevel[];
  nextOrder: number;
  canWrite: boolean;
  onCopied: () => void;
}) {
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [formOpen, setFormOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isCopying, setIsCopying] = useState(false);
  const selectedTemplate = templates.find((template) => template.id === templateId);

  async function copyTemplate() {
    if (!selectedTemplate) return;
    if (!window.confirm(`Salin template “${selectedTemplate.name}” ke kurikulum ini?`)) return;
    setErrorMessage("");
    setIsCopying(true);
    const supabase = createClient();
    let copiedLevelId: string | null = null;
    try {
      const { data: copiedLevel, error: levelError } = await supabase
        .from("levels")
        .insert({
          community_id: communityId,
          curriculum_id: curriculumId,
          name: selectedTemplate.name,
          sort_order: nextOrder,
          pass_rule: selectedTemplate.pass_rule ?? { type: "all_indicators" },
        })
        .select("id")
        .single();
      if (levelError || !copiedLevel) {
        setErrorMessage("Template belum berhasil disalin. Periksa akses dan koneksi Supabase.");
        notifyActionFeedback({ kind: "error", message: "Template belum berhasil disalin. Periksa akses dan koneksi Supabase." });
        return;
      }
      copiedLevelId = copiedLevel.id;

      for (const templateSkill of selectedTemplate.skills) {
        const { data: copiedSkill, error: skillError } = await supabase
          .from("skills")
          .insert({
            community_id: communityId,
            level_id: copiedLevel.id,
            name: templateSkill.name,
            sort_order: templateSkill.sort_order,
          })
          .select("id")
          .single();
        if (skillError || !copiedSkill) {
          throw new Error("skill");
        }

        const activeIndicators = templateSkill.indicators.filter((indicator) => !indicator.is_archived);
        if (activeIndicators.length > 0) {
          const { error: indicatorsError } = await supabase.from("indicators").insert(
            activeIndicators.map((indicator) => ({
              community_id: communityId,
              skill_id: copiedSkill.id,
              name: indicator.name,
              type: indicator.type,
              unit: indicator.unit,
              direction: indicator.direction,
              target: indicator.target,
              config: indicator.config,
              sort_order: indicator.sort_order,
            })),
          );
          if (indicatorsError) throw new Error("indicators");
        }
      }

      setFormOpen(false);
      notifyActionFeedback({ kind: "success", message: `Template ${selectedTemplate.name} berhasil disalin ke kurikulum.` });
      onCopied();
    } catch {
      if (copiedLevelId) {
        const { error: rollbackError } = await supabase
          .from("levels")
          .delete()
          .eq("community_id", communityId)
          .eq("id", copiedLevelId);
        setErrorMessage(rollbackError
          ? "Penyalinan gagal dan pembersihan data parsial juga gagal. Hubungi admin sebelum mencoba lagi."
          : "Template belum berhasil disalin. Data parsial sudah dibersihkan; coba lagi.");
        notifyActionFeedback({ kind: "error", message: rollbackError
          ? "Penyalinan gagal dan pembersihan data parsial juga gagal. Hubungi admin sebelum mencoba lagi."
          : "Template belum berhasil disalin. Data parsial sudah dibersihkan; coba lagi." });
      } else {
        setErrorMessage("Template belum berhasil disalin. Periksa akses dan koneksi Supabase.");
        notifyActionFeedback({ kind: "error", message: "Template belum berhasil disalin. Periksa akses dan koneksi Supabase." });
      }
    } finally {
      setIsCopying(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="font-semibold">Salin template platform</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">Level, skill, dan indikator tersalin ke kurikulum ini sebagai data komunitas yang bisa diedit.</p>
      <button className={`${secondaryButtonClassName} mt-4 pba-uiverse-btn`} disabled={!canWrite || !selectedTemplate} onClick={() => setFormOpen(true)} type="button">Salin template</button>
      <FormModal open={formOpen} onClose={() => setFormOpen(false)} title="Salin template platform" description="Pilih template untuk disalin ke kurikulum komunitas.">
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select className={inputClassName} disabled={!canWrite || isCopying} onChange={(event) => setTemplateId(event.target.value)} value={templateId}>
          {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
        </select>
        <button className={primaryButtonClassName} disabled={!canWrite || isCopying || !selectedTemplate} onClick={copyTemplate} type="button">
          {isCopying ? "Menyalin…" : "Salin ke komunitas"}
        </button>
      </div>
      {errorMessage && <p aria-live="assertive" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      </FormModal>
      {errorMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
    </section>
  );
}

function CurriculumPackageForm({ communityId, curriculum, onSaved }: { communityId: string; curriculum: { id: string; name: string } | null; onSaved: () => void }) {
  const [name, setName] = useState(curriculum?.name ?? "");
  const [formOpen, setFormOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMessage("Isi nama kurikulum terlebih dahulu.");
      notifyActionFeedback({ kind: "error", message: "Isi nama kurikulum terlebih dahulu." });
      return;
    }
    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const result = curriculum
        ? await supabase.from("curricula").update({ name: cleanName }).eq("community_id", communityId).eq("id", curriculum.id)
        : await supabase.from("curricula").insert({ community_id: communityId, name: cleanName });
      if (result.error) {
        setErrorMessage("Kurikulum belum berhasil disimpan. Nama mungkin sudah digunakan; periksa koneksi lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Kurikulum belum berhasil disimpan. Nama mungkin sudah digunakan; periksa koneksi lalu coba lagi." });
        return;
      }
      setFormOpen(false);
      notifyActionFeedback({ kind: "success", message: curriculum ? "Nama kurikulum berhasil diperbarui." : "Kurikulum berhasil dibuat." });
      onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="rounded-2xl border border-border bg-card p-5 sm:p-6" onSubmit={handleSubmit}>
      <h2 className="font-semibold">{curriculum ? curriculum.name : "Buat kurikulum sendiri"}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">Mulai dari kurikulum kosong. Template hanya pilihan dan bisa ditambahkan nanti.</p>
      <button className={`${secondaryButtonClassName} mt-4 pba-uiverse-btn`} onClick={() => setFormOpen(true)} type="button">{curriculum ? "Ubah nama kurikulum" : "Buat kurikulum"}</button>
      <FormModal open={formOpen} onClose={() => setFormOpen(false)} title={curriculum ? "Ubah nama kurikulum" : "Buat kurikulum"} description="Mulai dari kurikulum kosong. Template bisa ditambahkan setelahnya.">
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="community-curriculum-name">Nama kurikulum</label>
          <input autoComplete="off" className={inputClassName} disabled={isSubmitting} id="community-curriculum-name" maxLength={120} minLength={1} onChange={(event) => setName(event.target.value)} placeholder="Contoh: Kurikulum pemula" required value={name} />
          <button className={primaryButtonClassName} disabled={isSubmitting} type="submit">{isSubmitting ? "Menyimpan…" : curriculum ? "Simpan nama" : "Buat kurikulum"}</button>
        </div>
      </FormModal>
      {errorMessage && <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
    </form>
  );
}

export function CurriculumManager({ communityId, levels, canWrite, templates = [], curriculum = null }: ManagerProps) {
  const router = useRouter();
  const [editingLevelId, setEditingLevelId] = useState<string | null>(null);
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [levelCreateOpen, setLevelCreateOpen] = useState(false);
  const [skillCreateOpenId, setSkillCreateOpenId] = useState<string | null>(null);
  const [indicatorCreateOpenId, setIndicatorCreateOpenId] = useState<string | null>(null);
  const [indicatorHasResults, setIndicatorHasResults] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  function saved() {
    setEditingLevelId(null);
    setEditingSkillId(null);
    setEditingIndicatorId(null);
    setLevelCreateOpen(false);
    setSkillCreateOpenId(null);
    setIndicatorCreateOpenId(null);
    router.refresh();
  }

  async function duplicateLevel(level: CurriculumLevel) {
    setErrorMessage("");
    setBusyId(level.id);
    let createdLevelId: string | null = null;
    try {
      const supabase = createClient();
      const { data: newLevel, error: levelError } = await supabase.from("levels").insert({
        community_id: communityId,
        curriculum_id: communityId === null ? null : curriculum?.id ?? null,
        name: copyName(level.name, 100),
        sort_order: nextSortOrder(levels),
        pass_rule: level.pass_rule,
      }).select("id").single();
      if (levelError || !newLevel) throw new Error("level");
      createdLevelId = newLevel.id;

      for (const skill of level.skills) {
        const { data: newSkill, error: skillError } = await supabase.from("skills").insert({
          community_id: communityId,
          level_id: newLevel.id,
          name: copyName(skill.name, 120),
          sort_order: skill.sort_order,
        }).select("id").single();
        if (skillError || !newSkill) throw new Error("skill");
        const activeIndicators = skill.indicators.filter((indicator) => !indicator.is_archived);
        if (activeIndicators.length > 0) {
          const { error: indicatorError } = await supabase.from("indicators").insert(activeIndicators.map((indicator) => ({
            community_id: communityId,
            skill_id: newSkill.id,
            name: copyName(indicator.name, 160),
            type: indicator.type,
            unit: indicator.unit,
            direction: indicator.direction,
            target: indicator.target,
            config: indicator.config,
            sort_order: indicator.sort_order,
          })));
          if (indicatorError) throw new Error("indicator");
        }
      }
      router.refresh();
    } catch {
      if (createdLevelId) {
        const cleanup = createClient().from("levels").delete().eq("id", createdLevelId);
        if (communityId === null) await cleanup.is("community_id", null);
        else await cleanup.eq("community_id", communityId);
      }
      setErrorMessage("Level belum berhasil diduplikasi. Coba lagi saat koneksi stabil.");
    } finally {
      setBusyId(null);
    }
  }

  async function duplicateSkill(levelId: string, skill: CurriculumSkill) {
    setErrorMessage("");
    setBusyId(skill.id);
    let createdSkillId: string | null = null;
    try {
      const supabase = createClient();
      const { data: newSkill, error: skillError } = await supabase.from("skills").insert({
        community_id: communityId,
        level_id: levelId,
        name: copyName(skill.name, 120),
        sort_order: nextSortOrder(levels.find((level) => level.id === levelId)?.skills ?? []),
      }).select("id").single();
      if (skillError || !newSkill) throw new Error("skill");
      createdSkillId = newSkill.id;

      const activeIndicators = skill.indicators.filter((indicator) => !indicator.is_archived);
      if (activeIndicators.length > 0) {
        const { error: indicatorError } = await supabase.from("indicators").insert(activeIndicators.map((indicator) => ({
          community_id: communityId,
          skill_id: newSkill.id,
          name: copyName(indicator.name, 160),
          type: indicator.type,
          unit: indicator.unit,
          direction: indicator.direction,
          target: indicator.target,
          config: indicator.config,
          sort_order: indicator.sort_order,
        })));
        if (indicatorError) throw new Error("indicator");
      }
      router.refresh();
    } catch {
      if (createdSkillId) {
        const cleanup = createClient().from("skills").delete().eq("id", createdSkillId);
        if (communityId === null) await cleanup.is("community_id", null);
        else await cleanup.eq("community_id", communityId);
      }
      setErrorMessage("Skill belum berhasil diduplikasi. Coba lagi saat koneksi stabil.");
    } finally {
      setBusyId(null);
    }
  }

  async function duplicateIndicator(skill: CurriculumSkill, indicator: CurriculumIndicator) {
    setErrorMessage("");
    setBusyId(indicator.id);
    try {
      const { error } = await createClient().from("indicators").insert({
        community_id: communityId,
        skill_id: skill.id,
        name: copyName(indicator.name, 160),
        type: indicator.type,
        unit: indicator.unit,
        direction: indicator.direction,
        target: indicator.target,
        config: indicator.config,
        sort_order: nextSortOrder(skill.indicators),
      });
      if (error) throw new Error("indicator");
      router.refresh();
    } catch {
      setErrorMessage("Indikator belum berhasil diduplikasi. Coba lagi.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeLevel(level: CurriculumLevel) {
    if (communityId !== null && level.skills.length > 0) {
      setErrorMessage("Kosongkan skill di level ini sebelum menghapus level.");
      return;
    }
    setErrorMessage("");
    setBusyId(level.id);
    try {
      const supabase = createClient();
      if (communityId !== null) {
        const { count, error: checkError } = await supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("community_id", communityId)
          .eq("current_level_id", level.id);
        if (checkError) {
          setErrorMessage("Penggunaan level belum dapat diperiksa. Level tidak dihapus.");
          return;
        }
        if ((count ?? 0) > 0) {
          setErrorMessage("Level ini masih dipakai Rider. Pindahkan Rider ke level lain sebelum menghapusnya.");
          return;
        }
      }
      const deleteMessage = communityId === null
        ? `Hapus template level “${level.name}” beserta semua skill dan indikatornya?`
        : `Hapus level “${level.name}”?`;
      if (!window.confirm(deleteMessage)) return;
      const deleteQuery = supabase.from("levels").delete().eq("id", level.id);
      const { error } = communityId === null
        ? await deleteQuery.is("community_id", null)
        : await deleteQuery.eq("community_id", communityId);
      if (error) {
        setErrorMessage("Level belum berhasil dihapus. Coba lagi.");
        return;
      }
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeSkill(levelId: string, skill: CurriculumSkill) {
    if (communityId !== null && skill.indicators.length > 0) {
      setErrorMessage("Kosongkan indikator di skill ini sebelum menghapus skill.");
      return;
    }
    const deleteMessage = communityId === null
      ? `Hapus skill “${skill.name}” beserta indikatornya?`
      : `Hapus skill “${skill.name}”?`;
    if (!window.confirm(deleteMessage)) return;
    setErrorMessage("");
    setBusyId(skill.id);
    try {
      const deleteQuery = createClient().from("skills").delete().eq("level_id", levelId).eq("id", skill.id);
      const { error } = communityId === null
        ? await deleteQuery.is("community_id", null)
        : await deleteQuery.eq("community_id", communityId);
      if (error) {
        setErrorMessage("Skill belum berhasil dihapus. Coba lagi.");
        return;
      }
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setBusyId(null);
    }
  }

  async function openIndicatorEditor(indicator: CurriculumIndicator) {
    setErrorMessage("");
    setBusyId(indicator.id);
    try {
      const resultQuery = createClient()
        .from("assessment_results")
        .select("id", { count: "exact", head: true })
        .eq("indicator_id", indicator.id);
      const { count, error } = communityId === null
        ? await resultQuery
        : await resultQuery.eq("community_id", communityId);
      if (error) {
        setErrorMessage("Status hasil penilaian belum dapat diperiksa. Coba lagi.");
        return;
      }
      setIndicatorHasResults((count ?? 0) > 0);
      setEditingIndicatorId(indicator.id);
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeIndicator(indicator: CurriculumIndicator) {
    setErrorMessage("");
    setBusyId(indicator.id);
    try {
      const resultQuery = createClient()
        .from("assessment_results")
        .select("id", { count: "exact", head: true })
        .eq("indicator_id", indicator.id);
      const { count, error: checkError } = communityId === null
        ? await resultQuery
        : await resultQuery.eq("community_id", communityId);
      if (checkError) {
        setErrorMessage("Status hasil penilaian belum dapat diperiksa. Indikator tidak dihapus.");
        return;
      }
      if (indicator.is_archived) {
        if (!window.confirm(`Pulihkan indikator “${indicator.name}” agar bisa dipakai untuk penilaian baru?`)) return;
        const restoreQuery = createClient().from("indicators").update({ is_archived: false }).eq("id", indicator.id);
        const { error } = communityId === null
          ? await restoreQuery.is("community_id", null)
          : await restoreQuery.eq("community_id", communityId);
        if (error) {
          setErrorMessage("Indikator belum berhasil dipulihkan. Coba lagi.");
          return;
        }
        router.refresh();
        return;
      }

      if ((count ?? 0) > 0) {
        if (!window.confirm(`Indikator “${indicator.name}” punya hasil. Arsipkan dan simpan riwayatnya?`)) return;
        const archiveQuery = createClient().from("indicators").update({ is_archived: true }).eq("id", indicator.id);
        const { error } = communityId === null
          ? await archiveQuery.is("community_id", null)
          : await archiveQuery.eq("community_id", communityId);
        if (error) {
          setErrorMessage("Indikator belum berhasil diarsipkan. Coba lagi.");
          return;
        }
        router.refresh();
        return;
      }

      if (!window.confirm(`Hapus indikator “${indicator.name}” yang belum punya hasil?`)) return;
      const deleteQuery = createClient().from("indicators").delete().eq("id", indicator.id);
      const { error } = communityId === null
        ? await deleteQuery.is("community_id", null)
        : await deleteQuery.eq("community_id", communityId);
      if (error) {
        setErrorMessage("Indikator belum berhasil dihapus. Coba lagi.");
        return;
      }
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setBusyId(null);
    }
  }

  const orderedLevels = levels;

  return (
    <div className="space-y-6">
      {communityId === null && <p className="rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Setiap level platform menjadi satu template yang dapat disalin komunitas beserta skill dan indikatornya.</p>}
      {communityId !== null && canWrite && <CurriculumPackageForm communityId={communityId} curriculum={curriculum} onSaved={saved} />}
      {communityId !== null && curriculum && templates.length > 0 && <TemplateCopyForm canWrite={canWrite} communityId={communityId} curriculumId={curriculum.id} nextOrder={nextSortOrder(levels)} onCopied={() => router.refresh()} templates={templates} />}
      {(communityId === null || curriculum) && canWrite && <>
        <button className={secondaryButtonClassName} onClick={() => setLevelCreateOpen(true)} type="button">Tambah level</button>
        <FormModal open={levelCreateOpen} onClose={() => setLevelCreateOpen(false)} title="Tambah level kurikulum">
          <LevelForm canWrite={canWrite} communityId={communityId} curriculumId={curriculum?.id} nextOrder={nextSortOrder(levels)} onSaved={saved} />
        </FormModal>
      </>}
      {errorMessage && <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}

      <section aria-labelledby="curriculum-list-heading">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="curriculum-list-heading">Struktur kurikulum</h2>
            <p className="mt-1 text-sm text-muted-foreground">{curriculum ? `${curriculum.name} · ` : ""}{levels.length} level</p>
          </div>
        </div>

        {orderedLevels.length > 0 ? (
          <div className="mt-4 space-y-4">
            {orderedLevels.map((level) => (
              <article className="rounded-2xl border border-border bg-card p-5 sm:p-6" key={level.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Level {level.sort_order}</p>
                    <h3 className="mt-1 text-lg font-semibold">{level.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{level.skills.length} skill</p>
                  </div>
                  {canWrite && <div className="flex flex-wrap gap-2">
                    <button className={secondaryButtonClassName} onClick={() => setEditingLevelId(editingLevelId === level.id ? null : level.id)} type="button">Ubah</button>
                    <button className={secondaryButtonClassName} disabled={busyId === level.id} onClick={() => duplicateLevel(level)} type="button">Duplikat</button>
                    <button className={dangerButtonClassName} disabled={busyId === level.id} onClick={() => removeLevel(level)} type="button">Hapus</button>
                  </div>}
                </div>

                {editingLevelId === level.id && <div className="mt-4"><LevelForm canWrite={canWrite} communityId={communityId} curriculumId={curriculum?.id} level={level} nextOrder={level.sort_order} onCancel={() => setEditingLevelId(null)} onSaved={saved} /></div>}

                <div className="mt-5 space-y-3">
                  {level.skills.map((skill) => (
                    <div className="rounded-xl border border-border p-4" key={skill.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Skill {skill.sort_order}</p>
                          <h4 className="mt-1 font-semibold">{skill.name}</h4>
                          <p className="mt-1 text-sm text-muted-foreground">{skill.indicators.length} indikator</p>
                        </div>
                        {canWrite && <div className="flex flex-wrap gap-2">
                          <button className={secondaryButtonClassName} onClick={() => setEditingSkillId(editingSkillId === skill.id ? null : skill.id)} type="button">Ubah</button>
                          <button className={secondaryButtonClassName} disabled={busyId === skill.id} onClick={() => duplicateSkill(level.id, skill)} type="button">Duplikat</button>
                          <button className={dangerButtonClassName} disabled={busyId === skill.id} onClick={() => removeSkill(level.id, skill)} type="button">Hapus</button>
                        </div>}
                      </div>

                      {editingSkillId === skill.id && <div className="mt-4"><SkillForm canWrite={canWrite} communityId={communityId} levelId={level.id} nextOrder={skill.sort_order} onCancel={() => setEditingSkillId(null)} onSaved={saved} skill={skill} /></div>}

                      <div className="mt-4 space-y-2">
                        {skill.indicators.map((indicator) => (
                          <div className="rounded-xl bg-muted/50 p-3" key={indicator.id}>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-medium">{indicator.name}{indicator.is_archived && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">Diarsipkan</span>}</p>
                                <p className="mt-1 text-sm text-muted-foreground">
                                  {indicatorTypeLabel(indicator.type)}{indicator.unit ? ` · ${indicator.unit}` : ""}{indicator.target !== null ? ` · target ${indicator.target}` : ""}
                                </p>
                              </div>
                              {canWrite && <div className="flex flex-wrap gap-2">
                                {!indicator.is_archived && <button className={secondaryButtonClassName} disabled={busyId === indicator.id} onClick={() => openIndicatorEditor(indicator)} type="button">Ubah</button>}
                                {!indicator.is_archived && <button className={secondaryButtonClassName} disabled={busyId === indicator.id} onClick={() => duplicateIndicator(skill, indicator)} type="button">Duplikat</button>}
                                <button className={indicator.is_archived ? secondaryButtonClassName : dangerButtonClassName} disabled={busyId === indicator.id} onClick={() => removeIndicator(indicator)} type="button">{indicator.is_archived ? "Pulihkan" : "Hapus / arsipkan"}</button>
                              </div>}
                            </div>
                            {editingIndicatorId === indicator.id && <div className="mt-3"><IndicatorForm canWrite={canWrite} communityId={communityId} hasResults={indicatorHasResults} indicator={indicator} nextOrder={indicator.sort_order} onCancel={() => setEditingIndicatorId(null)} onSaved={saved} skillId={skill.id} /></div>}
                          </div>
                        ))}
                      </div>

                      {canWrite && <>
                        <button className={`${secondaryButtonClassName} mt-3 pba-uiverse-btn`} onClick={() => setIndicatorCreateOpenId(skill.id)} type="button">Tambah indikator</button>
                        <FormModal open={indicatorCreateOpenId === skill.id} onClose={() => setIndicatorCreateOpenId(null)} title="Tambah indikator">
                          <IndicatorForm canWrite={canWrite} communityId={communityId} nextOrder={nextSortOrder(skill.indicators)} onSaved={saved} skillId={skill.id} />
                        </FormModal>
                      </>}
                    </div>
                  ))}
                </div>

                {canWrite && <>
                  <button className={`${secondaryButtonClassName} mt-4 pba-uiverse-btn`} onClick={() => setSkillCreateOpenId(level.id)} type="button">Tambah skill</button>
                  <FormModal open={skillCreateOpenId === level.id} onClose={() => setSkillCreateOpenId(null)} title="Tambah skill">
                    <SkillForm canWrite={canWrite} communityId={communityId} levelId={level.id} nextOrder={nextSortOrder(level.skills)} onSaved={saved} />
                  </FormModal>
                </>}
              </article>
            ))}
          </div>
        ) : curriculum || communityId === null ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">Belum ada level</p>
            <p className="mt-1 text-sm text-muted-foreground">Tambahkan level pertama atau salin template pilihan ke kurikulum ini.</p>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">Buat kurikulum terlebih dahulu</p>
            <p className="mt-1 text-sm text-muted-foreground">Kurikulum kosong dapat dibuat tanpa memilih template.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function indicatorTypeLabel(type: IndicatorType) {
  switch (type) {
    case "score": return "Skor angka";
    case "checklist": return "Ceklis";
    case "rubric": return "Rubrik";
    case "measured": return "Angka terukur";
  }
}
