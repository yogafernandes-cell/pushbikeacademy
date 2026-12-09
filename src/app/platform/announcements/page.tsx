import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { PlatformAdminShell } from "@/components/platform-admin-shell";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformAnnouncementsManager, type PlatformAnnouncementItem } from "./platform-announcements-manager";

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
    <PlatformAdminShell
      active="settings"
      description="Terbitkan pengumuman global untuk seluruh komunitas."
      label="Super Admin — Pengumuman"
      title="Pengumuman Global Platform"
    >
      {error ? (
        <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Pengumuman belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
        </p>
      ) : (
        <PlatformAnnouncementsManager announcements={announcements} userId={userId} />
      )}
    </PlatformAdminShell>
  );
}
