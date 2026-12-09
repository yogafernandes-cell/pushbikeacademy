"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type RaceEventItem = {
  id: string;
  title: string;
  eventDate: string;
  location: string;
  categoryInfo: string;
  registrationUrl: string;
  notes: string;
};

export function RaceEventsManager({
  communityId,
  events,
  canWrite,
  userId,
}: {
  communityId: string;
  events: RaceEventItem[];
  canWrite: boolean;
  userId: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [location, setLocation] = useState("");
  const [categoryInfo, setCategoryInfo] = useState("");
  const [registrationUrl, setRegistrationUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!title.trim() || !eventDate) {
      setError("Nama lomba dan tanggal wajib diisi.");
      notifyActionFeedback({ kind: "error", message: "Nama lomba dan tanggal wajib diisi." });
      return;
    }

    setIsSaving(true);
    try {
      const { error: insertErr } = await createClient()
        .from("race_events")
        .insert({
          community_id: communityId,
          title: title.trim(),
          event_date: eventDate,
          location: location.trim(),
          category_info: categoryInfo.trim(),
          registration_url: registrationUrl.trim(),
          notes: notes.trim(),
          created_by: userId,
        });
      if (insertErr) {
        setError("Agenda lomba belum berhasil disimpan.");
        notifyActionFeedback({ kind: "error", message: "Agenda lomba belum berhasil disimpan." });
        return;
      }
      setTitle("");
      setEventDate("");
      setLocation("");
      setCategoryInfo("");
      setRegistrationUrl("");
      setNotes("");
      setCreateOpen(false);
      notifyActionFeedback({ kind: "success", message: "Agenda lomba berhasil ditambahkan." });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(item: RaceEventItem) {
    if (!window.confirm(`Hapus agenda lomba "${item.title}"?`)) return;
    setDeletingId(item.id);
    await createClient().from("race_events").delete().eq("community_id", communityId).eq("id", item.id);
    setDeletingId(null);
    router.refresh();
  }

  return (
    <section className="space-y-4 border-b border-border pb-8">
      <div>
        <h2 className="text-lg font-bold">Agenda Lomba Mendatang</h2>
        <p className="text-xs text-muted-foreground">Info lomba yang akan datang otomatis tampil di halaman Progres Orang Tua.</p>
      </div>

      {canWrite && (
        <>
        <button className="min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => setCreateOpen(true)} type="button">
          Tambah agenda lomba
        </button>
        <FormModal open={createOpen} onClose={() => setCreateOpen(false)} title="Tambah agenda lomba" description="Bagikan tanggal dan informasi lomba kepada wali Rider.">
        <form className="p-1" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium">
              Nama Event / Lomba *
              <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" maxLength={120} onChange={(e) => setTitle(e.target.value)} required value={title} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Tanggal *
              <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(e) => setEventDate(e.target.value)} required type="date" value={eventDate} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Lokasi / Kota
              <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" maxLength={120} onChange={(e) => setLocation(e.target.value)} value={location} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Info Kelas / Kategori
              <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" maxLength={120} onChange={(e) => setCategoryInfo(e.target.value)} placeholder="Misal: 2020–2023 Boys/Girls" value={categoryInfo} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Link Pendaftaran EO <span className="font-normal text-muted-foreground">(opsional)</span>
              <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" maxLength={240} onChange={(e) => setRegistrationUrl(e.target.value)} placeholder="https://..." type="url" value={registrationUrl} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Catatan <span className="font-normal text-muted-foreground">(opsional)</span>
              <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" maxLength={200} onChange={(e) => setNotes(e.target.value)} value={notes} />
            </label>
          </div>
          {error && <p className="mt-3 rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive">{error}</p>}
          <button className="mt-4 min-h-10 w-full rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:w-auto pba-uiverse-btn pba-uiverse-btn-sm" disabled={isSaving} type="submit">
            {isSaving ? "Menyimpan…" : "Tambah agenda lomba"}
          </button>
        </form>
        </FormModal>
        </>
      )}

      {events.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Belum ada agenda lomba mendatang.
        </p>
      ) : (
        <div className="space-y-2.5">
          {events.map((ev) => (
            <article className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4" key={ev.id}>
              <div>
                <h3 className="font-semibold">{ev.title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(`${ev.eventDate}T12:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
                  {ev.location && ` · ${ev.location}`}
                  {ev.categoryInfo && ` · ${ev.categoryInfo}`}
                </p>
                {ev.notes && <p className="mt-1 text-xs text-muted-foreground">{ev.notes}</p>}
                {ev.registrationUrl && (
                  <a className="mt-1.5 inline-block text-xs font-medium text-primary underline" href={ev.registrationUrl} rel="noopener noreferrer" target="_blank">
                    Buka link pendaftaran
                  </a>
                )}
              </div>
              {canWrite && (
                <button
                  className="min-h-9 rounded-lg px-3 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
                  disabled={deletingId === ev.id}
                  onClick={() => handleDelete(ev)}
                  type="button"
                >
                  Hapus
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
