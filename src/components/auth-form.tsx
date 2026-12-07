"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { GoogleAuthButton } from "@/components/google-auth-button";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/client";

type AuthFormProps = {
  mode: "login" | "register";
  nextPath: string;
};

export function AuthForm({ mode, nextPath }: AuthFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const isRegister = mode === "register";
  const safeNextPath = getSafeNextPath(nextPath);
  const authSwitchHref = `${isRegister ? "/login" : "/register"}?next=${encodeURIComponent(safeNextPath)}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const fullName = String(formData.get("fullName") ?? "").trim();
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (isRegister && password !== confirmPassword) {
      setErrorMessage("Konfirmasi kata sandi belum cocok.");
      return;
    }
    setIsSubmitting(true);

    try {
      const supabase = createClient();

      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: getCallbackUrl(safeNextPath),
          },
        });

        if (error) {
          setErrorMessage("Pendaftaran belum berhasil. Periksa email dan kata sandi, lalu coba lagi.");
          return;
        }

        if (data.session) {
          router.replace(safeNextPath);
          router.refresh();
          return;
        }

        setSuccessMessage("Periksa email Anda untuk menyelesaikan pendaftaran.");
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setErrorMessage("Email atau kata sandi belum cocok.");
        return;
      }

      router.replace(safeNextPath);
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <GoogleAuthButton nextPath={safeNextPath} />
      <div className="my-6 flex items-center gap-4 text-xs text-[#748078] dark:text-[#9aa89e]">
        <span className="h-px flex-1 bg-[#e9ede6] dark:bg-[#28352e]" />
        <span>atau gunakan email</span>
        <span className="h-px flex-1 bg-[#e9ede6] dark:bg-[#28352e]" />
      </div>
      <form className="space-y-4 sm:space-y-5" onSubmit={handleSubmit}>
      {isRegister && (
        <label className="block space-y-2 text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]">
          Nama lengkap
          <input
            autoComplete="name"
            className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 text-base font-normal text-[#17211e] outline-none transition placeholder:text-[#9aa39b] focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:placeholder:text-[#66776c]"
            maxLength={120}
            name="fullName"
            placeholder="Nama Anda"
            required
          />
        </label>
      )}

      <label className="block space-y-2 text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]">
        Email
        <input
          autoComplete="email"
          className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 text-base font-normal text-[#17211e] outline-none transition placeholder:text-[#9aa39b] focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:placeholder:text-[#66776c]"
          name="email"
          placeholder="nama@email.com"
          required
          type="email"
        />
      </label>

      <div className="space-y-2">
        <label className="block text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]" htmlFor="auth-password">
          Kata sandi
        </label>
        <div className="relative">
          <input
            autoComplete={isRegister ? "new-password" : "current-password"}
            className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 pr-12 text-base font-normal text-[#17211e] outline-none transition placeholder:text-[#9aa39b] focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:placeholder:text-[#66776c]"
            id="auth-password"
            minLength={8}
            name="password"
            placeholder="Minimal 8 karakter"
            required
            type={showPassword ? "text" : "password"}
          />
          <button
            aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-r-xl text-[#748078] transition hover:text-[#17211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e76245] dark:text-[#9aa89e] dark:hover:text-[#edf2ee]"
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
          </button>
        </div>
      </div>

      {isRegister && (
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]" htmlFor="auth-confirm-password">
            Konfirmasi kata sandi
          </label>
          <div className="relative">
            <input
              autoComplete="new-password"
              className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 pr-12 text-base font-normal text-[#17211e] outline-none transition placeholder:text-[#9aa39b] focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:placeholder:text-[#66776c]"
              id="auth-confirm-password"
              minLength={8}
              name="confirmPassword"
              placeholder="Ulangi kata sandi"
              required
              type={showConfirmPassword ? "text" : "password"}
            />
            <button
              aria-label={showConfirmPassword ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"}
              aria-pressed={showConfirmPassword}
              className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-r-xl text-[#748078] transition hover:text-[#17211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e76245] dark:text-[#9aa89e] dark:hover:text-[#edf2ee]"
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              type="button"
            >
              {showConfirmPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <p aria-live="polite" className="rounded-xl border border-[#f2c7bb] bg-[#fff0e7] px-4 py-3 text-sm text-[#a74330] dark:border-[#5a2b20] dark:bg-[#2d1814] dark:text-[#f8a998]">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p aria-live="polite" className="rounded-xl border border-[#d5e5d1] bg-[#eff5ee] px-4 py-3 text-sm text-[#426c47] dark:border-[#2c4430] dark:bg-[#1a291e] dark:text-[#9bd598]">
          {successMessage}
        </p>
      )}

      <button
        className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#f2c46d] px-5 font-bold text-[#271900] shadow-[0_10px_24px_-14px_#24402f] transition hover:bg-[#e2b65e] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Memproses…" : isRegister ? "Buat akun" : "Masuk"}
      </button>

      <p className="text-center text-sm text-[#748078] dark:text-[#9aa89e]">
        {isRegister ? "Sudah punya akun? " : "Belum punya akun? "}
        <Link className="font-bold text-[#d65337] underline-offset-4 hover:underline dark:text-[#f08b5c]" href={authSwitchHref}>
          {isRegister ? "Masuk" : "Daftar"}
        </Link>
      </p>

      <p className="border-t border-[#edf0eb] pt-4 text-center text-xs leading-5 text-[#748078] dark:border-[#28352e] dark:text-[#9aa89e]">
        Dengan melanjutkan, Anda menyetujui{" "}
        <Link className="font-semibold text-[#46534d] underline underline-offset-4 hover:text-[#e76245] dark:text-[#d3dfd6]" href="/terms">
          Syarat Layanan
        </Link>{" "}
        dan{" "}
        <Link className="font-semibold text-[#46534d] underline underline-offset-4 hover:text-[#e76245] dark:text-[#d3dfd6]" href="/privacy">
          Kebijakan Privasi
        </Link>{" "}
        (Part of{" "}
        <a
          className="font-semibold text-[#46534d] underline underline-offset-4 hover:text-[#e76245] dark:text-[#d3dfd6]"
          href="https://racepushbike.com"
          rel="noopener noreferrer"
          target="_blank"
        >
          racepushbike.com
        </a>
        ).
      </p>
      </form>
    </>
  );
}

function getCallbackUrl(nextPath: string) {
  const callback = new URL("/auth/callback", window.location.origin);
  callback.searchParams.set("next", nextPath);
  return callback.toString();
}
