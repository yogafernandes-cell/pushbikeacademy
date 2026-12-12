"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type OpenClassOption = {
  id: string;
  name: string;
  schedule: string | null;
  location: string | null;
  registration_fee: number;
  min_age: number | null;
  max_age: number | null;
};

export type ChildOption = {
  id: string;
  full_name: string;
  birth_date: string;
};

const CONSENT_ITEMS = [
  {
    consent_type: "activity",
    terms_version: "v1",
    terms_text: "Saya menyetujui anak saya mengikuti kegiatan latihan pushbike di akademi ini.",
  },
  {
    consent_type: "injury_risk",
    terms_version: "v1",
    terms_text: "Saya memahami risiko cedera dalam olahraga dan telah mengisi kontak darurat serta catatan medis dengan benar.",
  },
  {
    consent_type: "media",
    terms_version: "v1",
    terms_text: "Saya mengizinkan dokumentasi foto/video latihan untuk keperluan evaluasi dan publikasi komunitas.",
  },
] as const;

export function ClassRegistrationForm({
  classes,
  childrenList,
  hasWhatsapp,
  nextPath,
}: {
  classes: OpenClassOption[];
  childrenList: ChildOption[];
  hasWhatsapp: boolean;
  nextPath: string;
}) {
  const router = useRouter();
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? "");
  const [selectedChildId, setSelectedChildId] = useState(childrenList[0]?.id ?? "");
  const [isTrial, setIsTrial] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedClass = classes.find((c) => c.id === selectedClassId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!accepted) {
      setError("Harap setujui seluruh pernyataan persetujuan terlebih dahulu.");
      notifyActionFeedback({ kind: "error", message: "Harap setujui seluruh pernyataan persetujuan terlebih dahulu." });
      return;
    }
    setSubmitting(true);
    setError(null);

    const supabase = createClient();
    const { data: registrationId, error: submitErr } = await supabase.rpc(
      "submit_registration",
      {
        p_class_id: selectedClassId,
        p_child_id: selectedChildId,
        p_consents: CONSENT_ITEMS,
        p_registration_type: isTrial ? "trial" : "regular",
      }
    );

    if (submitErr || !registrationId) {
      const message = submitErr?.message ?? "Gagal mengirim pendaftaran.";
      setError(message);
      notifyActionFeedback({ kind: "error", message });
      setSubmitting(false);
      return;
    }

    notifyActionFeedback({ kind: "success", message: "Pendaftaran berhasil dikirim. Anda akan diarahkan ke halaman profil anak." });
    router.push("/children");
    router.refresh();
  }

  if (!hasWhatsapp) {
    return (
      <div className="rounded-2xl border border-[#f0c7cf] bg-[#faedf0] p-5 text-sm text-[#9e384b] dark:border-[#5a2b35] dark:bg-[#2d161b] dark:text-[#f5a3b3]">
        Nomor WhatsApp di profil Anda belum diisi. Silakan lengkapi di{" "}
        <Link href={`/complete-profile?next=${encodeURIComponent(nextPath)}`} className="font-semibold underline">
          halaman profil
        </Link>{" "}
        sebelum mendaftar kelas.
      </div>
    );
  }

  if (childrenList.length === 0) {
    return (
      <div className="rounded-2xl border border-[#dcd8cf] bg-white p-6 text-sm text-[#4a5550] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#c7d4cb]">
        Anda belum memiliki profil anak. Silakan tambahkan dulu di{" "}
        <Link href={`/children?next=${encodeURIComponent(nextPath)}`} className="font-semibold text-[#17211e] underline dark:text-[#edf2ee]">
          halaman Profil Anak
        </Link>
        .
      </div>
    );
  }

  if (classes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
        Saat ini belum ada kelas yang membuka pendaftaran mandiri.
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-[#e5e2db] bg-white p-5 dark:border-[#28352e] dark:bg-[#161f1b] sm:p-6"
    >
      {error && (
        <p className="rounded-xl border border-[#f0c7cf] bg-[#faedf0] px-4 py-3 text-sm text-[#9e384b] dark:border-[#5a2b35] dark:bg-[#2d161b] dark:text-[#f5a3b3]">
          {error}
        </p>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#17211e] dark:text-[#edf2ee]">
          1. Pilih Jenis Pendaftaran *
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setIsTrial(false)}
            className={`rounded-xl border px-4 py-3 text-left text-sm ${
              !isTrial
                ? "border-[#17211e] bg-[#17211e] text-white dark:border-[#e76245] dark:bg-[#e76245]"
                : "border-[#dcd8cf] bg-white text-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee]"
            }`}
          >
            <div className="font-semibold">Pendaftaran Reguler</div>
            <div className={`text-xs ${!isTrial ? "text-[#d5dbd8] dark:text-white/80" : "text-[#748078] dark:text-[#9aa89e]"}`}>
              Gabung sebagai Rider aktif kelas
            </div>
          </button>
          <button
            type="button"
            onClick={() => setIsTrial(true)}
            className={`rounded-xl border px-4 py-3 text-left text-sm ${
              isTrial
                ? "border-[#17211e] bg-[#17211e] text-white dark:border-[#e76245] dark:bg-[#e76245]"
                : "border-[#dcd8cf] bg-white text-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee]"
            }`}
          >
            <div className="font-semibold">Free Trial / Coba Latihan</div>
            <div className={`text-xs ${isTrial ? "text-[#d5dbd8] dark:text-white/80" : "text-[#748078] dark:text-[#9aa89e]"}`}>
              Daftar sesi percobaan sebelum resmi bergabung
            </div>
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
          2. Pilih Anak *
        </label>
        <select
          value={selectedChildId}
          onChange={(e) => setSelectedChildId(e.target.value)}
          className="w-full rounded-xl border border-[#dcd8cf] bg-white px-3 py-2.5 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
        >
          {childrenList.map((child) => (
            <option key={child.id} value={child.id}>
              {child.full_name} (Lahir: {child.birth_date})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
          3. Pilih Kelas *
        </label>
        <select
          value={selectedClassId}
          onChange={(e) => setSelectedClassId(e.target.value)}
          className="w-full rounded-xl border border-[#dcd8cf] bg-white px-3 py-2.5 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
        >
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
              {cls.schedule ? ` — ${cls.schedule}` : ""}
            </option>
          ))}
        </select>
        {selectedClass && (
          <div className="mt-2 rounded-xl bg-[#fbfaf7] p-3 text-xs text-[#4a5550] dark:bg-[#0f1512] dark:text-[#c7d4cb]">
            <p>Lokasi: {selectedClass.location || "Belum ditentukan"}</p>
            <p>
              Rentang usia:{" "}
              {selectedClass.min_age !== null || selectedClass.max_age !== null
                ? `${selectedClass.min_age ?? 0} – ${selectedClass.max_age ?? "∞"} tahun`
                : "Semua usia"}
            </p>
            <p>
              {isTrial ? "Biaya sesi Free Trial: Gratis" : "Biaya pendaftaran reguler: "}
              {!isTrial && (selectedClass.registration_fee > 0
                ? `Rp ${selectedClass.registration_fee.toLocaleString("id-ID")}`
                : "Gratis")}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-xl border border-[#e5e2db] bg-[#fbfaf7] p-4 dark:border-[#28352e] dark:bg-[#0f1512]">
        <p className="text-xs font-semibold text-[#17211e] dark:text-[#edf2ee]">Persetujuan Orang Tua / Wali</p>
        <ul className="list-disc space-y-1 pl-4 text-xs text-[#4a5550] dark:text-[#c7d4cb]">
          {CONSENT_ITEMS.map((item) => (
            <li key={item.consent_type}>{item.terms_text}</li>
          ))}
        </ul>
        <label className="mt-2 flex items-center gap-2 pt-1 text-xs font-medium text-[#17211e] dark:text-[#edf2ee]">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="h-4 w-4 rounded border-[#dcd8cf] accent-[#e76245]"
          />
          Saya telah membaca dan menyetujui seluruh pernyataan di atas.
        </label>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-[#17211e] px-5 py-3 text-sm font-medium text-white hover:bg-[#2b3a35] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337] pba-uiverse-btn"
      >
        {submitting ? "Mengirim pendaftaran..." : "Kirim Pendaftaran"}
      </button>
    </form>
  );
}
