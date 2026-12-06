"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type TrainingEvent = {
  id: string;
  title: string;
  details: string;
  startsAt: string;
  location: string;
  cancelledAt: string | null;
};

type TrainingStudent = { id: string; name: string; isActive: boolean };
type RsvpStatus = "attending" | "not_attending";
type AttendanceStatus = "present" | "excused" | "sick" | "absent";
type ParentResponse = {
  trainingId: string;
  studentId: string;
  rsvpStatus: RsvpStatus;
  attendanceStatus: AttendanceStatus | null;
};
type RosterParticipant = {
  trainingId: string;
  studentId: string;
  studentName: string;
  rsvpStatus: RsvpStatus;
  fieldCategory: string | null;
  attendanceStatus: AttendanceStatus | null;
};

const rsvpLabels: Record<RsvpStatus, string> = {
  attending: "Ikut latihan",
  not_attending: "Tidak ikut",
};

const attendanceLabels: Record<AttendanceStatus, string> = {
  present: "Hadir",
  excused: "Izin",
  sick: "Sakit",
  absent: "Tidak hadir",
};

function formatTrainingDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatJakartaInput(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function CommunityTrainingManager({
  communityId,
  events,
  students,
  parentResponses,
  roster,
  isStaff,
  isParent,
  canWrite,
  nowIso,
}: {
  communityId: string;
  events: TrainingEvent[];
  students: TrainingStudent[];
  parentResponses: ParentResponse[];
  roster: RosterParticipant[];
  isStaff: boolean;
  isParent: boolean;
  canWrite: boolean;
  nowIso: string;
}) {
  const router = useRouter();
  const [now, setNow] = useState(Date.parse(nowIso));
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [location, setLocation] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const sortedEvents = useMemo(() => [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [events]);
  const upcomingEvents = sortedEvents.filter((event) => !event.cancelledAt && Date.parse(event.startsAt) > now);
  const historyEvents = sortedEvents
    .filter((event) => event.cancelledAt || Date.parse(event.startsAt) <= now)
    .reverse();
  const responses = useMemo(
    () => new Map(parentResponses.map((item) => [`${item.trainingId}:${item.studentId}`, item])),
    [parentResponses],
  );
  const rosterByEvent = useMemo(() => {
    const grouped = new Map<string, RosterParticipant[]>();
    for (const participant of roster) {
      const rows = grouped.get(participant.trainingId) ?? [];
      rows.push(participant);
      grouped.set(participant.trainingId, rows);
    }
    return grouped;
  }, [roster]);

  async function createTraining(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    const startsAtDate = new Date(`${startsAt}:00+07:00`);
    if (!Number.isFinite(startsAtDate.getTime()) || startsAtDate.getTime() <= Date.now()) {
      setErrorMessage("Pilih tanggal dan waktu latihan yang masih akan datang.");
      return;
    }
    setBusyKey("create");
    const supabase = createClient();
    const { error } = await supabase.from("community_trainings").insert({
      community_id: communityId,
      title: title.trim(),
      details: details.trim(),
      starts_at: startsAtDate.toISOString(),
      location: location.trim(),
    });
    if (error) {
      setErrorMessage("Latihan belum tersimpan. Periksa isian dan akses komunitas, lalu coba lagi.");
      setBusyKey(null);
      return;
    }
    setTitle("");
    setDetails("");
    setStartsAt("");
    setLocation("");
    setNotice("Latihan dibuat. Bagikan undangannya ke grup wali lewat tombol WhatsApp.");
    setBusyKey(null);
    router.refresh();
  }

  async function respond(training: TrainingEvent, student: TrainingStudent, rsvpStatus: RsvpStatus) {
    const key = `${training.id}:${student.id}`;
    setNotice(null);
    setErrorMessage(null);
    setBusyKey(key);
    const supabase = createClient();
    const { error } = await supabase.from("community_training_participants").upsert({
      community_id: communityId,
      training_id: training.id,
      student_id: student.id,
      rsvp_status: rsvpStatus,
    }, { onConflict: "training_id,student_id" });
    if (error) {
      setErrorMessage("Jawaban belum tersimpan. Pastikan latihan belum dimulai dan komunitas masih bisa menerima perubahan.");
      setBusyKey(null);
      return;
    }
    setNotice(`Jawaban untuk ${student.name} tersimpan: ${rsvpLabels[rsvpStatus].toLowerCase()}.`);
    setBusyKey(null);
    router.refresh();
  }

  async function updateParticipant(participant: RosterParticipant, changes: {
    field_category?: string | null;
    attendance_status?: AttendanceStatus | null;
  }) {
    const key = `${participant.trainingId}:${participant.studentId}`;
    setErrorMessage(null);
    setBusyKey(key);
    const supabase = createClient();
    const { error } = await supabase.from("community_training_participants")
      .update(changes)
      .eq("training_id", participant.trainingId)
      .eq("student_id", participant.studentId);
    if (error) {
      setErrorMessage("Perubahan peserta belum tersimpan. Coba ulangi.");
      setBusyKey(null);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(changes, "field_category")) {
      setCategoryDrafts((current) => ({ ...current, [key]: changes.field_category ?? "" }));
    }
    setBusyKey(null);
    router.refresh();
  }

  async function cancelTraining(training: TrainingEvent) {
    if (!window.confirm(`Batalkan latihan “${training.title}”? Data RSVP akan tetap tersimpan.`)) return;
    setErrorMessage(null);
    setBusyKey(training.id);
    const supabase = createClient();
    const { error } = await supabase.from("community_trainings")
      .update({ cancelled_at: new Date().toISOString() })
      .eq("id", training.id)
      .eq("community_id", communityId);
    if (error) setErrorMessage("Latihan belum berhasil dibatalkan. Coba lagi.");
    else setNotice("Latihan dibatalkan. Riwayat dan jawaban wali tetap tersimpan.");
    setBusyKey(null);
    router.refresh();
  }

  function shareToWhatsApp(training: TrainingEvent) {
    const url = `${window.location.origin}/communities/${communityId}/training`;
    const message = [
      `*Undangan ${training.title}*`,
      `Waktu: ${formatTrainingDate(training.startsAt)} WIB`,
      training.location ? `Lokasi: ${training.location}` : "",
      training.details ? `Info: ${training.details}` : "",
      `Silakan konfirmasi keikutsertaan Rider di: ${url}`,
    ].filter(Boolean).join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  function renderParticipantList(training: TrainingEvent) {
    const participants = rosterByEvent.get(training.id) ?? [];
    const attendingCount = participants.filter((participant) => participant.rsvpStatus === "attending").length;
    return (
      <section aria-label={`Daftar peserta ${training.title}`} className="mt-5 border-t border-border pt-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-semibold">Daftar jawaban wali</h3>
            <p className="mt-1 text-xs text-muted-foreground">{attendingCount} Rider ikut · {participants.length - attendingCount} tidak ikut</p>
          </div>
        </div>
        {participants.length > 0 ? (
          <ul className="mt-3 space-y-3">
            {participants.map((participant) => {
              const key = `${participant.trainingId}:${participant.studentId}`;
              const categoryValue = categoryDrafts[key] ?? participant.fieldCategory ?? "";
              const isUpcoming = Date.parse(training.startsAt) > now && !training.cancelledAt;
              const canMarkAttendance = canWrite && participant.rsvpStatus === "attending" && !isUpcoming && !training.cancelledAt;
              return (
                <li className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(8rem,1fr)_minmax(8rem,1fr)_minmax(9rem,1fr)] sm:items-end" key={participant.studentId}>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{participant.studentName}</p>
                    <p className={`mt-1 text-xs ${participant.rsvpStatus === "attending" ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}`}>
                      {rsvpLabels[participant.rsvpStatus]}
                    </p>
                  </div>
                  <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Kategori lapangan
                    <input
                      className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                      disabled={!canWrite || participant.rsvpStatus !== "attending" || Boolean(training.cancelledAt) || busyKey === key}
                      maxLength={80}
                      onBlur={(event) => {
                        const value = event.currentTarget.value.trim() || null;
                        if (value !== participant.fieldCategory) void updateParticipant(participant, { field_category: value });
                      }}
                      onChange={(event) => setCategoryDrafts((current) => ({ ...current, [key]: event.target.value }))}
                      placeholder="Contoh: Pemula"
                      value={categoryValue}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Kehadiran
                    <select
                      className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                      disabled={!canMarkAttendance || busyKey === key}
                      onChange={(event) => void updateParticipant(participant, {
                        attendance_status: event.target.value ? event.target.value as AttendanceStatus : null,
                      })}
                      value={participant.attendanceStatus ?? ""}
                    >
                      <option value="">Belum dicatat</option>
                      {Object.entries(attendanceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Belum ada wali yang mengisi jawaban.</p>
        )}
      </section>
    );
  }

  function renderStaffEvent(training: TrainingEvent, history = false) {
    return (
      <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card sm:p-4" key={training.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{training.title}</h2>
              {training.cancelledAt && <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">Dibatalkan</span>}
              {history && !training.cancelledAt && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">Selesai</span>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{formatTrainingDate(training.startsAt)} WIB</p>
            {training.location && <p className="mt-1 text-sm text-muted-foreground">Lokasi: {training.location}</p>}
            {training.details && <p className="mt-3 whitespace-pre-line text-sm leading-6">{training.details}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {!history && !training.cancelledAt && (
              <button className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted" onClick={() => shareToWhatsApp(training)} type="button">Bagikan ke WhatsApp</button>
            )}
            {canWrite && !history && !training.cancelledAt && (
              <button className="inline-flex min-h-10 items-center rounded-lg border border-destructive/30 px-3 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50" disabled={busyKey === training.id} onClick={() => void cancelTraining(training)} type="button">Batalkan</button>
            )}
          </div>
        </div>
        {renderParticipantList(training)}
      </article>
    );
  }

  function renderParentEvent(training: TrainingEvent, history = false) {
    const canRespond = canWrite && !history && !training.cancelledAt;
    return (
      <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card sm:p-4" key={training.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{training.title}</h2>
              {training.cancelledAt && <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">Dibatalkan</span>}
              {history && !training.cancelledAt && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">Selesai</span>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{formatTrainingDate(training.startsAt)} WIB</p>
            {training.location && <p className="mt-1 text-sm text-muted-foreground">Lokasi: {training.location}</p>}
            {training.details && <p className="mt-3 whitespace-pre-line text-sm leading-6">{training.details}</p>}
          </div>
        </div>
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          {students.map((student) => {
            const key = `${training.id}:${student.id}`;
            const response = responses.get(key);
            const status = response?.rsvpStatus;
            const isBusy = busyKey === key;
            return (
              <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-3 sm:flex-row sm:items-center sm:justify-between" key={student.id}>
                <div>
                  <p className="font-medium">{student.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {status ? `Jawaban: ${rsvpLabels[status]}` : "Belum memberi jawaban"}
                    {response?.attendanceStatus ? ` · Kehadiran: ${attendanceLabels[response.attendanceStatus]}` : ""}
                    {!student.isActive ? " · Rider nonaktif" : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  {(["attending", "not_attending"] as const).map((value) => (
                    <button
                      aria-pressed={status === value}
                      className={`min-h-10 flex-1 rounded-lg border px-3 text-sm font-medium transition sm:flex-none ${status === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}
                      disabled={!canRespond || !student.isActive || isBusy}
                      key={value}
                      onClick={() => void respond(training, student, value)}
                      type="button"
                    >
                      {value === "attending" ? "Ikut" : "Tidak ikut"}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {students.length === 0 && <p className="text-sm text-muted-foreground">Belum ada Rider tertaut ke akun wali ini.</p>}
          {!canRespond && !training.cancelledAt && !history && <p className="text-xs text-muted-foreground">Komunitas sedang baca-saja; jawaban tidak dapat diubah.</p>}
          {history && !training.cancelledAt && <p className="text-xs text-muted-foreground">Latihan sudah dimulai. Jawaban tidak dapat diubah.</p>}
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-4">
      {notice && <p aria-live="polite" className="rounded-xl border border-emerald-300/60 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100">{notice}</p>}
      {errorMessage && <p aria-live="assertive" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}

      {isStaff ? (
        <>
          {canWrite ? (
            <section className="rounded-2xl border border-[#eae4d9] bg-white p-3 dark:border-border dark:bg-card sm:p-4">
              <details>
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl bg-[#f5f2eb] px-3 text-sm font-extrabold dark:bg-muted">
                  <span>Buat jadwal latihan</span><span aria-hidden="true" className="text-lg text-primary">+</span>
                </summary>
                <div className="pt-3">
                  <p className="text-xs text-muted-foreground">Latihan ini bisa diikuti Rider dari berbagai usia. Pembagian kategori dilakukan per sesi.</p>
              <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={createTraining}>
                <label className="grid gap-2 text-sm font-medium">
                  Nama latihan *
                  <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={120} onChange={(event) => setTitle(event.target.value)} required value={title} />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Tanggal dan waktu (WIB) *
                  <input className="h-11 rounded-xl border border-input bg-background px-3" min={formatJakartaInput(nowIso)} onChange={(event) => setStartsAt(event.target.value)} required type="datetime-local" value={startsAt} />
                </label>
                <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                  Lokasi
                  <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={200} onChange={(event) => setLocation(event.target.value)} value={location} />
                </label>
                <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                  Informasi untuk wali
                  <textarea className="min-h-24 rounded-xl border border-input bg-background px-3 py-2" maxLength={2000} onChange={(event) => setDetails(event.target.value)} value={details} />
                </label>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <button className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busyKey === "create"} type="submit">{busyKey === "create" ? "Menyimpan…" : "Buat latihan"}</button>
                  <p className="text-xs text-muted-foreground">Setelah dibuat, bagikan pesan undangan ke grup WhatsApp wali.</p>
                </div>
              </form>
                </div>
              </details>
            </section>
          ) : (
            <p className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">Komunitas sedang baca-saja. Data latihan dan riwayat tetap bisa dilihat.</p>
          )}

          {isParent && (
            <section aria-labelledby="staff-parent-rsvp-heading" className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold" id="staff-parent-rsvp-heading">Jawab undangan untuk Rider saya</h2>
                <p className="mt-1 text-sm text-muted-foreground">Akun ini juga terhubung sebagai wali.</p>
              </div>
              {upcomingEvents.length > 0 ? upcomingEvents.map((event) => renderParentEvent(event)) : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Belum ada undangan latihan mendatang.</p>}
            </section>
          )}

          <section aria-labelledby="upcoming-training-heading" className="space-y-3">
            <div>
              <h2 className="text-xl font-semibold" id="upcoming-training-heading">Latihan mendatang</h2>
              <p className="mt-1 text-sm text-muted-foreground">Peserta yang menjawab ikut dapat dikelompokkan dan dicatat kehadirannya.</p>
            </div>
            {upcomingEvents.length > 0 ? upcomingEvents.map((event) => renderStaffEvent(event)) : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Belum ada latihan mendatang.</p>}
          </section>

          <section aria-labelledby="training-history-heading" className="space-y-3">
            <div>
              <h2 className="text-xl font-semibold" id="training-history-heading">Riwayat latihan</h2>
              <p className="mt-1 text-sm text-muted-foreground">Latihan yang sudah dimulai atau dibatalkan tersimpan di sini.</p>
            </div>
            {historyEvents.length > 0 ? historyEvents.map((event) => renderStaffEvent(event, true)) : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Belum ada riwayat latihan.</p>}
          </section>
        </>
      ) : (
        <>
          {!canWrite && <p className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">Komunitas sedang baca-saja. Jadwal dan jawaban yang tersimpan tetap bisa dilihat.</p>}
          <section aria-labelledby="parent-upcoming-training-heading" className="space-y-3">
            <div>
              <h2 className="text-xl font-semibold" id="parent-upcoming-training-heading">Undangan latihan</h2>
              <p className="mt-1 text-sm text-muted-foreground">Pilih Ikut atau Tidak ikut untuk setiap Rider yang Anda dampingi.</p>
            </div>
            {upcomingEvents.length > 0 ? upcomingEvents.map((event) => renderParentEvent(event)) : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Belum ada undangan latihan mendatang.</p>}
          </section>
          <section aria-labelledby="parent-training-history-heading" className="space-y-3">
            <h2 className="text-xl font-semibold" id="parent-training-history-heading">Riwayat latihan</h2>
            {historyEvents.length > 0 ? historyEvents.map((event) => renderParentEvent(event, true)) : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Belum ada riwayat latihan.</p>}
          </section>
        </>
      )}
    </div>
  );
}
