"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type AdminRegistrationItem = {
  id: string;
  child_name: string;
  parent_name: string;
  parent_phone: string;
  class_name: string;
  registration_type: "regular" | "trial";
  status: string;
  payment_proof_path: string | null;
  rejected_reason: string | null;
  created_at: string;
};

const STATUS_BADGE: Record<string, { label: string; style: string }> = {
  pending_payment: { label: "Menunggu Bayar", style: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]" },
  pending_verification: { label: "Perlu Verifikasi", style: "bg-[#edf4fa] text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
  active: { label: "Aktif", style: "bg-[#edf5eb] text-[#3c6e41] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
  waitlisted: { label: "Waitlist", style: "bg-[#f2eef8] text-[#6d4c8a] dark:bg-[#282032] dark:text-[#c5a7df]" },
  rejected: { label: "Ditolak", style: "bg-[#faedf0] text-[#9e384b] dark:bg-[#2d161b] dark:text-[#f5a3b3]" },
  cancelled: { label: "Dibatalkan", style: "bg-[#f1f2f0] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]" },
};

export function RegistrationAdminManager({
  communityId,
  communityName,
  publicRegistrationEnabled,
  publicRegistrationApprovedAt,
  publicRegistrationRequestedAt,
  publicRegistrationRejectedAt,
  isOwner,
  canWrite,
  registrations,
}: {
  communityId: string;
  communityName: string;
  publicRegistrationEnabled: boolean;
  publicRegistrationApprovedAt: string | null;
  publicRegistrationRequestedAt: string | null;
  publicRegistrationRejectedAt: string | null;
  isOwner: boolean;
  canWrite: boolean;
  registrations: AdminRegistrationItem[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [requestingApproval, setRequestingApproval] = useState(false);
  const [filterType, setFilterType] = useState<"all" | "trial" | "regular">("all");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  function getRegistrationUrl() {
    return `${window.location.origin}/communities/${communityId}/register`;
  }

  async function copyRegistrationLink() {
    setCopyMessage(null);
    try {
      await navigator.clipboard.writeText(getRegistrationUrl());
      setCopyMessage("Tautan pendaftaran berhasil disalin.");
      notifyActionFeedback({ kind: "success", message: "Tautan pendaftaran berhasil disalin." });
    } catch {
      setCopyMessage("Tautan belum bisa disalin. Buka halaman pendaftaran lalu salin alamatnya dari browser.");
      notifyActionFeedback({ kind: "error", message: "Tautan belum bisa disalin. Buka halaman pendaftaran lalu salin alamatnya dari browser." });
    }
  }

  function shareRegistrationLink() {
    const url = getRegistrationUrl();
    const text = `Daftarkan anak ke ${communityName} melalui tautan ini: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  const filtered = registrations.filter((r) =>
    filterType === "all" ? true : r.registration_type === filterType
  );

  async function togglePublicRegistration() {
    setToggling(true);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase
      .from("communities")
      .update({ public_registration_enabled: !publicRegistrationEnabled })
      .eq("id", communityId);

    if (err) {
      const message = err.message.includes("Public registration requires platform approval")
          ? "Pendaftaran mandiri memerlukan persetujuan Super Admin platform terlebih dahulu. Hubungi pengelola platform untuk menyetujui komunitas ini."
          : err.message;
      setError(message);
      notifyActionFeedback({ kind: "error", message });
    } else {
      const message = !publicRegistrationEnabled
          ? "Pendaftaran mandiri komunitas diaktifkan."
          : "Pendaftaran mandiri komunitas dinonaktifkan.";
      setMessage(message);
      notifyActionFeedback({ kind: "success", message });
      router.refresh();
    }
    setToggling(false);
  }

  async function requestPublicRegistrationApproval() {
    setRequestingApproval(true);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.rpc("request_public_registration_approval", {
      p_community_id: communityId,
    });

    if (err) {
      const message = err.code === "42501"
        ? "Hanya owner komunitas yang masih aktif dapat mengajukan persetujuan."
        : err.code === "PGRST202" || err.code === "42883"
          ? "Fitur pengajuan belum tersedia di database. Terapkan migration terbaru terlebih dahulu."
          : "Pengajuan belum berhasil dikirim. Muat ulang halaman lalu coba lagi.";
      setError(message);
      notifyActionFeedback({ kind: "error", message });
    } else {
      setMessage("Pengajuan pembukaan pendaftaran wali dikirim ke Super Admin.");
      notifyActionFeedback({ kind: "success", message: "Pengajuan pembukaan pendaftaran wali dikirim ke Super Admin." });
      router.refresh();
    }
    setRequestingApproval(false);
  }

  async function handleApprove(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.rpc("approve_registration", {
      p_registration_id: id,
    });
    if (err) { setError(err.message); notifyActionFeedback({ kind: "error", message: err.message }); }
    else {
      setMessage("Pendaftaran disetujui.");
      notifyActionFeedback({ kind: "success", message: "Pendaftaran disetujui." });
      router.refresh();
    }
    setBusyId(null);
  }

  async function handlePromote(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.rpc("promote_from_waitlist", {
      p_registration_id: id,
    });
    if (err) { setError(err.message); notifyActionFeedback({ kind: "error", message: err.message }); }
    else {
      setMessage("Pendaftar dipromosikan dari waitlist.");
      notifyActionFeedback({ kind: "success", message: "Pendaftar dipromosikan dari waitlist." });
      router.refresh();
    }
    setBusyId(null);
  }

  async function handleReject(id: string) {
    const reason = window.prompt("Masukkan alasan penolakan:");
    if (!reason || !reason.trim()) return;

    setBusyId(id);
    setError(null);
    setMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.rpc("reject_registration", {
      p_registration_id: id,
      p_reason: reason.trim(),
    });
    if (err) { setError(err.message); notifyActionFeedback({ kind: "error", message: err.message }); }
    else {
      setMessage("Pendaftaran ditolak.");
      notifyActionFeedback({ kind: "success", message: "Pendaftaran ditolak." });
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b]">
        <div>
          <p className="text-sm font-semibold text-[#17211e] dark:text-[#edf2ee]">
            Status Pendaftaran Mandiri Komunitas
          </p>
          <p className="text-xs text-[#748078] dark:text-[#9aa89e]">
            {publicRegistrationEnabled
              ? "Aktif - orang tua dapat mendaftar ke kelas yang dibuka."
              : publicRegistrationApprovedAt
                ? "Disetujui platform, tetapi belum dibuka untuk wali."
                : publicRegistrationRequestedAt
                  ? "Pengajuan sedang menunggu pemeriksaan Super Admin."
                  : publicRegistrationRejectedAt
                    ? "Pengajuan terakhir ditolak. Owner dapat mengajukan kembali setelah menyiapkan pendaftaran."
                    : "Belum diajukan. Klub tetap dapat digunakan dan menambah Rider secara manual."}
          </p>
        </div>
        {publicRegistrationApprovedAt ? (
          <button
            type="button"
            disabled={toggling || !canWrite || !isOwner}
            onClick={togglePublicRegistration}
            className={`rounded-xl px-4 py-2 text-xs font-medium ${
              publicRegistrationEnabled
                ? "border border-[#dcd8cf] bg-white text-[#17211e] hover:bg-[#f4f2ec] dark:border-[#2e3d35] dark:bg-[#1b2420] dark:text-[#edf2ee] dark:hover:bg-[#222e28]"
                : "bg-[#17211e] text-white hover:bg-[#2b3a35] dark:bg-[#e76245] dark:hover:bg-[#d65337]"
            } pba-uiverse-btn pba-uiverse-btn-sm`}
          >
            {toggling
              ? "Menyimpan..."
              : publicRegistrationEnabled
                ? "Tutup Pendaftaran"
                : "Buka Pendaftaran"}
          </button>
        ) : publicRegistrationRequestedAt ? (
          <span className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            Menunggu persetujuan
          </span>
        ) : isOwner && canWrite ? (
          <button
            type="button"
            disabled={requestingApproval}
            onClick={requestPublicRegistrationApproval}
            className="rounded-xl bg-[#17211e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2b3a35] disabled:opacity-60 dark:bg-[#e76245] pba-uiverse-btn pba-uiverse-btn-sm"
          >
            {requestingApproval ? "Mengirim pengajuan..." : "Ajukan persetujuan Super Admin"}
          </button>
        ) : isOwner ? (
          <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">Komunitas dalam mode baca saja</span>
        ) : (
          <span className="text-xs text-muted-foreground">Pengajuan hanya dapat dikirim oleh owner komunitas.</span>
        )}
      </div>

      <section className="rounded-2xl border border-[#d7e4d8] bg-[#f1f7f1] p-4 dark:border-[#2c4430] dark:bg-[#18251c]">
        <h2 className="text-sm font-bold text-[#17211e] dark:text-[#edf2ee]">Alur utama: wali mendaftarkan anak</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#4a5550] dark:text-[#c7d4cb]">
          Bagikan tautan ini. Wali masuk atau membuat akun dengan Google, menambahkan profil anak, lalu memilih kelas. Admin meninjau pendaftaran yang perlu verifikasi. Tambah Rider manual dipakai untuk data lama atau membantu wali yang terkendala.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#21452f] px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#e76245] pba-uiverse-btn pba-uiverse-btn-sm"
            disabled={!publicRegistrationEnabled}
            onClick={copyRegistrationLink}
            type="button"
          >
            Salin tautan pendaftaran
          </button>
          <button
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#cbd8cb] bg-white px-4 text-xs font-bold text-[#21452f] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#385241] dark:bg-[#1b2420] dark:text-[#d5ead8] pba-uiverse-btn pba-uiverse-btn-sm"
            disabled={!publicRegistrationEnabled}
            onClick={shareRegistrationLink}
            type="button"
          >
            Bagikan via WhatsApp
          </button>
        </div>
        {!publicRegistrationEnabled && <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">Aktifkan pendaftaran mandiri di atas sebelum membagikan tautan.</p>}
        {copyMessage && <p aria-live="polite" className="mt-2 text-xs text-[#355f39] dark:text-[#9bd598]">{copyMessage}</p>}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["all", "Semua"],
            ["trial", "Free Trial"],
            ["regular", "Reguler"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilterType(key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-medium ${
              filterType === key
                ? "bg-[#17211e] text-white dark:bg-[#e76245]"
                : "border border-[#dcd8cf] bg-white text-[#4a5550] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#c7d4cb]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
          Belum ada pendaftaran masuk.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((reg) => {
            const badge = STATUS_BADGE[reg.status] ?? {
              label: reg.status,
              style: "bg-[#f1f2f0] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]",
            };
            const canApprove = reg.status === "pending_verification";
            const canReject = [
              "pending_payment",
              "pending_verification",
              "waitlisted",
            ].includes(reg.status);

            return (
              <div
                key={reg.id}
                className="rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#17211e] dark:text-[#edf2ee]">{reg.child_name}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          reg.registration_type === "trial"
                            ? "bg-[#fff0e7] text-[#c75832] dark:bg-[#311f18] dark:text-[#f08b5c]"
                            : "bg-[#edf4fa] text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]"
                        }`}
                      >
                        {reg.registration_type === "trial" ? "Free Trial" : "Reguler"}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.style}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#4a5550] dark:text-[#c7d4cb]">
                      Kelas: <span className="font-medium">{reg.class_name}</span> • Wali:{" "}
                      {reg.parent_name} ({reg.parent_phone || "-"})
                    </p>
                    {reg.payment_proof_path && (
                      <p className="mt-1 text-xs text-[#356389] dark:text-[#7db3dd]">
                        Bukti bayar terunggah: {reg.payment_proof_path}
                      </p>
                    )}
                    {reg.rejected_reason && (
                      <p className="mt-1 text-xs text-[#9e384b] dark:text-[#f5a3b3]">
                        Alasan ditolak: {reg.rejected_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canApprove && (
                      <button
                        type="button"
                        disabled={busyId === reg.id}
                        onClick={() => handleApprove(reg.id)}
                        className="rounded-xl bg-[#17211e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2b3a35] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337]"
                      >
                        Setujui
                      </button>
                    )}
                    {reg.status === "waitlisted" && (
                      <button
                        type="button"
                        disabled={busyId === reg.id}
                        onClick={() => handlePromote(reg.id)}
                        className="rounded-xl bg-[#17211e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2b3a35] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337]"
                      >
                        Promosikan
                      </button>
                    )}
                    {canReject && (
                      <button
                        type="button"
                        disabled={busyId === reg.id}
                        onClick={() => handleReject(reg.id)}
                        className="rounded-xl border border-[#f0c7cf] bg-[#faedf0] px-3 py-1.5 text-xs font-medium text-[#9e384b] hover:bg-[#f6dce2] disabled:opacity-50 dark:border-[#5a2b35] dark:bg-[#2d161b] dark:text-[#f5a3b3] dark:hover:bg-[#3d1e25]"
                      >
                        Tolak
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
