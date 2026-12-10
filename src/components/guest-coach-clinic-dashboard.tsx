"use client";

import { useState, type FormEvent } from "react";
import { CalendarDays, MapPin, UsersRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { CoachingClinicAssessmentSetup } from "@/components/coaching-clinic-assessment-setup";
import { CoachingClinicIndicatorEvaluations } from "@/components/coaching-clinic-indicator-evaluations";
import type { ClinicAssessmentResult, ClinicAssessmentTemplate } from "@/lib/coaching-clinic-assessment";

export type AssignedClinic = {
  id: string;
  title: string;
  location: string;
  starts_at: string;
  status: string;
  registered_count: number;
  waitlisted_count: number;
};

type RosterEntry = {
  registration_id: string;
  child_name: string;
  child_age: number | null;
  attendance_status: "present" | "absent" | null;
  summary: string | null;
  strengths: string | null;
  focus_areas: string | null;
  home_practice: string | null;
};

const inputClass = "min-h-11 w-full rounded-xl border border-[#ddd8cd] bg-[#fbfaf7] px-3 text-sm text-[#17211e] outline-none focus:border-[#254a37] dark:border-border dark:bg-background dark:text-foreground";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

export function GuestCoachClinicDashboard({ clinics }: { clinics: AssignedClinic[] }) {
  const [selected, setSelected] = useState<AssignedClinic | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [assessmentTemplate, setAssessmentTemplate] = useState<ClinicAssessmentTemplate | null>(null);
  const [assessmentResults, setAssessmentResults] = useState<ClinicAssessmentResult[]>([]);
  const [assessmentClinicId, setAssessmentClinicId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function openClinic(clinic: AssignedClinic) {
    setSelected(clinic); setLoading(true); setError(""); setMessage("");
    setAssessmentClinicId(null); setAssessmentTemplate(null); setAssessmentResults([]); setRoster([]);
    const client = createClient();
    const [rosterResult, templateResult, assessmentResult] = await Promise.all([
      client.rpc("get_assigned_coaching_clinic_roster", { p_clinic_id: clinic.id }),
      client.rpc("get_coaching_clinic_assessment_template", { p_clinic_id: clinic.id }),
      client.rpc("get_coaching_clinic_assessment_results", { p_clinic_id: clinic.id }),
    ]);
    setLoading(false);
    if (rosterResult.error) { setRoster([]); setError("Daftar Rider belum dapat dimuat. Akses clinic mungkin sudah dicabut."); return; }
    setRoster((rosterResult.data ?? []) as RosterEntry[]);
    setAssessmentTemplate(templateResult.error ? null : templateResult.data as ClinicAssessmentTemplate);
    setAssessmentResults(assessmentResult.error ? [] : (assessmentResult.data ?? []) as ClinicAssessmentResult[]);
    if (templateResult.error || assessmentResult.error) setError("Daftar Rider termuat, tetapi materi atau hasil indikator belum dapat dimuat.");
  }

  async function setAttendance(entry: RosterEntry, status: "present" | "absent") {
    if (!selected) return;
    setBusy(true); setError("");
    const { error: saveError } = await createClient().rpc("set_assigned_coaching_clinic_attendance", {
      p_clinic_id: selected.id, p_registration_id: entry.registration_id, p_attendance_status: status,
    });
    setBusy(false);
    if (saveError) { const message = "Kehadiran belum tersimpan. Akses clinic mungkin sudah dicabut."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    notifyActionFeedback({ kind: "success", message: `Kehadiran ${entry.child_name} berhasil dicatat.` });
    await openClinic(selected);
  }

  async function saveReport(event: FormEvent<HTMLFormElement>, entry: RosterEntry) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(""); setMessage("");
    const { error: saveError } = await createClient().rpc("save_assigned_coaching_clinic_result", {
      p_clinic_id: selected.id,
      p_registration_id: entry.registration_id,
      p_summary: String(form.get("summary") ?? "").trim(),
      p_strengths: String(form.get("strengths") ?? "").trim(),
      p_focus_areas: String(form.get("focus_areas") ?? "").trim(),
      p_home_practice: String(form.get("home_practice") ?? "").trim(),
    });
    setBusy(false);
    if (saveError) { const message = "Laporan belum tersimpan. Pastikan ringkasan diisi dan akses clinic masih aktif."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    const message = `Laporan ${entry.child_name} tersimpan.`;
    setMessage(message);
    notifyActionFeedback({ kind: "success", message });
    await openClinic(selected);
  }

  async function saveIndicator(entry: RosterEntry, indicatorId: string, levelIndex: number, note: string) {
    if (!selected) return;
    setBusy(true); setError("");
    const { error: saveError } = await createClient().rpc("save_assigned_coaching_clinic_indicator_result", {
      p_clinic_id: selected.id,
      p_registration_id: entry.registration_id,
      p_indicator_id: indicatorId,
      p_level_index: levelIndex,
      p_note: note.trim(),
    });
    setBusy(false);
    if (saveError) {
      const message = "Nilai indikator belum tersimpan. Pastikan akses klinik masih aktif.";
      setError(message); notifyActionFeedback({ kind: "error", message }); return;
    }
    notifyActionFeedback({ kind: "success", message: `Nilai indikator untuk ${entry.child_name} berhasil disimpan.` });
    await openClinic(selected);
  }

  return <div className="space-y-5">
    {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {clinics.length === 0 ? <div className="rounded-2xl border border-dashed border-[#ddd8cd] bg-white p-6 text-sm text-muted-foreground">Belum ada clinic yang ditugaskan ke akun ini. Pastikan Anda masuk dengan akun Google yang menerima undangan.</div> : <div className="grid gap-3">{clinics.map((clinic) => <article className="rounded-2xl border border-[#e8e2d8] bg-white p-4 shadow-sm dark:border-border dark:bg-card" key={clinic.id}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${clinic.status === "cancelled" ? "bg-red-50 text-red-700" : clinic.status === "completed" ? "bg-stone-100 text-stone-700" : "bg-emerald-50 text-emerald-800"}`}>{clinic.status === "cancelled" ? "Dibatalkan" : clinic.status === "completed" ? "Selesai" : "Berjalan / akan datang"}</span><h2 className="mt-2 text-lg font-black">{clinic.title}</h2><p className="mt-1 text-sm text-muted-foreground"><CalendarDays className="mr-1 inline" size={15} />{formatDate(clinic.starts_at)}</p><p className="mt-1 text-sm text-muted-foreground"><MapPin className="mr-1 inline" size={15} />{clinic.location}</p><p className="mt-1 text-xs text-muted-foreground"><UsersRound className="mr-1 inline" size={14} />{clinic.registered_count} peserta · {clinic.waitlisted_count} daftar tunggu</p></div><button className="min-h-11 rounded-xl bg-[#204b35] px-4 text-sm font-bold text-white pba-uiverse-btn" disabled={clinic.status === "cancelled"} onClick={() => void openClinic(clinic)} type="button">Buka daftar Rider</button></div>
    </article>)}</div>}

    {selected && <section className="space-y-3 rounded-2xl border border-[#e8e2d8] bg-[#f4f1e9] p-4 dark:border-border dark:bg-muted/30">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-black">Peserta · {selected.title}</h2><p className="text-sm text-muted-foreground">Tandai kehadiran dan isi evaluasi untuk setiap Rider terdaftar.</p></div><div className="flex items-center gap-3"><button className="text-sm font-semibold underline disabled:opacity-50" disabled={loading || !assessmentTemplate} onClick={() => setAssessmentClinicId((current) => current === selected.id ? null : selected.id)} type="button">{assessmentTemplate?.editable ? "Atur materi & indikator" : "Lihat materi & indikator"}</button><button className="text-sm font-semibold underline" onClick={() => { setSelected(null); setAssessmentClinicId(null); }} type="button">Tutup</button></div></div>
      {assessmentClinicId === selected.id && <CoachingClinicAssessmentSetup clinicId={selected.id} onClose={() => setAssessmentClinicId(null)} onSaved={() => openClinic(selected)} />}
      {loading ? <p className="text-sm">Memuat peserta…</p> : roster.length === 0 ? <p className="rounded-xl bg-white p-4 text-sm text-muted-foreground">Belum ada peserta terdaftar.</p> : roster.map((entry) => <article className="space-y-4 rounded-xl border border-[#e8e2d8] bg-white p-4 dark:border-border dark:bg-card" key={entry.registration_id}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-extrabold">{entry.child_name}{entry.child_age === null ? "" : ` · ${entry.child_age} tahun`}</h3><p className="text-xs text-muted-foreground">Data kesehatan dan tanggal lahir lengkap tidak ditampilkan.</p></div><div className="flex gap-2"><button aria-pressed={entry.attendance_status === "present"} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${entry.attendance_status === "present" ? "bg-emerald-100 text-emerald-900" : "border"} pba-uiverse-btn pba-uiverse-btn-sm`} disabled={busy} onClick={() => void setAttendance(entry, "present")} type="button">Hadir</button><button aria-pressed={entry.attendance_status === "absent"} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${entry.attendance_status === "absent" ? "bg-amber-100 text-amber-900" : "border"} pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger`} disabled={busy} onClick={() => void setAttendance(entry, "absent")} type="button">Tidak hadir</button></div></div>
        <CoachingClinicIndicatorEvaluations registrationId={entry.registration_id} materials={assessmentTemplate?.materials ?? []} results={assessmentResults} busy={busy} onSave={(indicatorId, levelIndex, note) => saveIndicator(entry, indicatorId, levelIndex, note)} />
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void saveReport(event, entry)}>
          <label className="space-y-1 text-xs font-bold sm:col-span-2">Ringkasan coach *<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.summary ?? ""} maxLength={3000} name="summary" required /></label>
          <label className="space-y-1 text-xs font-bold">Kekuatan<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.strengths ?? ""} maxLength={2000} name="strengths" /></label>
          <label className="space-y-1 text-xs font-bold">Fokus latihan berikutnya<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.focus_areas ?? ""} maxLength={2000} name="focus_areas" /></label>
          <label className="space-y-1 text-xs font-bold sm:col-span-2">Latihan yang disarankan di rumah<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.home_practice ?? ""} maxLength={2000} name="home_practice" /></label>
          <div className="sm:col-span-2"><button className="min-h-11 rounded-xl bg-[#204b35] px-4 text-sm font-bold text-white disabled:opacity-50 pba-uiverse-btn" disabled={busy} type="submit">Simpan laporan</button></div>
        </form>
      </article>)}
    </section>}
    <p className="text-xs text-muted-foreground">Akses coach tamu hanya mencakup daftar dan laporan clinic yang ditugaskan. Anda tidak mendapat akses ke data komunitas, iuran, data kesehatan, atau clinic lain.</p>
  </div>;
}
