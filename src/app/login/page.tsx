import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { AuthForm } from "@/components/auth-form";
import { AccountPageShell, AccountPageSkeleton } from "@/components/account-page-shell";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Masuk | Pushbike Academy Indonesia",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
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
  searchParams: Promise<{ error?: string; next?: string }>;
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
      description="Kelola akademi dan komunitas pushbike Anda."
      eyebrow="Selamat datang kembali"
      title="Masuk ke akun"
    >
        <LoginError error={params.error} />
        <AuthForm mode="login" nextPath={getSafeNextPath(params.next)} />
    </AccountPageShell>
  );
}

function LoginError({
  error,
}: {
  error?: string;
}) {
  if (error !== "auth_callback" && error !== "oauth_error") return null;

  return (
    <p className="mt-5 rounded-xl border border-[#f2c7bb] bg-[#fff0e7] px-4 py-3 text-sm text-[#a74330] dark:border-[#5a2b20] dark:bg-[#2d1814] dark:text-[#f8a998]">
      {error === "oauth_error"
        ? "Masuk dengan Google belum selesai. Coba lagi atau masuk dengan email."
        : "Tautan verifikasi atau undangan sudah dipakai atau kedaluwarsa. Coba masuk jika akun Anda sudah aktif, atau minta admin mengirim undangan baru."}
    </p>
  );
}
