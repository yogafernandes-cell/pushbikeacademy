import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { CompleteProfileForm } from "@/components/complete-profile-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOut } from "@/app/actions/auth";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lengkapi profil | Pushbike Academy Indonesia" };

export default function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat profil…" />}>
      <CompleteProfileContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CompleteProfileContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const supabase = await createClient();
  const [{ data: userData }, params] = await Promise.all([
    supabase.auth.getUser(),
    searchParams,
  ]);
  const user = userData.user;
  if (!user) {
    const nextPath = getSafeNextPath(params.next);
    redirect("/login?next=" + encodeURIComponent(nextPath));
  }

  const safePath = getSafeNextPath(params.next);
  const nextPath = safePath === "/complete-profile" ? "/dashboard" : safePath;
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.full_name?.trim() && profile.phone?.trim()) redirect(nextPath);

  const fullNameMetadata = typeof user.user_metadata?.full_name === "string"
    ? user.user_metadata.full_name.trim()
    : "";
  const nameMetadata = typeof user.user_metadata?.name === "string"
    ? user.user_metadata.name.trim()
    : "";
  const initialName = profile?.full_name?.trim() || fullNameMetadata || nameMetadata;

  return (
    <main className="community-theme flex min-h-screen items-center justify-center bg-background px-5 py-10 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">Pushbike Academy Indonesia</p>
          <ThemeToggle />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Lengkapi profil Anda</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Isi nama dan nomor WhatsApp agar komunitas bisa menghubungi Anda.
        </p>
        <CompleteProfileForm
          initialName={initialName}
          initialPhone={profile?.phone ?? ""}
          nextPath={nextPath}
          userId={user.id}
        />
        <form action={signOut} className="mt-4">
          <button className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" type="submit">
            Keluar dari akun
          </button>
        </form>
      </section>
    </main>
  );
}
