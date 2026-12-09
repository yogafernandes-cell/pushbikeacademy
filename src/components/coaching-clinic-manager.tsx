"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Copy, UsersRound } from "lucide-react";
import { activateCoachingClinicGuestAccess, createCoachingClinic, sendCoachingClinicGuestInvite } from "@/app/actions/coaching-clinics";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { CoachingClinicAssessmentSetup } from "@/components/coaching-clinic-assessment-setup";
import { CoachingClinicIndicatorEvaluations } from "@/components/coaching-clinic-indicator-evaluations";
import { createClient } from "@/lib/supabase/client";
import type { ClinicAssessmentResult, ClinicAssessmentTemplate } from "@/lib/coaching-clinic-assessment";

type Clinic = {
  id: string;
  title: string;
  location: string;
  starts_at: string;
  registration_deadline: string | null;
  capacity: number | null;
  status: string;
  registered_count: number;
  waitlisted_count: number;
  guest_coaches: string[];
};

type RosterEntry = {
  registration_id: string;
  child_name: string;
  child_age: number | null;
  registration_status: "registered" | "waitlisted";
  attendance_status: "present" | "absent" | null;
  summary: string | null;
  strengths: string | null;
  focus_areas: string | null;
  home_practice: string | null;
};

type GuestCoachAccess = {
  guest_coach_id: string;
  full_name: string;
  email: string | null;
  assigned_user_id: string | null;
  access_activated_at: string | null;
  access_revoked_at: string | null;
};

const inputClass = "min-h-11 w-full rounded-xl border border-[#ddd8cd] bg-[#fbfaf7] px-3 text-sm text-[#17211e] outline-none focus:border-[#254a37] dark:border-border dark:bg-background dark:text-foreground";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

export function CoachingClinicManager({
  communityId,
  clinics,
}: {
  communityId: string;
  clinics: Clinic[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [location, setLocation] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [deadline, setDeadline] = useState("");
  const [capacity, setCapacity] = useState("");
  const [coachName, setCoachName] = useState("");
  const [coachEmails, setCoachEmails] = useState("");
  const [coachExpertise, setCoachExpertise] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [assessmentClinicId, setAssessmentClinicId] = useState<string | null>(null);
  const [assessmentTemplate, setAssessmentTemplate] = useState<ClinicAssessmentTemplate | null>(null);
  const [assessmentResults, setAssessmentResults] = useState<ClinicAssessmentResult[]>([]);
  const [guestClinicId, setGuestClinicId] = useState<string | null>(null);
  const [guestCoaches, setGuestCoaches] = useState<GuestCoachAccess[]>([]);

  async function createClinic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    const names = coachName.split("\n").map((name) => name.trim());
    const emails = coachEmails.split("\n").map((email) => email.trim());
    const coaches = names.flatMap((full_name, index) => full_name ? [{
      full_name,
      email: emails[index] ?? "",
      expertise: coachExpertise.trim(),
    }] : []);
    const result = await createCoachingClinic({
      communityId,
      title: title.trim(),
      details: details.trim(),
      location: location.trim(),
      startsAt: new Date(startsAt).toISOString(),
      registrationDeadline: deadline ? new Date(deadline).toISOString() : null,
      capacity: capacity ? Number(capacity) : null,
      guestCoaches: coaches,
    });
    setSaving(false);
    if (!result.ok || !result.clinicId) {
      setError(result.message);
      notifyActionFeedback({ kind: "error", message: result.message });
      return;
    }
    setTitle(""); setDetails(""); setLocation(""); setStartsAt(""); setDeadline("");
    setCapacity(""); setCoachName(""); setCoachEmails(""); setCoachExpertise("");
    setMessage(result.message);
    notifyActionFeedback({
      kind: result.emailDelivery === "partial" ? "info" : "success",
      title: result.emailDelivery === "partial" ? "Clinic dibuat, email belum lengkap" : undefined,
      message: result.message,
    });
    setGuestClinicId(result.clinicId);
    await loadGuestCoaches(result.clinicId);
    router.refresh();
  }

  async function loadGuestCoaches(clinicId: string) {
    setGuestClinicId(clinicId); setBusy(true); setError("");
    const { data, error: loadError } = await createClient().rpc("get_coaching_clinic_guest_invites", { p_clinic_id: clinicId });
    setBusy(false);
    if (loadError) { setError("Akses coach tamu belum dapat dimuat."); setGuestCoaches([]); return; }
    setGuestCoaches((data ?? []) as GuestCoachAccess[]);
  }

  async function reactivateGuestCoach(clinicId: string, coach: GuestCoachAccess) {
    setBusy(true); setError(""); setMessage("");
    const result = await activateCoachingClinicGuestAccess(communityId, clinicId, coach.guest_coach_id);
    setBusy(false);
    if (!result.ok) { setError(result.message); notifyActionFeedback({ kind: "error", message: result.message }); return; }
    setMessage(result.message);
    notifyActionFeedback({ kind: "success", message: result.message });
    await loadGuestCoaches(clinicId);
  }

  async function sendGuestCoachInvite(clinicId: string, coach: GuestCoachAccess) {
    setBusy(true); setError(""); setMessage("");
    const result = await sendCoachingClinicGuestInvite(communityId, clinicId, coach.guest_coach_id);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      notifyActionFeedback({ kind: "error", message: result.message });
      return;
    }
    setMessage(result.message);
    notifyActionFeedback({ kind: "success", message: result.message });
  }

  async function copyGuestCoachLink(clinicId: string, coach: GuestCoachAccess) {
    if (!coach.email) return;
    const clinic = clinics.find((item) => item.id === clinicId);
    const link = `${window.location.origin}/coach/clinics`;
    const invitation = `Halo ${coach.full_name}, Anda diundang menjadi coach tamu${clinic ? ` di ${clinic.title}` : ""}. Buka ${link} lalu masuk dengan Google menggunakan akun ${coach.email}. Akses hanya berlaku untuk Coaching Clinic yang ditugaskan.`;
    try {
      await navigator.clipboard.writeText(invitation);
      setMessage(`Teks undangan untuk ${coach.full_name} disalin. Bagikan melalui WhatsApp atau pesan pribadi.`);
      notifyActionFeedback({ kind: "success", title: "Teks undangan disalin", message: `Undangan untuk ${coach.full_name} siap dibagikan.` });
      setError("");
    } catch {
      setError("Teks undangan tidak dapat disalin otomatis. Coba lagi dari browser yang mengizinkan akses clipboard.");
      notifyActionFeedback({ kind: "error", message: "Teks undangan tidak dapat disalin otomatis. Coba lagi dari browser yang mengizinkan akses clipboard." });
    }
  }

  async function revokeGuestCoach(clinicId: string, coach: GuestCoachAccess) {
    setBusy(true); setError(""); setMessage("");
    const { error: revokeError } = await createClient().rpc("revoke_coaching_clinic_guest_access", {
      p_clinic_id: clinicId, p_guest_coach_id: coach.guest_coach_id,
    });
    setBusy(false);
    if (revokeError) { setError("Akses coach belum berhasil dicabut."); notifyActionFeedback({ kind: "error", message: "Akses coach belum berhasil dicabut." }); return; }
    setMessage(`Akses ${coach.full_name} ke clinic ini dicabut.`);
    notifyActionFeedback({ kind: "success", message: `Akses ${coach.full_name} ke clinic ini dicabut.` });
    await loadGuestCoaches(clinicId);
  }

  async function openRoster(clinicId: string) {
    setSelectedClinicId(clinicId); setBusy(true); setError("");
    const client = createClient();
    const [rosterResult, templateResult, assessmentResult] = await Promise.all([
      client.rpc("get_coaching_clinic_roster", { p_clinic_id: clinicId }),
      client.rpc("get_coaching_clinic_assessment_template", { p_clinic_id: clinicId }),
      client.rpc("get_coaching_clinic_assessment_results", { p_clinic_id: clinicId }),
    ]);
    setBusy(false);
    if (rosterResult.error) { setError("Daftar peserta belum dapat dimuat."); setRoster([]); return; }
    setRoster((rosterResult.data ?? []) as RosterEntry[]);
    setAssessmentTemplate(templateResult.error ? null : templateResult.data as ClinicAssessmentTemplate);
    setAssessmentResults(assessmentResult.error ? [] : (assessmentResult.data ?? []) as ClinicAssessmentResult[]);
    if (templateResult.error || assessmentResult.error) setError("Peserta termuat, tetapi materi atau nilai indikator belum dapat dimuat.");
  }

  async function updateAttendance(entry: RosterEntry, status: "present" | "absent") {
    if (!selectedClinicId) return;
    setBusy(true); setError("");
    const { error: updateError } = await createClient().rpc("set_coaching_clinic_attendance", {
      p_clinic_id: selectedClinicId,
      p_registration_id: entry.registration_id,
      p_attendance_status: status,
    });
    setBusy(false);
    if (updateError) { setError("Kehadiran belum tersimpan."); notifyActionFeedback({ kind: "error", message: "Kehadiran belum tersimpan." }); return; }
    notifyActionFeedback({ kind: "success", message: `Kehadiran ${entry.child_name} berhasil dicatat.` });
    await openRoster(selectedClinicId);
  }

  async function saveResult(event: FormEvent<HTMLFormElement>, entry: RosterEntry) {
    event.preventDefault();
    if (!selectedClinicId) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    const { error: saveError } = await createClient().rpc("save_coaching_clinic_result", {
      p_clinic_id: selectedClinicId,
      p_registration_id: entry.registration_id,
      p_summary: String(form.get("summary") ?? "").trim(),
      p_strengths: String(form.get("strengths") ?? "").trim(),
      p_focus_areas: String(form.get("focus_areas") ?? "").trim(),
      p_home_practice: String(form.get("home_practice") ?? "").trim(),
    });
    setBusy(false);
    if (saveError) { setError("Laporan belum tersimpan. Pastikan ringkasan sudah diisi."); notifyActionFeedback({ kind: "error", message: "Laporan belum tersimpan. Pastikan ringkasan sudah diisi." }); return; }
    setMessage(`Laporan ${entry.child_name} berhasil disimpan.`);
    notifyActionFeedback({ kind: "success", message: `Laporan ${entry.child_name} berhasil disimpan.` });
    await openRoster(selectedClinicId);
  }

  async function saveIndicatorResult(entry: RosterEntry, indicatorId: string, levelIndex: number, note: string) {
    if (!selectedClinicId) return;
    setBusy(true); setError("");
    const { error: saveError } = await createClient().rpc("save_coaching_clinic_indicator_result", {
      p_clinic_id: selectedClinicId,
      p_registration_id: entry.registration_id,
      p_indicator_id: indicatorId,
      p_level_index: levelIndex,
      p_note: note.trim(),
    });
    setBusy(false);
    if (saveError) {
      const message = "Nilai indikator belum tersimpan. Pastikan Rider terdaftar dan rubrik klinik masih aktif.";
      setError(message); notifyActionFeedback({ kind: "error", message }); return;
    }
    const message = `Nilai indikator untuk ${entry.child_name} berhasil disimpan.`;
    notifyActionFeedback({ kind: "success", message });
    await openRoster(selectedClinicId);
  }

  async function changeClinicStatus(clinic: Clinic, status: "cancelled" | "completed") {
    setBusy(true); setError("");
    const { error: statusError } = await createClient().rpc("set_coaching_clinic_status", {
      p_clinic_id: clinic.id, p_status: status,
    });
    setBusy(false);
    if (statusError) { setError("Status klinik belum berhasil diperbarui."); notifyActionFeedback({ kind: "error", message: "Status klinik belum berhasil diperbarui." }); return; }
    setMessage(status === "cancelled" ? "Klinik dibatalkan." : "Klinik ditandai selesai.");
    notifyActionFeedback({ kind: "success", message: status === "cancelled" ? "Klinik dibatalkan." : "Klinik ditandai selesai." });
    router.refresh();
  }

  async function copyLink(clinicId: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/clinics/${clinicId}`);
      setMessage("Tautan pendaftaran disalin."); setError("");
      notifyActionFeedback({ kind: "success", message: "Tautan pendaftaran disalin." });
    } catch {
      setError("Tautan tidak dapat disalin otomatis. Salin dari bilah alamat halaman pendaftaran.");
      notifyActionFeedback({ kind: "error", message: "Tautan tidak dapat disalin otomatis. Salin dari bilah alamat halaman pendaftaran." });
    }
  }

  return (
    <div className="space-y-6">
      {(message || error) && <p role={error ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}

      <section className="rounded-2xl border border-[#e8e2d8] bg-white p-4 shadow-sm dark:border-border dark:bg-card sm:p-6">
        <h2 className="text-lg font-black">Buat Coaching Clinic</h2>
        <p className="mt-1 text-sm text-muted-foreground">Atur sesi dan daftarkan coach tamu dengan email Google-nya. Sistem mengirim undangan ke email coach; tautan pendaftaran dibagikan kepada wali.</p>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createClinic}>
          <label className="space-y-1 text-sm font-semibold">Nama klinik<input className={inputClass} maxLength={120} minLength={3} onChange={(e) => setTitle(e.target.value)} required value={title} /></label>
          <label className="space-y-1 text-sm font-semibold">Lokasi<input className={inputClass} maxLength={240} minLength={2} onChange={(e) => setLocation(e.target.value)} required value={location} /></label>
          <label className="space-y-1 text-sm font-semibold">Waktu mulai<input className={inputClass} min={new Date().toISOString().slice(0, 16)} onChange={(e) => setStartsAt(e.target.value)} required type="datetime-local" value={startsAt} /></label>
          <label className="space-y-1 text-sm font-semibold">Batas pendaftaran (opsional)<input className={inputClass} onChange={(e) => setDeadline(e.target.value)} type="datetime-local" value={deadline} /></label>
          <label className="space-y-1 text-sm font-semibold">Kapasitas Rider (opsional)<input className={inputClass} max={500} min={1} onChange={(e) => setCapacity(e.target.value)} placeholder="Kosongkan jika tanpa batas" type="number" value={capacity} /></label>
          <label className="space-y-1 text-sm font-semibold">Nama coach tamu <span className="font-normal text-muted-foreground">(satu nama per baris)</span><textarea className={`${inputClass} min-h-24 py-2`} maxLength={1200} onChange={(e) => setCoachName(e.target.value)} placeholder="Coach tamu" value={coachName} /></label>
          <label className="space-y-1 text-sm font-semibold">Email Google coach <span className="font-normal text-muted-foreground">(satu email per nama, urutannya sama)</span><textarea className={`${inputClass} min-h-24 py-2`} maxLength={2400} onChange={(e) => setCoachEmails(e.target.value)} placeholder="coach@gmail.com" value={coachEmails} /></label>
          <label className="space-y-1 text-sm font-semibold sm:col-span-2">Keahlian coach tamu (berlaku untuk nama di atas)<input className={inputClass} maxLength={160} onChange={(e) => setCoachExpertise(e.target.value)} placeholder="Contoh: teknik start dan cornering" value={coachExpertise} /></label>
          <label className="space-y-1 text-sm font-semibold sm:col-span-2">Keterangan<textarea className={`${inputClass} min-h-24 py-2`} maxLength={5000} onChange={(e) => setDetails(e.target.value)} placeholder="Agenda dan informasi untuk wali" value={details} /></label>
          <div className="sm:col-span-2"><button className="min-h-11 rounded-xl bg-[#204b35] px-5 text-sm font-bold text-white disabled:opacity-50 pba-uiverse-btn" disabled={saving} type="submit">{saving ? "Menyimpan…" : "Buat dan terbitkan klinik"}</button></div>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-end justify-between"><div><h2 className="text-lg font-black">Klinik yang diselenggarakan</h2><p className="text-sm text-muted-foreground">Kelola tautan, daftar peserta, kehadiran, dan laporan.</p></div><span className="text-sm text-muted-foreground">{clinics.length} klinik</span></div>
        {clinics.length === 0 ? <p className="rounded-2xl border border-dashed border-[#ddd8cd] bg-white p-5 text-sm text-muted-foreground">Belum ada Coaching Clinic.</p> : clinics.map((clinic) => (
          <article className="rounded-2xl border border-[#e8e2d8] bg-white p-4 shadow-sm dark:border-border dark:bg-card" key={clinic.id}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-black">{clinic.title}</h3><span className="rounded-full bg-[#eef4ec] px-2.5 py-1 text-xs font-bold text-[#315b3c]">{clinic.status === "published" ? "Pendaftaran dibuka" : clinic.status === "cancelled" ? "Dibatalkan" : "Selesai"}</span></div><p className="mt-1 text-sm text-muted-foreground"><CalendarDays className="mr-1 inline" size={15} />{formatDate(clinic.starts_at)} · {clinic.location}</p><p className="mt-1 text-sm text-muted-foreground"><UsersRound className="mr-1 inline" size={15} />{clinic.registered_count} terdaftar · {clinic.waitlisted_count} daftar tunggu{clinic.capacity ? ` · kapasitas ${clinic.capacity}` : ""}</p>{clinic.guest_coaches.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Coach tamu: {clinic.guest_coaches.join(", ")}</p>}</div>
              <div className="flex flex-wrap gap-2"><button className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e8e2d8] px-3 text-sm font-bold pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => void copyLink(clinic.id)} type="button"><Copy size={15} />Salin tautan</button><button className="min-h-10 rounded-xl border border-[#e8e2d8] px-3 text-sm font-bold disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={clinic.status === "cancelled"} onClick={() => setAssessmentClinicId(clinic.id)} type="button">Materi & indikator</button><button className="min-h-10 rounded-xl border border-[#e8e2d8] px-3 text-sm font-bold pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => void loadGuestCoaches(clinic.id)} type="button">Coach & akses</button><button className="min-h-10 rounded-xl bg-[#204b35] px-3 text-sm font-bold text-white pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => void openRoster(clinic.id)} type="button">Kelola peserta</button></div>
            </div>
            {clinic.status === "published" && <div className="mt-3 flex gap-2 border-t border-[#eee9e0] pt-3"><button className="min-h-9 rounded-lg border px-3 text-xs font-semibold pba-uiverse-btn pba-uiverse-btn-sm" disabled={busy} onClick={() => void changeClinicStatus(clinic, "completed")} type="button">Tandai selesai</button><button className="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={busy} onClick={() => void changeClinicStatus(clinic, "cancelled")} type="button">Batalkan klinik</button></div>}
          </article>
        ))}
      </section>

      {assessmentClinicId && <CoachingClinicAssessmentSetup clinicId={assessmentClinicId} onClose={() => setAssessmentClinicId(null)} />}

      {guestClinicId && <section className="space-y-3 rounded-2xl border border-[#e8e2d8] bg-[#f4f1e9] p-4 dark:border-border dark:bg-muted/30">
        <div className="flex items-center justify-between"><div><h2 className="text-lg font-black">Akses coach tamu</h2><p className="text-sm text-muted-foreground">Akses hanya berlaku untuk clinic yang ditugaskan.</p></div><button className="text-sm font-semibold underline" onClick={() => setGuestClinicId(null)} type="button">Tutup</button></div>
        {busy && guestCoaches.length === 0 ? <p className="text-sm">Memuat coach…</p> : guestCoaches.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada coach tamu.</p> : guestCoaches.map((coach) => <article className="flex flex-col gap-3 rounded-xl border border-[#e8e2d8] bg-white p-4 dark:border-border dark:bg-card sm:flex-row sm:items-center sm:justify-between" key={coach.guest_coach_id}>
          <div><h3 className="font-bold">{coach.full_name}</h3><p className="text-sm text-muted-foreground">{coach.email ?? "Email Google belum dicatat"}</p><p className="mt-1 text-xs font-semibold">{coach.access_revoked_at ? "Akses dicabut" : coach.access_activated_at ? "Akses aktif" : "Menunggu coach masuk dengan Google"}</p></div>
          <div className="flex flex-wrap gap-2"><button className="min-h-10 rounded-lg bg-[#204b35] px-3 text-xs font-bold text-white disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={busy || !coach.email || Boolean(coach.access_revoked_at)} onClick={() => void sendGuestCoachInvite(guestClinicId, coach)} type="button">Kirim email undangan</button><button className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d9ded8] px-3 text-xs font-bold disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={busy || !coach.email} onClick={() => void copyGuestCoachLink(guestClinicId, coach)} type="button"><Copy size={14} />Salin teks undangan</button>{coach.access_revoked_at ? <button className="min-h-10 rounded-lg bg-[#204b35] px-3 text-xs font-bold text-white disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={busy} onClick={() => void reactivateGuestCoach(guestClinicId, coach)} type="button">Aktifkan kembali</button> : <button className="min-h-10 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700 disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={busy} onClick={() => void revokeGuestCoach(guestClinicId, coach)} type="button">Cabut akses</button>}</div>
        </article>)}
      </section>}

      {selectedClinicId && <section className="space-y-3 rounded-2xl border border-[#e8e2d8] bg-[#f4f1e9] p-4 dark:border-border dark:bg-muted/30">
        <div className="flex items-center justify-between"><h2 className="text-lg font-black">Daftar Rider & laporan</h2><button className="text-sm font-semibold underline" onClick={() => setSelectedClinicId(null)} type="button">Tutup</button></div>
        {busy && roster.length === 0 ? <p className="text-sm">Memuat peserta…</p> : roster.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada Rider yang mendaftar.</p> : roster.map((entry) => <RosterCard assessmentMaterials={assessmentTemplate?.materials ?? []} assessmentResults={assessmentResults} busy={busy} entry={entry} key={entry.registration_id} onAttendance={updateAttendance} onSave={saveResult} onSaveIndicator={(indicatorId, levelIndex, note) => saveIndicatorResult(entry, indicatorId, levelIndex, note)} />)}
      </section>}
    </div>
  );
}

function RosterCard({
  entry, busy, assessmentMaterials, assessmentResults, onAttendance, onSave, onSaveIndicator,
}: {
  entry: RosterEntry;
  busy: boolean;
  assessmentMaterials: ClinicAssessmentTemplate["materials"];
  assessmentResults: ClinicAssessmentResult[];
  onAttendance: (entry: RosterEntry, status: "present" | "absent") => void;
  onSave: (event: FormEvent<HTMLFormElement>, entry: RosterEntry) => void;
  onSaveIndicator: (indicatorId: string, levelIndex: number, note: string) => Promise<void>;
}) {
  return <article className="rounded-xl border border-[#e8e2d8] bg-white p-4 dark:border-border dark:bg-card">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-extrabold">{entry.child_name}{entry.child_age === null ? "" : ` · ${entry.child_age} thn`}</h3><p className="text-xs text-muted-foreground">{entry.registration_status === "registered" ? "Peserta terdaftar" : "Daftar tunggu"}</p></div>
      {entry.registration_status === "registered" && <div className="flex gap-2"><button className={`min-h-9 rounded-lg px-3 text-xs font-bold ${entry.attendance_status === "present" ? "bg-emerald-100 text-emerald-900" : "border"} pba-uiverse-btn pba-uiverse-btn-sm`} disabled={busy} onClick={() => onAttendance(entry, "present")} type="button">Hadir</button><button className={`min-h-9 rounded-lg px-3 text-xs font-bold ${entry.attendance_status === "absent" ? "bg-amber-100 text-amber-900" : "border"} pba-uiverse-btn pba-uiverse-btn-sm`} disabled={busy} onClick={() => onAttendance(entry, "absent")} type="button">Tidak hadir</button></div>}
    </div>
    {entry.registration_status === "registered" && <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => onSave(event, entry)}>
      <label className="space-y-1 text-xs font-bold sm:col-span-2">Ringkasan coach *<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.summary ?? ""} maxLength={3000} name="summary" required /></label>
      <label className="space-y-1 text-xs font-bold">Kekuatan<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.strengths ?? ""} maxLength={2000} name="strengths" /></label>
      <label className="space-y-1 text-xs font-bold">Fokus latihan berikutnya<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.focus_areas ?? ""} maxLength={2000} name="focus_areas" /></label>
      <label className="space-y-1 text-xs font-bold sm:col-span-2">Latihan yang disarankan di rumah<textarea className={`${inputClass} min-h-20 py-2`} defaultValue={entry.home_practice ?? ""} maxLength={2000} name="home_practice" /></label>
      <div className="sm:col-span-2"><button className="min-h-10 rounded-xl bg-[#204b35] px-4 text-sm font-bold text-white disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={busy} type="submit">Simpan laporan</button></div>
    </form>}
    {entry.registration_status === "registered" && <CoachingClinicIndicatorEvaluations registrationId={entry.registration_id} materials={assessmentMaterials} results={assessmentResults} busy={busy} onSave={onSaveIndicator} />}
  </article>;
}
