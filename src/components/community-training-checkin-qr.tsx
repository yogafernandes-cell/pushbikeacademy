"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { createCommunityTrainingCheckinCode } from "@/app/communities/[communityId]/training/actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export function CommunityTrainingCheckinQr({
  communityId,
  trainingId,
  startsAt,
}: {
  communityId: string;
  trainingId: string;
  startsAt: string;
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
      const result = await createCommunityTrainingCheckinCode(trainingId);
      if (!result.ok) {
        setMessage(result.error);
        notifyActionFeedback({ kind: "error", message: result.error });
        return;
      }

      const url = new URL(`/communities/${communityId}/training/check-in`, window.location.origin);
      url.searchParams.set("code", result.code);
      const dataUrl = await QRCode.toDataURL(url.toString(), {
        width: 320,
        margin: 2,
        errorCorrectionLevel: "M",
      });
      setQrDataUrl(dataUrl);
      setCheckinUrl(url.toString());
      setExpiresAt(result.expiresAt);
      notifyActionFeedback({ kind: "success", message: "QR latihan berhasil dibuat." });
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

  const expiration = expiresAt || new Date(Date.parse(startsAt) + 2 * 60 * 60 * 1000).toISOString();

  return (
    <section className="mt-4 rounded-xl border border-border bg-muted/40 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Absensi otomatis lewat QR</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Wali Rider yang konfirmasi Ikut scan QR. Kehadiran langsung tercatat; yang belum scan otomatis menjadi Alpa dua jam setelah jadwal mulai.
          </p>
        </div>
        <button
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
          disabled={isCreating}
          onClick={showQr}
          type="button"
        >
          {isCreating ? "Membuat QR…" : qrDataUrl ? "Perbarui QR" : "Tampilkan QR"}
        </button>
      </div>
      {qrDataUrl && (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-border bg-background p-4 text-center">
          {/* The QR is generated locally from a short-lived one-time code. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="QR check-in latihan untuk wali Rider" className="size-56 max-w-full rounded-lg bg-white p-2" src={qrDataUrl} />
          <p className="text-xs font-medium">
            QR ditutup pukul {new Date(expiration).toLocaleTimeString("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
            })} WIB.
          </p>
          <button className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={copyLink} type="button">
            Salin tautan cadangan
          </button>
        </div>
      )}
      {message && <p aria-live="polite" className="mt-3 text-xs text-muted-foreground">{message}</p>}
    </section>
  );
}
