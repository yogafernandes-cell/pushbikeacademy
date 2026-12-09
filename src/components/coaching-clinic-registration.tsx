"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, MapPin, UsersRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type CoachingClinicDetails = {
  id: string;
  host_community_name: string;
  title: string;
  details: string;
  location: string;
  starts_at: string;
  registration_deadline: string | null;
  capacity: number | null;
  status: "published" | "cancelled" | "completed";
  guest_coaches: { full_name: string; expertise: string; bio: string }[];
  my_registrations: { child_id: string; status: "registered" | "waitlisted"; attendance_status: "present" | "absent" | null }[];
};

export type CoachingClinicChild = { id: string; full_name: string; birth_date: string };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

export function CoachingClinicRegistration({ clinic, childProfiles, checkedAt }: { clinic: CoachingClinicDetails; childProfiles: CoachingClinicChild[]; checkedAt: string }) {
  const router = useRouter();
  const [selectedChild, setSelectedChild] = useState("");
  const [busyChildId, setBusyChildId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const currentByChild = new Map(clinic.my_registrations.map((item) => [item.child_id, item]));
  const registrationOpen = clinic.status === "published"
    && Date.parse(clinic.starts_at) > Date.parse(checkedAt)
    && (!clinic.registration_deadline || Date.parse(clinic.registration_deadline) > Date.parse(checkedAt));

  async function register() {
    if (!selectedChild) { const message = "Pilih profil Rider yang akan didaftarkan."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    setBusyChildId(selectedChild); setError(""); setMessage("");
    const { data, error: registerError } = await createClient().rpc("register_rider_for_coaching_clinic", {
      p_clinic_id: clinic.id,
      p_child_id: selectedChild,
    });
    setBusyChildId(null);
    if (registerError) { const message = "Pendaftaran belum berhasil. Pastikan profil anak aktif dan pendaftaran belum ditutup."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    const message = data === "waitlisted" ? "Kapasitas penuh. Rider masuk daftar tunggu." : "Rider berhasil didaftarkan.";
    setMessage(message);
    notifyActionFeedback({ kind: data === "waitlisted" ? "info" : "success", message });
    setSelectedChild("");
    router.refresh();
  }

  async function cancel(childId: string) {
    setBusyChildId(childId); setError(""); setMessage("");
    const { error: cancelError } = await createClient().rpc("cancel_coaching_clinic_registration", {
      p_clinic_id: clinic.id, p_child_id: childId,
    });
    setBusyChildId(null);
    if (cancelError) { const message = "Pembatalan belum berhasil."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    const message = "Pendaftaran dibatalkan. Jika ada tempat kosong, peserta berikutnya dari daftar tunggu dipromosikan.";
    setMessage(message);
    notifyActionFeedback({ kind: "success", message });
    router.refresh();
  }

  return <div className="space-y-5">
    {(message || error) && <p role={error ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}
    <section className="rounded-3xl bg-[#204b35] p-5 text-white shadow-sm sm:p-7">
      <p className="text-xs font-black uppercase tracking-[.15em] text-[#f4c76c]">Coaching Clinic · {clinic.host_community_name}</p>
      <h1 className="mt-2 text-2xl font-black sm:text-3xl">{clinic.title}</h1>
      <div className="mt-4 space-y-2 text-sm text-white/90">
        <p><CalendarDays className="mr-2 inline" size={16} />{formatDate(clinic.starts_at)}</p>
        <p><MapPin className="mr-2 inline" size={16} />{clinic.location}</p>
        {clinic.capacity && <p><UsersRound className="mr-2 inline" size={16} />Kapasitas {clinic.capacity} Rider</p>}
      </div>
      <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-white/90">{clinic.details || "Informasi kegiatan akan disampaikan oleh penyelenggara."}</p>
      {clinic.status !== "published" && <p className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-sm font-bold">{clinic.status === "cancelled" ? "Klinik ini dibatalkan." : "Klinik ini sudah selesai."}</p>}
      {!registrationOpen && clinic.status === "published" && <p className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-sm font-bold">Pendaftaran sudah ditutup.</p>}
    </section>

    <section className="rounded-2xl border border-[#e8e2d8] bg-white p-5 dark:border-border dark:bg-card">
      <h2 className="text-lg font-black">Coach tamu</h2>
      {clinic.guest_coaches.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Coach tamu belum dicantumkan.</p> : <div className="mt-3 grid gap-3 sm:grid-cols-2">{clinic.guest_coaches.map((coach) => <article className="rounded-xl bg-[#f7f5f0] p-4 dark:bg-muted/30" key={`${coach.full_name}-${coach.expertise}`}><h3 className="font-bold">{coach.full_name}</h3>{coach.expertise && <p className="mt-1 text-sm text-muted-foreground">{coach.expertise}</p>}{coach.bio && <p className="mt-2 whitespace-pre-wrap text-sm">{coach.bio}</p>}</article>)}</div>}
    </section>

    <section className="rounded-2xl border border-[#e8e2d8] bg-white p-5 dark:border-border dark:bg-card">
      <h2 className="text-lg font-black">Rider dari akun Anda</h2>
      <p className="mt-1 text-sm text-muted-foreground">Pendaftaran hanya memakai profil anak di akun wali Anda. Hasil klinik tidak mengubah penilaian komunitas asal.</p>
      {clinic.my_registrations.length > 0 && <div className="mt-4 space-y-3">{clinic.my_registrations.map((registration) => {
        const child = childProfiles.find((item) => item.id === registration.child_id);
        if (!child) return null;
        return <div className="flex flex-col gap-3 rounded-xl border border-[#e8e2d8] p-4 sm:flex-row sm:items-center sm:justify-between" key={child.id}>
          <div><p className="font-bold">{child.full_name}</p><p className="text-sm text-muted-foreground">{registration.status === "registered" ? "Terdaftar" : "Daftar tunggu"}{registration.attendance_status ? ` · ${registration.attendance_status === "present" ? "Hadir" : "Tidak hadir"}` : ""}</p></div>
          {registrationOpen && <button className="min-h-10 rounded-xl border border-[#ded8cc] px-4 text-sm font-bold text-red-700 disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={busyChildId === child.id} onClick={() => void cancel(child.id)} type="button">{busyChildId === child.id ? "Memproses…" : "Batalkan"}</button>}
        </div>;
      })}</div>}
      {childProfiles.length === 0 ? <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Belum ada profil anak. Tambahkan profil Rider melalui <Link className="font-bold underline" href="/children">Profil Anak</Link> sebelum mendaftar.</p> : registrationOpen && <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <select aria-label="Pilih profil anak" className="min-h-11 flex-1 rounded-xl border border-[#ddd8cd] bg-[#fbfaf7] px-3 text-sm dark:border-border dark:bg-background" onChange={(event) => setSelectedChild(event.target.value)} value={selectedChild}><option value="">Pilih Rider…</option>{childProfiles.filter((child) => !currentByChild.has(child.id)).map((child) => <option key={child.id} value={child.id}>{child.full_name}</option>)}</select>
        <button className="min-h-11 rounded-xl bg-[#204b35] px-5 text-sm font-bold text-white disabled:opacity-50 pba-uiverse-btn" disabled={!selectedChild || Boolean(busyChildId)} onClick={() => void register()} type="button">{busyChildId ? "Mendaftarkan…" : "Daftarkan Rider"}</button>
      </div>}
    </section>
  </div>;
}
