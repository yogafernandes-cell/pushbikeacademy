"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export function ParentAbsenceForm({
  communityId,
  studentId,
  studentName,
  classes,
  today,
}: {
  communityId: string;
  studentId: string;
  studentName: string;
  classes: Array<{ id: string; name: string }>;
  today: string;
}) {
  const router = useRouter();
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [sessionDate, setSessionDate] = useState(today);
  const [status, setStatus] = useState<"excused" | "sick">("excused");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (classes.length === 0) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setIsSaving(true);
    try {
      const { error: rpcError } = await createClient().rpc("submit_parent_absence", {
        p_community_id: communityId,
        p_class_id: classId,
        p_student_id: studentId,
        p_session_date: sessionDate,
        p_status: status,
      });

      if (rpcError) {
        const message = rpcError.message || "Konfirmasi belum berhasil dikirim.";
        setError(message);
        notifyActionFeedback({ kind: "error", message });
        return;
      }

      const message = `Konfirmasi ${status === "excused" ? "Izin" : "Sakit"} untuk ${studentName} berhasil dikirim ke Coach.`;
      setSuccess(message);
      notifyActionFeedback({ kind: "success", message });
      router.refresh();
    } catch {
      const message = "Koneksi belum siap. Coba lagi.";
      setError(message);
      notifyActionFeedback({ kind: "error", message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-5" onSubmit={handleSubmit}>
      <h2 className="text-base font-semibold">Ajukan Izin / Sakit</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Beri tahu Coach lebih awal jika {studentName} tidak bisa hadir latihan.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Kelas
          <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" disabled={isSaving} onChange={(e) => setClassId(e.target.value)} value={classId}>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Tanggal latihan
          <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" disabled={isSaving} min={today} onChange={(e) => setSessionDate(e.target.value)} required type="date" value={sessionDate} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Keterangan
          <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" disabled={isSaving} onChange={(e) => setStatus(e.target.value as "excused" | "sick")} value={status}>
            <option value="excused">Izin</option>
            <option value="sick">Sakit</option>
          </select>
        </label>
      </div>

      {error && <p className="mt-3 rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
      {success && <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{success}</p>}

      <button className="mt-4 min-h-10 w-full rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:w-auto pba-uiverse-btn pba-uiverse-btn-sm" disabled={isSaving} type="submit">
        {isSaving ? "Mengirim…" : "Kirim konfirmasi"}
      </button>
    </form>
  );
}
