import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AccountPageShell, AccountPageSkeleton } from "@/components/account-page-shell";
import { getSafeNextPath } from "@/lib/auth/redirect";

export const metadata: Metadata = {
  title: "Daftar | Pushbike Academy Indonesia",
};

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense fallback={<AccountPageSkeleton label="Memuat halaman pendaftaran…" />}>
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RegisterContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <AccountPageShell
      description="Daftarkan akun untuk mengelola komunitas pushbike Anda. Coach dan orang tua Rider mendaftar melalui undangan dari admin komunitas."
      eyebrow="Pushbike Academy Indonesia"
      title="Buat akun baru"
    >
      <AuthForm mode="register" nextPath={getSafeNextPath(params.next)} />
    </AccountPageShell>
  );
}
