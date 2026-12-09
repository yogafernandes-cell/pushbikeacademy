"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type GlobalExerciseRecord = {
  id: string;
  name: string;
  description: string | null;
  dosage: string | null;
};

export function PlatformExercisesManager({ exercises }: { exercises: GlobalExerciseRecord[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dosage, setDosage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Nama latihan wajib diisi.");
      notifyActionFeedback({ kind: "error", message: "Nama latihan wajib diisi." });
      return;
    }

    setIsSaving(true);
    try {
      const { error: insertError } = await createClient()
        .from("exercises")
        .insert({
          community_id: null,
          name: name.trim(),
          description: description.trim() || null,
          dosage: dosage.trim() || null,
        });

      if (insertError) {
        setError("Latihan belum berhasil ditambahkan.");
        notifyActionFeedback({ kind: "error", message: "Latihan belum berhasil ditambahkan." });
        return;
      }

      setName("");
      setDescription("");
      setDosage("");
      notifyActionFeedback({ kind: "success", message: "Latihan berhasil ditambahkan ke daftar global." });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(item: GlobalExerciseRecord) {
    if (!window.confirm(`Hapus latihan global "${item.name}"?`)) return;
    setDeletingId(item.id);
    await createClient().from("exercises").delete().eq("id", item.id).is("community_id", null);
    setDeletingId(null);
    router.refresh();
  }

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)] xl:items-start">
      <form className="rounded-2xl border border-border bg-card p-4 sm:p-6 xl:sticky xl:top-6" onSubmit={handleCreate}>
        <h2 className="font-semibold">Tambah latihan global</h2>
        <p className="mt-1 text-xs text-muted-foreground">Latihan global otomatis tersedia untuk seluruh Coach di semua komunitas.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">
            Nama latihan
            <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Misal: Balance Glide 10 Meter" required value={name} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Dosis / Target <span className="font-normal text-muted-foreground">(opsional)</span>
            <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={120} onChange={(e) => setDosage(e.target.value)} placeholder="Misal: 3 set × 5 repetisi" value={dosage} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Panduan singkat <span className="font-normal text-muted-foreground">(opsional)</span>
            <textarea className="min-h-20 rounded-xl border border-input bg-background p-3 text-sm" maxLength={500} onChange={(e) => setDescription(e.target.value)} value={description} />
          </label>
        </div>
        {error && <p className="mt-3 rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
        <button className="mt-4 min-h-11 w-full rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:w-auto pba-uiverse-btn" disabled={isSaving} type="submit">
          {isSaving ? "Menyimpan…" : "Tambah latihan"}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Daftar Latihan Global ({exercises.length})</h2>
        {exercises.map((item) => (
          <article className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4" key={item.id}>
            <div>
              <h3 className="font-semibold">{item.name}</h3>
              {item.dosage && <p className="mt-0.5 text-xs font-medium text-primary">Dosis: {item.dosage}</p>}
              {item.description && <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>}
            </div>
            <button
              className="min-h-9 rounded-lg px-3 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
              disabled={deletingId === item.id}
              onClick={() => handleDelete(item)}
              type="button"
            >
              Hapus
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
