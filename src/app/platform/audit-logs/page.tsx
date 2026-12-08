import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";

export const metadata: Metadata = {
  title: "Log Audit Platform | Pushbike Academy Indonesia",
};

const ACTION_LABELS: Record<string, string> = {
  approve_plan_request: "Setujui permintaan paket",
  reject_plan_request: "Tolak permintaan paket",
  update_community_status_plan: "Ubah status / paket komunitas",
  extend_trial: "Perpanjang trial 30 hari",
  archive_community: "Arsipkan komunitas",
  restore_community: "Pulihkan komunitas",
  toggle_public_registration_approval: "Ubah persetujuan pendaftaran publik",
  transfer_community_owner: "Transfer owner komunitas",
};

export default function PlatformAuditLogsPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat log audit…" />}>
      <PlatformAuditLogsContent />
    </Suspense>
  );
}

async function PlatformAuditLogsContent() {
  const { supabase } = await requirePlatformAdmin();
  const { data: logs, error } = await supabase
    .from("platform_audit_logs")
    .select("id, actor_user_id, action, target_community_id, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  const actorIds = [...new Set((logs ?? []).map((l) => l.actor_user_id).filter((id): id is string => Boolean(id)))];
  const communityIds = [...new Set((logs ?? []).map((l) => l.target_community_id).filter((id): id is string => Boolean(id)))];

  const [{ data: profiles }, { data: communities }] = await Promise.all([
    actorIds.length > 0 ? supabase.from("profiles").select("id, full_name").in("id", actorIds) : { data: [] },
    communityIds.length > 0 ? supabase.from("communities").select("id, name").in("id", communityIds) : { data: [] },
  ]);

  const actorNameById = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const communityNameById = new Map((communities ?? []).map((c) => [c.id, c.name]));

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-5 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto w-full max-w-7xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <Link className="text-xs font-semibold uppercase tracking-[0.16em] text-primary" href="/platform/communities">
              Mode Super Admin
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Log Audit Aktivitas</h1>
            <p className="mt-1 text-sm text-muted-foreground">100 catatan aksi sensitif terbaru (permanen).</p>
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
            Log audit belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
          </p>
        ) : !logs || logs.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Belum ada catatan aktivitas Super Admin.
          </p>
        ) : (
          <div className="mt-6 space-y-3">
            {logs.map((log) => (
              <article className="rounded-2xl border border-border bg-card p-4" key={log.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold sm:text-base">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Oleh: {log.actor_user_id ? (actorNameById.get(log.actor_user_id) || "Super Admin") : "Sistem"}
                      {log.target_community_id && ` · Komunitas: ${communityNameById.get(log.target_community_id) ?? log.target_community_id}`}
                    </p>
                  </div>
                  <time className="text-xs text-muted-foreground" dateTime={log.created_at}>
                    {new Date(log.created_at).toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Jakarta",
                    })}
                  </time>
                </div>
                {log.metadata && Object.keys(log.metadata as Record<string, unknown>).length > 0 && (
                  <p className="mt-2 break-all rounded-lg bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">
                    {JSON.stringify(log.metadata)}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
