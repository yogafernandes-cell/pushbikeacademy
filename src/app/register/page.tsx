import type { Metadata } from "next";
import { Suspense } from "react";
import { GoogleAuthButton } from "@/components/google-auth-button";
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
  const nextPath = getSafeNextPath(params.next);
  const isCommunityRegistration = /^\/communities\/[^/]+\/register(?:[?#]|$)/.test(nextPath);
  return (
    <AccountPageShell
      backHref="/"
      backLabel="Kembali ke landing page"
      description={isCommunityRegistration
        ? "Gunakan akun Google untuk melanjutkan sebagai wali. Setelah masuk, Anda akan kembali ke formulir pendaftaran Rider."
        : "Gunakan akun Google untuk membuat atau membuka akun Pushbike Academy. Coach dan wali memakai alamat Google yang menerima undangan komunitas."}
      eyebrow="Pushbike Academy Indonesia"
      title="Lanjutkan dengan akun Google"
    >
      <GoogleAuthButton mode="register" nextPath={nextPath} />
    </AccountPageShell>
  );
}
