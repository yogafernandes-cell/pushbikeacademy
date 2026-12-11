"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ExternalLink, Flag, MapPin, PlusCircle, Trophy, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { CommunityTrainingCheckinQr } from "@/components/community-training-checkin-qr";

type TrainingEvent = {
  id: string;
  title: string;
  details: string;
  startsAt: string;
  location: string;
  cancelledAt: string | null;
  coachUserId: string | null;
  coachName: string | null;
};

type TrainingStudent = { id: string; name: string; isActive: boolean };
type CoachOption = { userId: string; fullName: string };
type RsvpStatus = "attending" | "not_attending";
type AttendanceStatus = "present" | "excused" | "sick" | "absent";
type ParentResponse = {
  trainingId: string;
  studentId: string;
  rsvpStatus: RsvpStatus;
  attendanceStatus: AttendanceStatus | null;
  fieldCategory: string | null;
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
  absent: "Alpa",
};

function formatTrainingDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(value));
}

function jakartaDateKey(value: string | number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function jakartaMonthKey(value: string | number) {
  return jakartaDateKey(value).slice(0, 7);
}

function formatTrainingCardDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatTrainingClock(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value)).replace(":", ".");
}

function formatTrainingDayAndTime(value: string) {
  const weekday = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
  }).format(new Date(value));
  return `${weekday}, ${formatTrainingClock(value)}`;
}

function getDisplayedMonths(now: number, events: TrainingEvent[]) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date(now));
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return [0, 1].map((offset) => {
    const date = new Date(Date.UTC(year, month - 1 + offset, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleDateString("id-ID", { month: "long", timeZone: "UTC" }),
      count: events.filter((event) => jakartaMonthKey(event.startsAt) === key).length,
    };
  });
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
  communityLocation,
  coaches,
  currentUserId,
  events,
  students,
  parentResponses,
  roster,
  isStaff,
  canWrite,
  canManageLocation,
  canAssignCoach,
  nowIso,
}: {
  communityId: string;
  communityLocation: string;
  coaches: CoachOption[];
  currentUserId: string;
  events: TrainingEvent[];
  students: TrainingStudent[];
  parentResponses: ParentResponse[];
  roster: RosterParticipant[];
  isStaff: boolean;
  canWrite: boolean;
  canManageLocation: boolean;
  canAssignCoach: boolean;
  nowIso: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTraining, setEditingTraining] = useState<TrainingEvent | null>(null);
  const [now, setNow] = useState(Date.parse(nowIso));
  const [monthOffset, setMonthOffset] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [location, setLocation] = useState("");
  const [selectedCoachUserId, setSelectedCoachUserId] = useState(canAssignCoach ? "" : currentUserId);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const hasActiveCheckin = events.some((event) => {
    const startsAt = Date.parse(event.startsAt);
    return !event.cancelledAt && now >= startsAt && now < startsAt + 2 * 60 * 60 * 1000;
  });
  const hasPendingAutoAbsence = events.some((event) => {
    const absenceDeadline = Date.parse(event.startsAt) + 2 * 60 * 60 * 1000;
    return !event.cancelledAt && now >= absenceDeadline && now < absenceDeadline + 3 * 60 * 1000;
  });
  useEffect(() => {
    if (!(isStaff && hasActiveCheckin) && !hasPendingAutoAbsence) return;
    const timer = window.setInterval(() => router.refresh(), isStaff ? 15_000 : 30_000);
    return () => window.clearInterval(timer);
  }, [hasActiveCheckin, hasPendingAutoAbsence, isStaff, router]);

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
  const displayedMonths = useMemo(() => getDisplayedMonths(now, upcomingEvents), [now, upcomingEvents]);
  const selectedMonth = displayedMonths[monthOffset] ?? displayedMonths[0];
  const eventsInSelectedMonth = upcomingEvents.filter((event) => jakartaMonthKey(event.startsAt) === selectedMonth.key);
  const availableCategories = useMemo(() => {
    const categories = new Set<string>();
    for (const event of eventsInSelectedMonth) {
      const rows = isStaff
        ? rosterByEvent.get(event.id) ?? []
        : parentResponses.filter((response) => response.trainingId === event.id);
      for (const row of rows) {
        if (row.fieldCategory?.trim()) categories.add(row.fieldCategory.trim());
      }
    }
    return [...categories].sort((a, b) => a.localeCompare(b, "id"));
  }, [eventsInSelectedMonth, isStaff, parentResponses, rosterByEvent]);
  const visibleEvents = eventsInSelectedMonth.filter((event) => {
    if (categoryFilter === "all") return true;
    const rows = isStaff
      ? rosterByEvent.get(event.id) ?? []
      : parentResponses.filter((response) => response.trainingId === event.id);
    return rows.some((row) => row.fieldCategory?.trim() === categoryFilter);
  });

  function openCreateModal() {
    setEditingTraining(null);
    setErrorMessage(null);
    setTitle("");
    setDetails("");
    setStartsAt("");
    setLocation("");
    setSelectedCoachUserId(canAssignCoach ? "" : currentUserId);
    setCreateOpen(true);
  }

  function openEditModal(training: TrainingEvent) {
    setEditingTraining(training);
    setErrorMessage(null);
    setTitle(training.title);
    setDetails(training.details);
    setStartsAt(formatJakartaInput(training.startsAt));
    setLocation(training.location);
    setSelectedCoachUserId(training.coachUserId ?? (canAssignCoach ? "" : currentUserId));
    setCreateOpen(true);
  }

  async function saveTraining(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    const coachUserId = canAssignCoach ? selectedCoachUserId : currentUserId;
    if (!coachUserId) {
      setErrorMessage("Pilih Coach penanggung jawab untuk jadwal ini.");
      notifyActionFeedback({ kind: "error", message: "Pilih Coach penanggung jawab untuk jadwal ini." });
      return;
    }
    const startsAtDate = new Date(`${startsAt}:00+07:00`);
    if (!Number.isFinite(startsAtDate.getTime()) || startsAtDate.getTime() <= Date.now()) {
      setErrorMessage("Pilih tanggal dan waktu latihan yang masih akan datang.");
      notifyActionFeedback({ kind: "error", message: "Pilih tanggal dan waktu latihan yang masih akan datang." });
      return;
    }
    setBusyKey(editingTraining ? editingTraining.id : "create");
    const supabase = createClient();
    const payload = {
      title: title.trim(),
      details: details.trim(),
      starts_at: startsAtDate.toISOString(),
      location: location.trim(),
      ...(canAssignCoach ? { coach_user_id: coachUserId } : {}),
    };
    const { error } = editingTraining
      ? await supabase
          .from("community_trainings")
          .update(payload)
          .eq("community_id", communityId)
          .eq("id", editingTraining.id)
      : await supabase.from("community_trainings").insert({
          community_id: communityId,
          coach_user_id: coachUserId,
          title: payload.title,
          details: payload.details,
          starts_at: payload.starts_at,
          location: payload.location,
        });
    if (error) {
      setErrorMessage("Latihan belum tersimpan. Periksa isian dan akses komunitas, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Latihan belum tersimpan. Periksa isian dan akses komunitas, lalu coba lagi." });
      setBusyKey(null);
      return;
    }
    const wasEditing = Boolean(editingTraining);
    setEditingTraining(null);
    setTitle("");
    setDetails("");
    setStartsAt("");
    setLocation("");
    setNotice(
      wasEditing
        ? "Jadwal latihan berhasil diperbarui."
        : "Latihan dibuat. Bagikan undangannya ke grup wali lewat tombol WhatsApp.",
    );
    notifyActionFeedback({
      kind: "success",
      message: wasEditing
        ? "Jadwal latihan berhasil diperbarui."
        : "Jadwal latihan berhasil dibuat. Anda bisa menyalin tautan WhatsApp untuk dibagikan ke wali.",
    });
    setCreateOpen(false);
    setBusyKey(null);
    router.refresh();
  }

  async function assignTrainingCoach(training: TrainingEvent, coachUserId: string) {
    if (!canAssignCoach || !coachUserId || coachUserId === training.coachUserId) return;
    setNotice(null);
    setErrorMessage(null);
    setBusyKey(training.id);
    const supabase = createClient();
    const { error } = await supabase.from("community_trainings")
      .update({ coach_user_id: coachUserId })
      .eq("community_id", communityId)
      .eq("id", training.id);
    if (error) {
      setErrorMessage("Coach belum berhasil ditugaskan. Pastikan Coach masih aktif di komunitas ini.");
    } else {
      setNotice("Coach penanggung jawab jadwal berhasil diubah.");
    }
    setBusyKey(null);
    router.refresh();
  }

  async function respond(training: TrainingEvent, student: TrainingStudent, rsvpStatus: RsvpStatus) {
    const key = `${training.id}:${student.id}`;
    setNotice(null);
    setErrorMessage(null);
    setBusyKey(key);
    const supabase = createClient();
    const { error } = await supabase.rpc("respond_to_community_training", {
      p_training_id: training.id,
      p_student_id: student.id,
      p_rsvp_status: rsvpStatus,
    });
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
    if (!window.confirm(`Batalkan latihan “${training.title}”? Data konfirmasi kehadiran akan tetap tersimpan.`)) return;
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
      training.coachName ? `Coach: ${training.coachName}` : "",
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
              const checkinClosed = now >= Date.parse(training.startsAt) + 2 * 60 * 60 * 1000;
              const attendanceLabel = participant.attendanceStatus
                ? attendanceLabels[participant.attendanceStatus]
                : participant.rsvpStatus === "attending"
                  ? checkinClosed ? "Alpa otomatis diproses" : "Belum scan"
                  : "—";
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
                  <div className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Kehadiran
                    <span className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm ${participant.attendanceStatus === "present" ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" : participant.attendanceStatus === "absent" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>
                      {attendanceLabel}
                    </span>
                  </div>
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
    const participants = rosterByEvent.get(training.id) ?? [];
    const attendingCount = participants.filter((participant) => participant.rsvpStatus === "attending").length;
    const presentCount = participants.filter((participant) => participant.rsvpStatus === "attending" && participant.attendanceStatus === "present").length;
    const absentCount = participants.filter((participant) => participant.rsvpStatus === "attending" && participant.attendanceStatus === "absent").length;
    const pendingScanCount = participants.filter((participant) => participant.rsvpStatus === "attending" && participant.attendanceStatus === null).length;
    const categories = [...new Set(participants.map((participant) => participant.fieldCategory?.trim()).filter((value): value is string => Boolean(value)))];
    const startsAtMs = Date.parse(training.startsAt);
    const isCheckinOpen = !training.cancelledAt && now >= startsAtMs && now < startsAtMs + 2 * 60 * 60 * 1000;
    const startedToday = history && !training.cancelledAt && jakartaDateKey(training.startsAt) === jakartaDateKey(now);
    const EventIcon = training.cancelledAt ? Flag : history ? Trophy : CalendarDays;
    const statusLabel = training.cancelledAt ? "Dibatalkan" : startedToday ? "Berjalan" : history ? "Selesai" : jakartaDateKey(training.startsAt) === jakartaDateKey(now) ? "Hari ini" : "Terjadwal";
    const statusClass = training.cancelledAt
      ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200"
      : startedToday
        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
        : history
          ? "bg-muted text-muted-foreground"
          : jakartaDateKey(training.startsAt) === jakartaDateKey(now)
            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
            : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200";
    return (
      <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card sm:p-4" key={training.id}>
        <div className="flex gap-3">
          <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${training.cancelledAt ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" : "bg-[#e0f2fe] text-[#0c4a6e] dark:bg-sky-950 dark:text-sky-200"}`}>
            <EventIcon aria-hidden="true" size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-bold">{formatTrainingCardDate(training.startsAt)}</h2>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusClass}`}>{statusLabel}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{formatTrainingClock(training.startsAt)} WIB{training.location ? ` · ${training.location}` : " · Lokasi belum diatur"}</p>
            <p className="mt-1 text-sm font-semibold">{training.title}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><UserRound aria-hidden="true" size={13} /> Coach: {training.coachName || (training.coachUserId ? "Coach tidak aktif" : "Belum ditentukan")}</p>
            {training.details && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs leading-5 text-muted-foreground">{training.details}</p>}
            {isCheckinOpen && canWrite && <CommunityTrainingCheckinQr communityId={communityId} startsAt={training.startsAt} trainingId={training.id} />}
            {canAssignCoach && canWrite && !history && !training.cancelledAt && (
              <label className="mt-2 grid gap-1 text-xs font-semibold text-muted-foreground">
                Coach penanggung jawab
                <select
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                  disabled={busyKey === training.id}
                  onChange={(event) => void assignTrainingCoach(training, event.target.value)}
                  value={training.coachUserId ?? ""}
                >
                  <option disabled value="">Pilih Coach</option>
                  {training.coachUserId && !coaches.some((coach) => coach.userId === training.coachUserId) && <option value={training.coachUserId}>Coach tidak aktif</option>}
                  {coaches.map((coach) => <option key={coach.userId} value={coach.userId}>{coach.fullName}</option>)}
                </select>
              </label>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#eee8de] pt-2 dark:border-border">
              <span className="text-xs text-muted-foreground">
                {categories.length > 0 ? `${categories.join(" · ")} · ` : ""}
                {`${attendingCount} konfirmasi ikut · ${presentCount} hadir · ${absentCount} Alpa · ${pendingScanCount} belum scan`}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {!history && !training.cancelledAt && (
                  <button className="text-xs font-bold text-[#af3017] hover:underline dark:text-[#e8593c]" onClick={() => shareToWhatsApp(training)} type="button">Ingatkan</button>
                )}
                {canWrite && !history && !training.cancelledAt && (
                  <>
                    <button
                      className="pba-uiverse-btn pba-uiverse-btn-sm"
                      disabled={busyKey === training.id}
                      onClick={() => openEditModal(training)}
                      type="button"
                    >
                      Ubah
                    </button>
                    <button className="text-xs font-bold text-muted-foreground hover:text-destructive disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={busyKey === training.id} onClick={() => void cancelTraining(training)} type="button">Batalkan</button>
                  </>
                )}
              </div>
            </div>
            <details className="mt-2 border-t border-[#eee8de] pt-2 dark:border-border">
              <summary className="min-h-9 cursor-pointer list-none py-2 text-right text-xs font-bold text-[#af3017] dark:text-[#e8593c]">
                {startedToday ? "Cek Absensi" : `Peserta dan kehadiran (${participants.length})`}
              </summary>
              {renderParticipantList(training)}
            </details>
          </div>
        </div>
      </article>
    );
  }

  function renderParentEvent(training: TrainingEvent, history = false) {
    const canRespond = canWrite && !history && !training.cancelledAt;
    const EventIcon = training.cancelledAt ? Flag : history ? Trophy : CalendarDays;
    return (
      <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card sm:p-4" key={training.id}>
        <div className="flex gap-3">
          <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${training.cancelledAt ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" : "bg-[#e0f2fe] text-[#0c4a6e] dark:bg-sky-950 dark:text-sky-200"}`}><EventIcon aria-hidden="true" size={18} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-bold">{formatTrainingCardDate(training.startsAt)}</h2>
              {training.cancelledAt ? <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">Dibatalkan</span> : history ? <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">Selesai</span> : <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Terjadwal</span>}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{formatTrainingClock(training.startsAt)} WIB{training.location ? ` · ${training.location}` : " · Lokasi belum diatur"}</p>
            <p className="mt-1 text-sm font-semibold">{training.title}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><UserRound aria-hidden="true" size={13} /> Coach: {training.coachName || (training.coachUserId ? "Coach tidak aktif" : "Belum ditentukan")}</p>
            {training.details && <p className="mt-1 whitespace-pre-line text-xs leading-5 text-muted-foreground">{training.details}</p>}
          </div>
        </div>
        <div className="mt-3 space-y-3 border-t border-[#eee8de] pt-3 dark:border-border">
          {students.map((student) => {
            const key = `${training.id}:${student.id}`;
            const response = responses.get(key);
            const status = response?.rsvpStatus;
            const attendanceStatusLabel = response?.attendanceStatus
              ? attendanceLabels[response.attendanceStatus]
              : status === "attending" && now >= Date.parse(training.startsAt)
                ? now < Date.parse(training.startsAt) + 2 * 60 * 60 * 1000
                  ? "Belum scan"
                  : "Alpa otomatis diproses"
                : null;
            const isBusy = busyKey === key;
            return (
              <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-3 sm:flex-row sm:items-center sm:justify-between" key={student.id}>
                <div>
                  <p className="font-medium">{student.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {status ? `Jawaban: ${rsvpLabels[status]}` : "Belum memberi jawaban"}
                    {response?.fieldCategory ? ` · ${response.fieldCategory}` : ""}
                    {attendanceStatusLabel ? ` · Kehadiran: ${attendanceStatusLabel}` : ""}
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

  const nearestTraining = upcomingEvents[0];
  const nearestLocation = nearestTraining?.location || communityLocation;
  const nearestMapUrl = nearestLocation
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nearestLocation)}`
    : null;
  const nearestAttendingCount = nearestTraining
    ? (rosterByEvent.get(nearestTraining.id) ?? []).filter((participant) => participant.rsvpStatus === "attending").length
    : 0;

  return (
    <div className="space-y-4">
      {notice && <p aria-live="polite" className="rounded-xl border border-emerald-300/60 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100">{notice}</p>}
      {errorMessage && !createOpen && <p aria-live="assertive" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
      {!canWrite && (
        <p className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
          Komunitas sedang baca-saja. Jadwal dan jawaban yang tersimpan tetap bisa dilihat.
        </p>
      )}

      <section className="rounded-2xl bg-[#21452f] p-4 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[#f4c66d]">Sesi terdekat</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight">
              {nearestTraining ? formatTrainingDayAndTime(nearestTraining.startsAt) : "Belum ada sesi"}
            </h2>
          </div>
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f4c66d] text-[#352711]">
            <CalendarDays aria-hidden="true" size={19} />
          </span>
        </div>
        {nearestTraining ? (
          <div className="mt-3 border-t border-white/15 pt-3">
            <p className="text-sm font-semibold">{nearestTraining.location || communityLocation || "Lokasi belum diatur"} · {nearestTraining.title}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-white/80"><UserRound aria-hidden="true" size={13} /> Coach: {nearestTraining.coachName || (nearestTraining.coachUserId ? "Coach tidak aktif" : "Belum ditentukan")}</p>
            {nearestTraining.details && <p className="mt-1 line-clamp-2 text-xs leading-5 text-white/75">{nearestTraining.details}</p>}
            {isStaff && <p className="mt-2 text-xs text-white/75">{nearestAttendingCount} Rider konfirmasi ikut</p>}
          </div>
        ) : (
          <p className="mt-3 border-t border-white/15 pt-3 text-xs leading-5 text-white/75">
            {isStaff ? "Buat jadwal latihan agar wali dapat melihat dan menjawab undangannya." : "Jadwal latihan akan muncul di sini setelah komunitas membuat undangan."}
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {isStaff && canWrite ? (
            <button className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]" onClick={openCreateModal} type="button">
              <PlusCircle aria-hidden="true" size={16} /> Buat Jadwal
            </button>
          ) : (
            <a className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]" href="#upcoming-training-list">Lihat Jadwal</a>
          )}
          {canManageLocation ? (
            <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#1f2a23] transition hover:bg-[#f4f1eb]" href={`/communities/${communityId}/settings`}>
              <MapPin aria-hidden="true" size={16} /> Atur Lokasi
            </Link>
          ) : nearestMapUrl ? (
            <a className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#1f2a23] transition hover:bg-[#f4f1eb]" href={nearestMapUrl} rel="noopener noreferrer" target="_blank">
              <MapPin aria-hidden="true" size={16} /> Buka Lokasi <ExternalLink aria-hidden="true" size={14} />
            </a>
          ) : (
            <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/70 px-3 text-sm font-semibold text-[#1f2a23]/65 pba-uiverse-btn pba-uiverse-btn-sm" disabled type="button">
              <MapPin aria-hidden="true" size={16} /> Lokasi belum diatur
            </button>
          )}
        </div>
      </section>

      <nav aria-label="Pilih bulan latihan" className="grid grid-cols-2 gap-1 rounded-xl border border-[#eae4d9] bg-[#f0eee8] p-1 dark:border-border dark:bg-muted">
        {displayedMonths.map((month, index) => (
          <button
            aria-pressed={monthOffset === index}
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-lg px-3 text-sm font-bold transition ${monthOffset === index ? "bg-white text-[#1f2a23] shadow-sm dark:bg-card dark:text-foreground" : "text-muted-foreground hover:bg-white/70 dark:hover:bg-card"}`}
            key={month.key}
            onClick={() => { setMonthOffset(index); setCategoryFilter("all"); }}
            type="button"
          >
            {month.label} <span className="text-xs font-semibold">({month.count})</span>
          </button>
        ))}
      </nav>

      <div aria-label="Filter kategori latihan" className="flex flex-wrap gap-2" role="group">
        <button aria-pressed={categoryFilter === "all"} className={`min-h-10 rounded-full px-4 text-sm font-bold transition ${categoryFilter === "all" ? "bg-[#21452f] text-white" : "border border-[#eae4d9] bg-white text-[#1f2a23] dark:border-border dark:bg-card dark:text-foreground"}`} onClick={() => setCategoryFilter("all")} type="button">Semua</button>
        {availableCategories.map((category) => (
          <button aria-pressed={categoryFilter === category} className={`min-h-10 rounded-full px-4 text-sm font-bold transition ${categoryFilter === category ? "bg-[#21452f] text-white" : "border border-[#eae4d9] bg-white text-[#1f2a23] dark:border-border dark:bg-card dark:text-foreground"}`} key={category} onClick={() => setCategoryFilter(category)} type="button">{category}</button>
        ))}
      </div>

      <section aria-label={`Jadwal latihan ${selectedMonth.label}`} className="space-y-3" id="upcoming-training-list">
        <h2 className="sr-only">Jadwal latihan {selectedMonth.label}</h2>
        {visibleEvents.length > 0 ? visibleEvents.map((event) => isStaff ? renderStaffEvent(event) : renderParentEvent(event)) : (
          <div className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white p-5 dark:border-border dark:bg-card">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0c4a6e] dark:bg-sky-950 dark:text-sky-200"><CalendarDays aria-hidden="true" size={18} /></span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold">Belum ada jadwal {selectedMonth.label}</h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">{isStaff ? "Buat jadwal latihan supaya Rider dan wali dapat bersiap." : "Jadwal latihan komunitas akan ditampilkan di sini."}</p>
              </div>
            </div>
            {isStaff && canWrite && <button className="mt-4 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]" onClick={openCreateModal} type="button">Buat Jadwal</button>}
          </div>
        )}
      </section>

      <section aria-labelledby="training-history-heading" className="space-y-3 pt-2">
        <div>
          <h2 className="text-lg font-bold" id="training-history-heading">Riwayat latihan</h2>
          <p className="mt-1 text-xs text-muted-foreground">Sesi yang sudah dimulai atau dibatalkan tersimpan di sini.</p>
        </div>
        {historyEvents.length > 0 ? historyEvents.map((event) => isStaff ? renderStaffEvent(event, true) : renderParentEvent(event, true)) : (
          <p className="rounded-2xl border border-dashed border-border bg-white p-4 text-sm text-muted-foreground dark:bg-card">Belum ada riwayat latihan.</p>
        )}
      </section>

      {isStaff && canWrite && (
        <FormModal
          open={createOpen}
          onClose={() => {
            setCreateOpen(false);
            setEditingTraining(null);
          }}
          title={editingTraining ? "Ubah jadwal latihan" : "Buat jadwal latihan"}
          description={editingTraining ? "Perbarui detail jadwal latihan mendatang." : "Buat undangan latihan untuk Rider dan wali komunitas."}
        >
          <p className="text-xs text-muted-foreground">Latihan ini terbuka untuk Rider komunitas. Kategori lapangan dapat diatur per peserta setelah wali menjawab.</p>
          {errorMessage && <p aria-live="assertive" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={saveTraining}>
            <label className="grid gap-2 text-sm font-medium">
              Nama latihan *
              <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={120} onChange={(event) => setTitle(event.target.value)} required value={title} />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Tanggal dan waktu (WIB) *
              <input className="h-11 rounded-xl border border-input bg-background px-3" min={formatJakartaInput(nowIso)} onChange={(event) => setStartsAt(event.target.value)} required type="datetime-local" value={startsAt} />
            </label>
            {canAssignCoach ? (
              <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                Coach penanggung jawab *
                <select className="h-11 rounded-xl border border-input bg-background px-3" onChange={(event) => setSelectedCoachUserId(event.target.value)} required value={selectedCoachUserId}>
                  <option disabled value="">Pilih satu Coach komunitas</option>
                  {coaches.map((coach) => <option key={coach.userId} value={coach.userId}>{coach.fullName}</option>)}
                </select>
                {coaches.length === 0 && <span className="text-xs font-normal text-destructive">Belum ada Coach di komunitas. Tambahkan Coach lewat menu Anggota sebelum membuat jadwal.</span>}
              </label>
            ) : (
              <p className="flex min-h-11 items-center gap-2 rounded-xl bg-muted px-3 text-sm sm:col-span-2"><UserRound aria-hidden="true" size={16} /> Coach penanggung jawab: {coaches.find((coach) => coach.userId === currentUserId)?.fullName || "Anda"}</p>
            )}
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">
              Lokasi
              <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={200} onChange={(event) => setLocation(event.target.value)} value={location} />
            </label>
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">
              Informasi untuk wali
              <textarea className="min-h-24 rounded-xl border border-input bg-background px-3 py-2" maxLength={2000} onChange={(event) => setDetails(event.target.value)} value={details} />
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50 pba-uiverse-btn" disabled={busyKey === (editingTraining ? editingTraining.id : "create")} type="submit">
                {busyKey === (editingTraining ? editingTraining.id : "create")
                  ? "Menyimpan…"
                  : editingTraining
                    ? "Simpan perubahan"
                    : "Buat latihan"}
              </button>
              <p className="text-xs text-muted-foreground">Setelah dibuat, undangan dapat dibagikan ke grup WhatsApp wali.</p>
            </div>
          </form>
        </FormModal>
      )}
    </div>
  );
}
