"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { createAttendanceCheckinCode } from "@/app/communities/[communityId]/attendance/actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export function AttendanceCheckinQr({ communityId, classId, canWrite }: {
  communityId: string;
  classId: string;
  canWrite: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [checkinUrl, setCheckinUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [message, setMessage] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  async function showQr() {
    setMessage("");
    setIsCreating(true);
    try {
      const result = await createAttendanceCheckinCode(communityId, classId);
      if (!result.ok) {
        setMessage(result.error);
        notifyActionFeedback({ kind: "error", message: result.error });
        return;
      }
      const url = new URL(`/communities/${communityId}/check-in`, window.location.origin);
      url.searchParams.set("code", result.code);
      const dataUrl = await QRCode.toDataURL(url.toString(), { width: 320, margin: 2, errorCorrectionLevel: "M" });
      setQrDataUrl(dataUrl);
      setCheckinUrl(url.toString());
      setExpiresAt(result.expiresAt);
      notifyActionFeedback({ kind: "success", message: "QR absensi berhasil dibuat." });
    } catch {
      setMessage("QR belum berhasil dibuat. Periksa koneksi lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "QR belum berhasil dibuat. Periksa koneksi lalu coba lagi." });
    } finally {
      setIsCreating(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(checkinUrl);
      setMessage("Tautan absensi berhasil disalin.");
      notifyActionFeedback({ kind: "success", message: "Tautan absensi berhasil disalin." });
    } catch {
      setMessage("Tautan tidak dapat disalin. Wali bisa langsung scan QR ini.");
      notifyActionFeedback({ kind: "error", message: "Tautan tidak dapat disalin. Wali bisa langsung scan QR ini." });
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Absensi lewat QR</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
            Tampilkan QR ini. Wali scan dengan kamera HP, masuk ke akun, lalu pilih Rider yang hadir.
          </p>
        </div>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
          disabled={!canWrite || isCreating}
          onClick={showQr}
          type="button"
        >
          {isCreating ? "Membuat QR…" : qrDataUrl ? "Perbarui QR" : "Tampilkan QR"}
        </button>
      </div>
      {!canWrite && <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">Komunitas hanya-baca; QR absensi tidak dapat dibuat.</p>}
      {qrDataUrl && (
        <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-border bg-background p-4 text-center">
          {/* QR data URI is generated locally from this session's short-lived code. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="QR untuk absensi Rider sesi ini" className="size-64 max-w-full rounded-lg bg-white p-2" src={qrDataUrl} />
          <p className="text-sm font-medium">Berlaku sampai {new Date(expiresAt).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" })} WIB (maksimal 2 jam).</p>
          <button className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={copyLink} type="button">
            Salin tautan cadangan
          </button>
        </div>
      )}
      {message && <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">{message}</p>}
    </section>
  );
}
