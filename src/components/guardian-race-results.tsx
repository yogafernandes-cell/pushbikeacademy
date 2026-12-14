"use client";

import Image from "next/image";
import { useState, type FormEvent, useEffect } from "react";
import { FormModal } from "@/components/form-modal";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { prepareProofFile } from "@/lib/images/prepare-proof-file";

export type GuardianRaceResult = {
  id: string;
  student_id: string;
  student_name: string;
  event_name: string;
  event_date: string;
  category: string | null;
  position: string | null;
  notes: string | null;
  photo_proof_path: string | null;
  source: "manual" | "racepushbike";
  created_at: string;
};

export type GuardianChildOption = {
  id: string;
  full_name: string;
};

export function GuardianRaceResults({
  communityId,
  userId,
  childOptions,
}: {
  communityId: string;
  userId: string;
  childOptions: GuardianChildOption[];
}) {
  const [results, setResults] = useState<GuardianRaceResult[]>([]);
  const [selectedChildId, setSelectedChildId] = useState(
    childOptions[0]?.id ?? ""
  );
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [category, setCategory] = useState("");
  const [position, setPosition] = useState("");
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    loadResults();
  }, [communityId, selectedChildId, loadResults]);

  async function loadResults() {
    if (!selectedChildId) return;
    const supabase = createClient();
    const { data, error: err } = await supabase
      .from("race_results")
      .select(
        "id, student_id, event_name, event_date, category, position, notes, photo_proof_path, source, created_at, students(name)"
      )
      .eq("community_id", communityId)
      .eq("student_id", selectedChildId)
      .order("event_date", { ascending: false });

    if (err) {
      setError(err.message);
      return;
    }

    setResults(
      (data ?? []).map((row) => {
        const stu = Array.isArray(row.students) ? row.students[0] : row.students;
        return {
          id: row.id,
          student_id: row.student_id,
          student_name: (stu as { name?: string } | null)?.name ?? "Rider",
          event_name: row.event_name,
          event_date: row.event_date,
          category: row.category,
          position: row.position,
          notes: row.notes,
          photo_proof_path: row.photo_proof_path,
          source: row.source,
          created_at: row.created_at,
        };
      })
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setUploading(true);
    setError(null);
    setMessage(null);

    if (!selectedChildId) {
      setError("Pilih Rider terlebih dahulu.");
      setSaving(false);
      setUploading(false);
      return;
    }

    let photoPath: string | null = null;
    let prepared: Awaited<ReturnType<typeof prepareProofFile>> | null = null;

    if (photoFile) {
      try {
        prepared = await prepareProofFile(photoFile);
      } catch (prepErr) {
        setError(prepErr instanceof Error ? prepErr.message : "File bukti tidak bisa diproses.");
        notifyActionFeedback({ kind: "error", message: "File bukti tidak bisa diproses." });
        setSaving(false);
        setUploading(false);
        return;
      }

      const path = `${communityId}/${selectedChildId}/${crypto.randomUUID()}.${prepared.ext}`;

      const supabase = createClient();
      const { error: uploadErr } = await supabase.storage
        .from("race-proofs")
        .upload(path, prepared.file, {
          contentType: prepared.contentType,
          upsert: false,
        });

      if (uploadErr) {
        setError(uploadErr.message);
        notifyActionFeedback({ kind: "error", message: "Bukti foto belum berhasil diunggah." });
        setSaving(false);
        setUploading(false);
        return;
      }

      photoPath = path;
    }

    const supabase = createClient();
    const { error: insertErr } = await supabase.from("race_results").insert({
      community_id: communityId,
      student_id: selectedChildId,
      event_name: eventName.trim(),
      event_date: eventDate,
      category: category.trim() || null,
      position: position.trim() || null,
      notes: notes.trim() || null,
      photo_proof_path: photoPath,
      source: "manual",
      created_by: userId,
    });

    if (insertErr) {
      if (photoPath) {
        await supabase.storage.from("race-proofs").remove([photoPath]);
      }
      setError(insertErr.message);
      notifyActionFeedback({ kind: "error", message: "Riwayat lomba belum berhasil disimpan. Coba lagi." });
      setSaving(false);
      setUploading(false);
      return;
    }

    setEventName("");
    setEventDate("");
    setCategory("");
    setPosition("");
    setNotes("");
    setPhotoFile(null);
    setMessage("Riwayat lomba berhasil disimpan.");
    notifyActionFeedback({ kind: "success", message: "Riwayat lomba berhasil disimpan." });
    setSaving(false);
    setUploading(false);
    loadResults();
  }

  async function handleDelete(id: string, photoPath: string | null) {
    if (!window.confirm("Hapus catatan lomba ini?")) return;

    const supabase = createClient();
    const { error: delErr } = await supabase.from("race_results").delete().eq("id", id);

    if (delErr) {
      setError(delErr.message);
      notifyActionFeedback({ kind: "error", message: "Riwayat lomba belum berhasil dihapus." });
      return;
    }

    if (photoPath) {
      await supabase.storage.from("race-proofs").remove([photoPath]);
    }

    setMessage("Riwayat lomba dihapus.");
    notifyActionFeedback({ kind: "success", message: "Riwayat lomba berhasil dihapus." });
    loadResults();
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) setPhotoFile(file);
  }

  const childNames = new Map(childOptions.map((c) => [c.id, c.full_name]));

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
      {childOptions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
          Belum ada profil Rider. Tambahkan profil Rider terlebih dahulu untuk mencatat riwayat lomba.
        </p>
      ) : (
        <>
          <FormModal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Tambah Riwayat Lomba"
            description="Catat keikutsertaan dan prestasi lomba Rider."
          >
            <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                  Rider *
                </label>
                <select
                  value={selectedChildId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  disabled={saving || uploading}
                  className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
                >
                  {childOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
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

              <div className="sm:col-span-2">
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
                <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
                  Bukti Foto Podium atau RaceResult
                </label>
                <div className="flex items-center gap-3">
                  <label
                    className="cursor-pointer rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] hover:bg-[#f4f2ec] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:hover:bg-[#1e2a23]"
                  >
                    {photoFile ? photoFile.name : "Pilih file bukti"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="hidden"
                      disabled={saving || uploading}
                      onChange={handlePhotoChange}
                    />
                  </label>
                  {photoFile && (
                    <button
                      type="button"
                      onClick={() => setPhotoFile(null)}
                      className="rounded-xl border border-[#dcd8cf] px-2 py-1.5 text-xs font-medium text-[#9e384b] hover:bg-[#faedf0] dark:border-[#2e3d35] dark:text-[#f5a3b3] dark:hover:bg-[#2d161b]"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#748078] dark:text-[#9aa89e]">
                  Format: JPG, PNG, WebP, atau PDF. Maksimal 500 KB.
                </p>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving || uploading || !eventName || !eventDate}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#21452f] px-5 text-sm font-bold text-white hover:bg-[#2b5a3d] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337]"
                >
                  {saving || uploading ? "Menyimpan…" : "Simpan Riwayat Lomba"}
                </button>
              </div>
            </form>
          </FormModal>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#17211e] dark:text-[#edf2ee]">
                Daftar Riwayat Lomba{" "}
                {childNames.get(selectedChildId) ? `— ${childNames.get(selectedChildId)}` : ""}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#21452f] px-4 text-xs font-extrabold text-white transition hover:bg-[#2b5a3d] dark:bg-[#e76245] dark:hover:bg-[#d65337]"
              >
                + Tambah Riwayat Lomba
              </button>
            </div>
            {results.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
                Belum ada riwayat lomba yang dicatat untuk Rider ini.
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
                        <span className="font-semibold text-[#17211e] dark:text-[#edf2ee]">
                          {r.event_name}
                        </span>
                        {r.position && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                            {r.position}
                          </span>
                        )}
                        <span className="rounded-full bg-[#f1f2f0] px-2 py-0.5 text-[11px] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]">
                          Manual
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4a5550] dark:text-[#c7d4cb]">
                        {new Date(`${r.event_date}T12:00:00Z`).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                        {r.category ? ` • ${r.category}` : ""}
                      </p>
                      {r.notes && <p className="mt-1 text-xs text-[#748078] dark:text-[#9aa89e]">{r.notes}</p>}
                      {r.photo_proof_path && (
                        <div className="mt-3">
                          <label className="cursor-pointer block">
                            <img
                              src={r.photo_proof_path}
                              alt="Bukti foto"
                              className="rounded-lg border border-[#dcd8cf] max-w-xs max-h-40 object-cover cursor-pointer dark:border-[#28352e]"
                              loading="lazy"
                            />
                          </label>
                          <p className="mt-1 text-xs text-[#748078] dark:text-[#9aa89e]">
                            Bukti foto tersedia
                          </p>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id, r.photo_proof_path)}
                      className="rounded-xl border border-[#dcd8cf] px-3 py-1.5 text-xs font-medium text-[#9e384b] hover:bg-[#faedf0] dark:border-[#2e3d35] dark:text-[#f5a3b3] dark:hover:bg-[#2d161b]"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}