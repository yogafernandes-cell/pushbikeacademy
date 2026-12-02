import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireCommunityStaff } from "@/lib/communities/staff";

export const metadata: Metadata = {
  title: "Absensi | Pushbike Academy Indonesia",
};

export default function AttendancePage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat kelas…" />}>
      <AttendanceContent params={params} />
    </Suspense>
  );
}

async function AttendanceContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, canWrite } = await requireCommunityStaff(communityId);
  const { data: classes, error } = await supabase
    .from("classes")
    .select("id, name, schedule, location")
    .eq("community_id", communityId)
    .eq("is_active", true)
    .order("name");

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">Operasional komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Absensi</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Riwayat absensi tetap bisa dilihat.
          </p>
        )}

        {error ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Daftar kelas belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : classes && classes.length > 0 ? (
          <section aria-label="Pilih kelas" className="mt-8 grid gap-4 sm:grid-cols-2">
            {classes.map((classRecord) => (
              <Link
                className="rounded-2xl border border-border bg-card p-5 transition hover:border-primary/40 hover:shadow-sm sm:p-6"
                href={`/communities/${communityId}/attendance/${classRecord.id}`}
                key={classRecord.id}
              >
                <h2 className="font-semibold">{classRecord.name}</h2>
                {(classRecord.schedule || classRecord.location) && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {[classRecord.schedule, classRecord.location].filter(Boolean).join(" · ")}
                  </p>
                )}
                <span className="mt-5 inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground">
                  Buka absensi
                </span>
              </Link>
            ))}
          </section>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">Belum ada kelas aktif</p>
            <p className="mt-1 text-sm text-muted-foreground">Admin perlu membuat kelas atau mengaktifkannya terlebih dahulu.</p>
          </div>
        )}
      </div>
    </main>
  );
}
