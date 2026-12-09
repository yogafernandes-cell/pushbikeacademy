import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
import { CommunityTrainingCheckinQr } from "@/components/community-training-checkin-qr";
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
  const nowDate = new Date();
  const nowMs = nowDate.getTime();
  const todayJakarta = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(nowDate);
  const todayStartIso = new Date(`${todayJakarta}T00:00:00+07:00`).toISOString();

  const [{ data: classes, error }, { data: trainings, error: trainingError }] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name, schedule, location")
      .eq("community_id", communityId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("community_trainings")
      .select("id, title, starts_at, location")
      .eq("community_id", communityId)
      .is("cancelled_at", null)
      .gte("starts_at", todayStartIso)
      .order("starts_at", { ascending: true })
      .limit(10),
  ]);

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Operasional komunitas" title="Absensi" description="Lihat pertemuan kelas dan catat kehadiran Rider." />

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Riwayat absensi tetap bisa dilihat.
          </p>
        )}

        <section aria-label="Absensi QR jadwal latihan" className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Absensi QR Jadwal Latihan</h2>
              <p className="text-sm text-muted-foreground">Tampilkan QR langsung untuk jadwal latihan hari ini atau mendatang.</p>
            </div>
            <Link
              className="inline-flex min-h-10 items-center rounded-xl border border-border bg-card px-4 text-sm font-medium transition hover:bg-muted"
              href={`/communities/${communityId}/training`}
            >
              Kelola jadwal latihan
            </Link>
          </div>

          {trainingError ? (
            <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              Jadwal latihan belum dapat dimuat. Coba muat ulang halaman.
            </p>
          ) : trainings && trainings.length > 0 ? (
            <div className="grid gap-4">
              {trainings.map((training) => {
                const startsMs = Date.parse(training.starts_at);
                const isCheckinOpen = nowMs >= startsMs && nowMs < startsMs + 2 * 60 * 60 * 1000;
                const isExpired = nowMs >= startsMs + 2 * 60 * 60 * 1000;
                const formattedDate = new Intl.DateTimeFormat("id-ID", {
                  timeZone: "Asia/Jakarta",
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(training.starts_at));
                const formattedTime = new Intl.DateTimeFormat("id-ID", {
                  timeZone: "Asia/Jakarta",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(training.starts_at));
                return (
                  <article className="rounded-2xl border border-border bg-card p-5" key={training.id}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold">{training.title}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {formattedDate} WIB{training.location ? ` · ${training.location}` : ""}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isCheckinOpen
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          : isExpired
                            ? "bg-muted text-muted-foreground"
                            : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100"
                      }`}>
                        {isCheckinOpen ? "QR Aktif" : isExpired ? "Ditutup" : "Belum dimulai"}
                      </span>
                    </div>
                    {canWrite && isCheckinOpen ? (
                      <CommunityTrainingCheckinQr
                        communityId={communityId}
                        startsAt={training.starts_at}
                        trainingId={training.id}
                      />
                    ) : canWrite && !isExpired ? (
                      <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
                        Tombol QR absensi otomatis aktif saat latihan dimulai pukul {formattedTime} WIB (berlaku 2 jam).
                      </p>
                    ) : canWrite ? (
                      <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
                        Sesi check-in QR sudah ditutup (2 jam setelah jadwal mulai).
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-center">
              <p className="font-medium">Belum ada jadwal latihan aktif hari ini atau mendatang</p>
              <p className="mt-1 text-sm text-muted-foreground">Buat jadwal di menu Jadwal Latihan jika ingin memakai konfirmasi hadir dan absensi QR jadwal.</p>
            </div>
          )}
        </section>

        <section aria-label="Absensi per kelas" className="mt-10">
          <h2 className="text-lg font-semibold">Absensi per Kelas</h2>
          <p className="mt-1 text-sm text-muted-foreground">Pilih kelas untuk mencatat kehadiran atau menampilkan QR sesi hari ini.</p>
        </section>

        {error ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Daftar kelas belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : classes && classes.length > 0 ? (
          <section aria-label="Pilih kelas" className="mt-4 grid gap-4 sm:grid-cols-2">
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
