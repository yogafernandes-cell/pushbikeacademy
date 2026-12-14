"use client";

import { useState, type FormEvent } from "react";
import { clearPendingAuthNext, consumePendingAuthNext } from "@/lib/auth/pending-next";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

type CompleteProfileFormProps = {
  initialName: string;
  initialPhone: string;
  nextPath: string;
  userId: string;
};

export function CompleteProfileForm({ initialName, initialPhone, nextPath, userId }: CompleteProfileFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const rawPhone = String(data.get("phone") ?? "");

    if (fullName.length < 2 || fullName.length > 120) {
      setErrorMessage("Nama harus berisi 2 sampai 120 karakter.");
      notifyActionFeedback({ kind: "error", message: "Nama harus berisi 2 sampai 120 karakter." });
      return;
    }

    const phone = normalizeIndonesianPhone(rawPhone);
    if (!phone) {
      setErrorMessage("Masukkan nomor WhatsApp Indonesia yang valid, misalnya 0812…, 62…, atau +62….");
      return;
    }

    setIsSubmitting(true);
    const { data: savedProfile, error } = await createClient()
      .from("profiles")
      .update({ full_name: fullName, phone })
      .eq("id", userId)
      .select("id")
      .maybeSingle();

    if (error || !savedProfile) {
      setErrorMessage("Profil belum tersimpan. Periksa koneksi lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Profil belum tersimpan. Periksa koneksi lalu coba lagi." });
      setIsSubmitting(false);
      return;
    }

    const safeNext = getSafeNextPath(nextPath);
    const pendingNext = safeNext === "/dashboard" ? consumePendingAuthNext() : null;
    clearPendingAuthNext();
    window.location.replace(pendingNext ?? safeNext);
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
      <label className="block space-y-2 text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]">
        Nama lengkap
        <input
          autoComplete="name"
          className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 text-base font-normal text-[#17211e] outline-none transition focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee]"
          maxLength={120}
          minLength={2}
          name="fullName"
          required
          defaultValue={initialName}
        />
      </label>
      <label className="block space-y-2 text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]">
        Nomor WhatsApp
        <input
          autoComplete="tel"
          className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 text-base font-normal text-[#17211e] outline-none transition focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee]"
          inputMode="tel"
          name="phone"
          placeholder="0812 3456 7890"
          required
          defaultValue={initialPhone}
        />
        <span className="block text-xs font-normal text-muted-foreground">Nomor disimpan dengan awalan 62, tanpa tanda +.</span>
      </label>
      {errorMessage && (
        <p aria-live="polite" className="rounded-xl border border-[#f2c7bb] bg-[#fff0e7] px-4 py-3 text-sm text-[#a74330] dark:border-[#5a2b20] dark:bg-[#2d1814] dark:text-[#f8a998]">
          {errorMessage}
        </p>
      )}
      <button
        className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#f2c46d] px-5 font-bold text-[#271900] shadow-[0_10px_24px_-14px_#24402f] transition hover:bg-[#e2b65e] disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Menyimpan…" : "Simpan dan lanjutkan"}
      </button>
    </form>
  );
}

function normalizeIndonesianPhone(value: string) {
  const compact = value.trim().replace(/[\s().-]/g, "");
  let normalized: string;

  if (compact.startsWith("+62")) normalized = `62${compact.slice(3)}`;
  else if (compact.startsWith("62")) normalized = compact;
  else if (compact.startsWith("0")) normalized = `62${compact.slice(1)}`;
  else return null;

  return /^628[1-9]\d{7,10}$/.test(normalized) ? normalized : null;
}
