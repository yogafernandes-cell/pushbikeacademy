import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { GoogleAuthButton } from "@/components/google-auth-button";
import { AccountPageShell, AccountPageSkeleton } from "@/components/account-page-shell";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Masuk | Pushbike Academy Indonesia",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invited?: string; next?: string }>;
}) {
  return (
    <Suspense fallback={<AccountPageSkeleton label="Memuat halaman masuk…" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invited?: string; next?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (authData?.claims.sub) {
    redirect(getSafeNextPath(params.next));
  }

  return (
    <AccountPageShell
      backHref="/"
      backLabel="Kembali ke landing page"
      description="Gunakan akun Google yang terhubung dengan Pushbike Academy."
      eyebrow="Selamat datang kembali"
      title="Lanjutkan dengan akun Google"
    >
        <LoginFeedback error={params.error} invited={params.invited === "1"} />
        <GoogleAuthButton mode="login" nextPath={getSafeNextPath(params.next)} />
    </AccountPageShell>
  );
}

function LoginFeedback({
  error,
  invited,
}: {
  error?: string;
  invited: boolean;
}) {
  if (invited) {
    return (
      <p className="mt-5 rounded-xl border border-[#d5e5d1] bg-[#eff5ee] px-4 py-3 text-sm text-[#426c47] dark:border-[#2c4430] dark:bg-[#1a291e] dark:text-[#9bd598]">
        Undangan email sudah dikonfirmasi. Lanjutkan dengan Google memakai alamat email yang menerima undangan.
      </p>
    );
  }
  if (error !== "auth_callback" && error !== "oauth_error" && error !== "invitation_error") return null;

  return (
    <p className="mt-5 rounded-xl border border-[#f2c7bb] bg-[#fff0e7] px-4 py-3 text-sm text-[#a74330] dark:border-[#5a2b20] dark:bg-[#2d1814] dark:text-[#f8a998]">
      {error === "oauth_error"
        ? "Masuk dengan Google belum selesai. Coba lagi."
        : error === "invitation_error"
          ? "Tautan undangan sudah dipakai atau kedaluwarsa. Minta admin mengirim undangan baru."
          : "Tautan verifikasi atau undangan sudah dipakai atau kedaluwarsa. Minta admin mengirim undangan baru."}
    </p>
  );
}
