"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type AnnouncementItem = {
  id: string;
  title: string;
  content: string;
  class_name: string | null;
  created_at: string;
};

export type AnnouncementClassOption = {
  id: string;
  name: string;
};

export function AnnouncementsManager({
  communityId,
  userId,
  canWrite,
  classes,
  announcements,
}: {
  communityId: string;
  userId: string;
  canWrite: boolean;
  classes: AnnouncementClassOption[];
  announcements: AnnouncementItem[];
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [classId, setClassId] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);

    const supabase = createClient();
    const { error: err } = await supabase.from("announcements").insert({
      community_id: communityId,
      class_id: classId || null,
      title: title.trim(),
      content: content.trim(),
      created_by: userId,
    });

    if (err) {
      setError(err.message);
      notifyActionFeedback({ kind: "error", message: err.message });
      setSaving(false);
      return;
    }

    setTitle("");
    setContent("");
    setClassId("");
    setMessage("Pengumuman dipublikasikan.");
    notifyActionFeedback({ kind: "success", message: "Pengumuman dipublikasikan." });
    setCreateOpen(false);
    setSaving(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.from("announcements").delete().eq("id", id);
    if (err) { setError(err.message); notifyActionFeedback({ kind: "error", message: err.message }); }
    else {
      setMessage("Pengumuman dihapus.");
      notifyActionFeedback({ kind: "success", message: "Pengumuman dihapus." });
      router.refresh();
    }
    setBusyId(null);
  }

  return (
    <div className="space-y-6">
      {message && (
        <p className="rounded-xl border border-[#c6dec8] bg-[#edf5eb] px-4 py-3 text-sm text-[#355f39] dark:border-[#2c4430] dark:bg-[#1a291e] dark:text-[#9bd598]">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-[#f0c7cf] bg-[#faedf0] px-4 py-3 text-sm text-[#9e384b] dark:border-[#5a2b35] dark:bg-[#2d161b] dark:text-[#f5a3b3]">
          {error}
        </p>
      )}

      {canWrite && (
        <>
          <button className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 pba-uiverse-btn" onClick={() => setCreateOpen(true)} type="button">
            Buat pengumuman
          </button>
          <FormModal open={createOpen} onClose={() => setCreateOpen(false)} title="Buat pengumuman" description="Tulis informasi untuk seluruh komunitas atau kelas tertentu.">
          {error && <p aria-live="assertive" className="mb-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                  Judul Pengumuman *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Perubahan Lokasi Latihan Minggu Ini"
                  className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                  Target Penerima
                </label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full rounded-xl border border-[#dcd8cf] bg-white px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
                >
                  <option value="">Semua Anggota Komunitas</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Khusus Kelas: {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Isi Pengumuman *
              </label>
              <textarea
                required
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Tulis informasi penting untuk coach dan orang tua..."
                className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#17211e] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2b3a35] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337] pba-uiverse-btn pba-uiverse-btn-sm"
            >
              {saving ? "Mengirim..." : "Publikasikan Pengumuman"}
            </button>
          </form>
          </FormModal>
        </>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#17211e] dark:text-[#edf2ee]">Daftar Pengumuman</h2>
        {announcements.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Belum ada pengumuman.
          </p>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <article
                key={a.id}
                className="rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[#17211e] dark:text-[#edf2ee]">{a.title}</h3>
                      <span className="rounded-full bg-[#edf4fa] px-2.5 py-0.5 text-xs font-medium text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]">
                        {a.class_name ? `Kelas: ${a.class_name}` : "Semua Anggota"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#748078] dark:text-[#9aa89e]">
                      {new Date(a.created_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => handleDelete(a.id)}
                      className="rounded-xl border border-[#dcd8cf] px-3 py-1.5 text-xs font-medium text-[#9e384b] hover:bg-[#faedf0] disabled:opacity-50 dark:border-[#2e3d35] dark:text-[#f5a3b3] dark:hover:bg-[#2d161b]"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <p className="mt-3 whitespace-pre-line text-sm text-[#4a5550] dark:text-[#c7d4cb]">
                  {a.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
