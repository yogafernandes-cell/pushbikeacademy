import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformAnnouncementsManager, type PlatformAnnouncementItem } from "./platform-announcements-manager";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";

export const metadata: Metadata = {
  title: "Pengumuman Platform | Pushbike Academy Indonesia",
};

export default function PlatformAnnouncementsPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat pengumuman platform…" />}>
      <PlatformAnnouncementsContent />
    </Suspense>
  );
}

async function PlatformAnnouncementsContent() {
  const { supabase, userId } = await requirePlatformAdmin();
  const { data: rows, error } = await supabase
    .from("platform_announcements")
    .select("id, title, content, is_active, created_at")
    .order("created_at", { ascending: false });

  const announcements: PlatformAnnouncementItem[] = (rows ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    isActive: r.is_active,
    createdAt: r.created_at,
  }));

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-5 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto w-full max-w-7xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <Link className="text-xs font-semibold uppercase tracking-[0.16em] text-primary" href="/platform/communities">
              Mode Super Admin
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Pengumuman Global Platform</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" href="/platform/communities">
              Kembali
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <PlatformAdminNavigation active="settings" />

        {error ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Pengumuman belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
          </p>
        ) : (
          <PlatformAnnouncementsManager announcements={announcements} userId={userId} />
        )}
      </div>
    </main>
  );
}
