"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type PlatformAnnouncementItem = {
  id: string;
  title: string;
  content: string;
  isActive: boolean;
  createdAt: string;
};

export function PlatformAnnouncementsManager({
  announcements,
  userId,
}: {
  announcements: PlatformAnnouncementItem[];
  userId: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!title.trim() || !content.trim()) {
      setError("Judul dan isi pengumuman wajib diisi.");
      notifyActionFeedback({ kind: "error", message: "Judul dan isi pengumuman wajib diisi." });
      return;
    }

    setIsSaving(true);
    try {
      const { error: insertError } = await createClient()
        .from("platform_announcements")
        .insert({
          title: title.trim(),
          content: content.trim(),
          is_active: true,
          created_by: userId,
        });
      if (insertError) {
        setError("Pengumuman belum berhasil dibuat.");
        notifyActionFeedback({ kind: "error", message: "Pengumuman belum berhasil dibuat." });
        return;
      }
      setTitle("");
      setContent("");
      notifyActionFeedback({ kind: "success", message: "Pengumuman berhasil diterbitkan." });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleActive(item: PlatformAnnouncementItem) {
    setBusyId(item.id);
    await createClient()
      .from("platform_announcements")
      .update({ is_active: !item.isActive })
      .eq("id", item.id);
    setBusyId(null);
    router.refresh();
  }

  async function remove(item: PlatformAnnouncementItem) {
    if (!window.confirm(`Hapus pengumuman "${item.title}"?`)) return;
    setBusyId(item.id);
    await createClient().from("platform_announcements").delete().eq("id", item.id);
    setBusyId(null);
    router.refresh();
  }

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)] xl:items-start">
      <form className="rounded-2xl border border-border bg-card p-4 sm:p-6 xl:sticky xl:top-6" onSubmit={handleCreate}>
        <h2 className="font-semibold">Buat pengumuman global</h2>
        <p className="mt-1 text-xs text-muted-foreground">Pengumuman aktif akan tampil di halaman utama semua komunitas.</p>
        <div className="mt-4 space-y-3">
          <label className="grid gap-1.5 text-sm font-medium">
            Judul
            <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={120} onChange={(e) => setTitle(e.target.value)} required value={title} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Isi pengumuman
            <textarea className="min-h-24 rounded-xl border border-input bg-background p-3 text-sm" maxLength={600} onChange={(e) => setContent(e.target.value)} required value={content} />
          </label>
        </div>
        {error && <p className="mt-3 rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
        <button className="mt-4 min-h-11 w-full rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:w-auto pba-uiverse-btn" disabled={isSaving} type="submit">
          {isSaving ? "Menyimpan…" : "Terbitkan pengumuman"}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Daftar Pengumuman ({announcements.length})</h2>
        {announcements.map((item) => (
          <article className="rounded-2xl border border-border bg-card p-4" key={item.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${item.isActive ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" : "bg-muted text-muted-foreground"}`}>
                  {item.isActive ? "Aktif" : "Nonaktif"}
                </span>
                <h3 className="mt-1.5 font-semibold">{item.title}</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{item.content}</p>
              </div>
              <div className="flex gap-2">
                <button
                  className="min-h-9 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
                  disabled={busyId === item.id}
                  onClick={() => toggleActive(item)}
                  type="button"
                >
                  {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                </button>
                <button
                  className="min-h-9 rounded-lg px-3 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
                  disabled={busyId === item.id}
                  onClick={() => remove(item)}
                  type="button"
                >
                  Hapus
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
