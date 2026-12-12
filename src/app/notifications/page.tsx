import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PushNotificationSettings } from "@/components/push-notification-settings";
import { PageLoader } from "@/components/page-loader";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Notifikasi | Pushbike Academy Indonesia",
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat pengaturan notifikasi…" />}>
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  await connection();
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login?next=%2Fnotifications");

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6">
      <Link className="text-sm font-semibold text-primary hover:underline" href="/dashboard">
        Kembali ke beranda
      </Link>
      <header className="mt-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-primary">Pengaturan akun</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Notifikasi & aplikasi</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
          Aktifkan pemberitahuan jadwal latihan, pengingat, tagihan, dan status pembayaran.
        </p>
      </header>
      <PushNotificationSettings
        userId={userId}
        vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? ""}
      />
    </main>
  );
}
