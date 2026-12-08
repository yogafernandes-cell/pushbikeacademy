import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSafeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Aktifkan undangan | Pushbike Academy Indonesia" };

export default function SetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat…" />}>
      <SetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const supabase = await createClient();
  const nextPath = getSafeNextPath((await searchParams).next);
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return redirect("/login?next=" + encodeURIComponent(nextPath));

  // Compatibility for invitation emails that were sent before the Google-only flow.
  const { error } = await supabase.auth.signOut();
  if (error) return redirect("/login?error=invitation_error&next=" + encodeURIComponent(nextPath));
  return redirect("/login?invited=1&next=" + encodeURIComponent(nextPath));
}
