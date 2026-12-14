"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, MessageCircle } from "lucide-react";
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
  payment_proof_url?: string | null;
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
  const [showList, setShowList] = useState(true);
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
    <div className="space-y-4">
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white p-4 shadow-sm dark:border-border dark:bg-card sm:p-5">
        <div>
          <p className="text-sm font-extrabold text-[#17211e] dark:text-[#edf2ee]">
            Status Pendaftaran Mandiri Komunitas
          </p>
          <p className="mt-1 text-xs leading-5 text-[#748078] dark:text-[#9aa89e]">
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
            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              publicRegistrationEnabled
                ? "border border-[#eae4d9] bg-white text-[#1f2a23] hover:bg-[#f4f1eb] dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-muted"
                : "bg-[#21452f] text-white hover:bg-[#2b5a3d] dark:bg-[#e76245] dark:hover:bg-[#d65337]"
            } pba-uiverse-btn pba-uiverse-btn-sm`}
          >
            {toggling
              ? "Menyimpan..."
              : publicRegistrationEnabled
                ? "Tutup Pendaftaran"
                : "Buka Pendaftaran"}
          </button>
        ) : publicRegistrationRequestedAt ? (
          <span className="inline-flex min-h-10 items-center rounded-xl border border-amber-200 bg-amber-50 px-4 text-xs font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            Menunggu persetujuan
          </span>
        ) : isOwner && canWrite ? (
          <button
            type="button"
            disabled={requestingApproval}
            onClick={requestPublicRegistrationApproval}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#f4c66d] px-4 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c] disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
          >
            {requestingApproval ? "Mengirim pengajuan..." : "Ajukan persetujuan Super Admin"}
          </button>
        ) : isOwner ? (
          <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">Komunitas dalam mode baca saja</span>
        ) : (
          <span className="text-xs text-muted-foreground">Pengajuan hanya dapat dikirim oleh owner komunitas.</span>
        )}
      </div>

      <section className="rounded-2xl bg-[#21452f] p-4 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
        <h2 className="text-sm font-extrabold">Alur utama: wali mendaftarkan anak</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/75">
          Bagikan tautan ini. Wali masuk atau membuat akun dengan Google, menambahkan profil anak, lalu memilih kelas. Admin meninjau pendaftaran yang perlu verifikasi. Tambah Rider manual dipakai untuk data lama atau membantu wali yang terkendala.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c] disabled:cursor-not-allowed disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm"
            disabled={!publicRegistrationEnabled}
            onClick={copyRegistrationLink}
            type="button"
          >
            <Copy aria-hidden="true" size={14} />
            Salin tautan pendaftaran
          </button>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#1f2a23] transition hover:bg-[#f4f1eb] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card dark:text-foreground dark:hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm"
            disabled={!publicRegistrationEnabled}
            onClick={shareRegistrationLink}
            type="button"
          >
            <MessageCircle aria-hidden="true" size={14} />
            Bagikan via WhatsApp
          </button>
        </div>
        {!publicRegistrationEnabled && <p className="mt-3 text-xs text-amber-200">Aktifkan pendaftaran mandiri di atas sebelum membagikan tautan.</p>}
        {copyMessage && <p aria-live="polite" className="mt-3 text-xs text-white/80">{copyMessage}</p>}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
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
              className={`inline-flex min-h-10 items-center rounded-full px-4 text-xs font-bold transition ${
                filterType === key
                  ? "bg-[#21452f] text-white dark:bg-[#e76245]"
                  : "border border-[#eae4d9] bg-white text-[#4a5550] hover:bg-[#f4f1eb] dark:border-border dark:bg-card dark:text-[#c7d4cb] dark:hover:bg-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {filtered.length > 1 && (
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            className="inline-flex min-h-10 items-center rounded-xl border border-[#eae4d9] bg-white px-3 text-xs font-bold text-[#4a5550] hover:bg-[#f4f1eb] dark:border-border dark:bg-card dark:text-[#c7d4cb] dark:hover:bg-muted"
          >
            {showList ? "Sembunyikan" : `Tampilkan (${filtered.length})`}
          </button>
        )}
      </div>

      {!showList ? (
        <p className="rounded-2xl border border-dashed border-[#d8d1c5] bg-[#faf9f6] p-4 text-center text-sm text-[#748078] dark:border-border dark:bg-muted/30 dark:text-[#9aa89e]">
          Daftar pendaftaran disembunyikan ({filtered.length} data).
        </p>
      ) : filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#d8d1c5] bg-[#faf9f6] p-6 text-center text-sm text-[#748078] dark:border-border dark:bg-muted/30 dark:text-[#9aa89e]">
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
                className="rounded-2xl border border-[#eae4d9] bg-white p-4 shadow-sm dark:border-border dark:bg-card sm:p-5"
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
                        {reg.payment_proof_url ? (
                          <a
                            className="font-semibold underline underline-offset-2 hover:opacity-80"
                            href={reg.payment_proof_url}
                            rel="noreferrer"
                            target="_blank"
                          >
                            Lihat bukti pembayaran
                          </a>
                        ) : (
                          `Bukti bayar terunggah (${reg.payment_proof_path})`
                        )}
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
                        className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Setujui
                      </button>
                    )}
                    {reg.status === "waitlisted" && (
                      <button
                        type="button"
                        disabled={busyId === reg.id}
                        onClick={() => handlePromote(reg.id)}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Promosikan
                      </button>
                    )}
                    {canReject && (
                      <button
                        type="button"
                        disabled={busyId === reg.id}
                        onClick={() => handleReject(reg.id)}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#f0c7cf] bg-[#faedf0] px-3 text-xs font-bold text-[#9e384b] transition hover:bg-[#f6dce2] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#5a2b35] dark:bg-[#2d161b] dark:text-[#f5a3b3] dark:hover:bg-[#3d1e25]"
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
