"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type RaceResultItem = {
  id: string;
  student_id: string;
  student_name: string;
  event_name: string;
  event_date: string;
  category: string | null;
  position: string | null;
  notes: string | null;
  source: "manual" | "racepushbike";
};

export type RaceStudentOption = {
  id: string;
  name: string;
};

export function RaceResultsManager({
  communityId,
  userId,
  students,
  results,
  initialStudentId,
}: {
  communityId: string;
  userId: string;
  students: RaceStudentOption[];
  results: RaceResultItem[];
  initialStudentId?: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState(initialStudentId ?? students[0]?.id ?? "");
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [category, setCategory] = useState("");
  const [position, setPosition] = useState("");
  const [notes, setNotes] = useState("");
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
    const { error: err } = await supabase.from("race_results").insert({
      community_id: communityId,
      student_id: studentId,
      event_name: eventName.trim(),
      event_date: eventDate,
      category: category.trim() || null,
      position: position.trim() || null,
      notes: notes.trim() || null,
      source: "manual",
      created_by: userId,
    });

    if (err) {
      setError(err.message);
      notifyActionFeedback({ kind: "error", message: "Riwayat lomba belum berhasil disimpan. Coba lagi." });
      setSaving(false);
      return;
    }

    setEventName("");
    setEventDate("");
    setCategory("");
    setPosition("");
    setNotes("");
    setMessage("Riwayat lomba berhasil disimpan.");
    notifyActionFeedback({ kind: "success", message: "Riwayat lomba berhasil disimpan." });
    setCreateOpen(false);
    setSaving(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.from("race_results").delete().eq("id", id);
    if (err) { setError(err.message); notifyActionFeedback({ kind: "error", message: "Riwayat lomba belum berhasil dihapus." }); }
    else {
      setMessage("Riwayat lomba dihapus.");
      notifyActionFeedback({ kind: "success", message: "Riwayat lomba berhasil dihapus." });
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

      <section>
        <button className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 pba-uiverse-btn" disabled={students.length === 0} onClick={() => setCreateOpen(true)} type="button">
          Tambah hasil lomba
        </button>
        <FormModal open={createOpen} onClose={() => setCreateOpen(false)} title="Tambah hasil lomba Rider" description="Simpan hasil lomba pada riwayat Rider.">
        {error && <p aria-live="assertive" className="mb-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
        {students.length === 0 ? (
          <p className="text-sm text-[#748078] dark:text-[#9aa89e]">Belum ada Rider aktif.</p>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-4 p-1 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Rider *
              </label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-xl border border-[#dcd8cf] bg-white px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Tanggal Lomba *
              </label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Nama Event / Lomba *
              </label>
              <input
                type="text"
                required
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="Contoh: Pushbike Cup Bandung"
                className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Kategori / Kelas Usia
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Contoh: Boys 4 Tahun"
                className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Hasil / Podium
              </label>
              <input
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Contoh: Juara 2 / Finalis"
                className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                Catatan
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#17211e] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2b3a35] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337] pba-uiverse-btn pba-uiverse-btn-sm"
              >
                {saving ? "Menyimpan..." : "Simpan Hasil Lomba"}
              </button>
            </div>
          </form>
        )}
        </FormModal>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#17211e] dark:text-[#edf2ee]">Daftar Riwayat Lomba</h2>
        {results.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Belum ada riwayat lomba yang dicatat.
          </p>
        ) : (
          <div className="space-y-2.5">
            {results.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#17211e] dark:text-[#edf2ee]">{r.student_name}</span>
                    {r.position && (
                      <span className="rounded-full bg-[#fff4e5] px-2.5 py-0.5 text-xs font-medium text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]">
                        {r.position}
                      </span>
                    )}
                    <span className="rounded-full bg-[#f1f2f0] px-2 py-0.5 text-[11px] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]">
                      {r.source === "racepushbike" ? "racepushbike.com" : "Manual"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#4a5550] dark:text-[#c7d4cb]">
                    {r.event_name} • {r.event_date}
                    {r.category ? ` • ${r.category}` : ""}
                  </p>
                  {r.notes && <p className="mt-1 text-xs text-[#748078] dark:text-[#9aa89e]">{r.notes}</p>}
                </div>

                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => handleDelete(r.id)}
                  className="rounded-xl border border-[#dcd8cf] px-3 py-1.5 text-xs font-medium text-[#9e384b] hover:bg-[#faedf0] disabled:opacity-50 dark:border-[#2e3d35] dark:text-[#f5a3b3] dark:hover:bg-[#2d161b]"
                >
                  Hapus
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
