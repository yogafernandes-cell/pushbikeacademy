"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { savePendingAuthNext } from "@/lib/auth/pending-next";
import { getSafeNextPath } from "@/lib/auth/redirect";

export function GoogleAuthButton({ nextPath, mode }: { nextPath: string; mode: "login" | "register" }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const isRegister = mode === "register";

  async function startGoogleSignIn() {
    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const safeNext = getSafeNextPath(nextPath);
      savePendingAuthNext(safeNext);
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", safeNext);
      callback.searchParams.set("flow", "google");
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callback.toString() },
      });

      if (error) {
        setErrorMessage((isRegister ? "Pendaftaran" : "Masuk") + " dengan Google belum berhasil. Coba lagi.");
        setIsSubmitting(false);
      }
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <button
        className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#d9ded8] bg-white px-5 font-semibold text-[#17211e] transition hover:bg-[#f5f4ef] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#2e3d35] dark:bg-[#1b2420] dark:text-[#edf2ee] dark:hover:bg-[#222e28] pba-uiverse-btn"
        disabled={isSubmitting}
        onClick={startGoogleSignIn}
        type="button"
      >
        <GoogleMark />
        {isSubmitting ? "Menghubungkan ke Google…" : "Lanjutkan dengan Google"}
      </button>
      {errorMessage && (
        <p aria-live="polite" className="rounded-xl border border-[#f2c7bb] bg-[#fff0e7] px-4 py-3 text-sm text-[#a74330] dark:border-[#5a2b20] dark:bg-[#2d1814] dark:text-[#f8a998]">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 48 48">
      <path fill="#4285F4" d="M48 24.5c0-1.6-.1-3.1-.4-4.5H24v9h13.5c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.9 37.8 48 31.7 48 24.5Z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.8 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48Z" />
      <path fill="#FBBC05" d="M10.5 28.6a14.4 14.4 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2Z" />
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.8-6.8C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.5 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5Z" />
    </svg>
  );
}
