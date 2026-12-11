import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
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
  const activeWindowStartIso = new Date(nowMs - 2 * 60 * 60 * 1000).toISOString();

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
      .gte("starts_at", activeWindowStartIso)
      .order("starts_at", { ascending: true })
      .limit(10),
  ]);
  const hasNoUpcomingTrainings = !trainingError && (trainings?.length ?? 0) === 0;

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl space-y-4 pb-4">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Operasional komunitas" title="Absensi" description="Lihat pertemuan kelas dan tambah kehadiran Rider." stickyBrand />

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Riwayat absensi tetap bisa dilihat.
          </p>
        )}

        <section aria-label="Absensi QR jadwal latihan" className="rounded-2xl bg-[#21452f] p-3.5 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">Absensi QR Jadwal Latihan</h2>
              <p className="mt-0.5 text-xs text-white/75">Tampilkan QR langsung untuk jadwal latihan hari ini atau mendatang.</p>
            </div>
            {!hasNoUpcomingTrainings && (
              <Link
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]"
                href={`/communities/${communityId}/training`}
              >
                <CalendarDays aria-hidden="true" size={16} />
                Atur jadwal latihan
              </Link>
            )}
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
                  <article className="rounded-2xl border border-border bg-card p-5 text-foreground" key={training.id}>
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
            <div className="rounded-2xl border border-dashed border-white/20 bg-white/5 p-5 text-center">
              <p className="font-medium">Belum ada jadwal latihan aktif hari ini atau mendatang</p>
              <p className="mt-1 text-xs leading-5 text-white/75">Buat jadwal di menu Jadwal Latihan jika ingin memakai konfirmasi hadir dan absensi QR jadwal.</p>
            </div>
          )}
        </section>

        {hasNoUpcomingTrainings && (
          <div className="flex justify-end">
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]"
              href={`/communities/${communityId}/training`}
            >
              <CalendarDays aria-hidden="true" size={16} />
              Atur jadwal latihan
            </Link>
          </div>
        )}

        <section aria-label="Absensi per Kelas" className="rounded-2xl border border-[#eee7db] bg-white p-3.5 shadow-sm dark:border-border dark:bg-card sm:p-4">
          <div className="mb-3">
            <h2 className="text-base font-extrabold">Absensi per Kelas</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Pilih kelas untuk mencatat kehadiran atau menampilkan QR sesi hari ini.</p>
          </div>

          {error ? (
            <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              Daftar kelas belum dapat dimuat. Coba muat ulang halaman.
            </p>
          ) : classes && classes.length > 0 ? (
            <div aria-label="Pilih kelas" className="grid gap-3 sm:grid-cols-2">
              {classes.map((classRecord) => (
                <Link
                  className="rounded-2xl border border-[#eae4d9] bg-[#faf9f6] p-4 transition hover:border-primary/40 hover:bg-white hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-border dark:bg-muted/30 dark:hover:bg-card sm:p-5"
                  href={`/communities/${communityId}/attendance/${classRecord.id}`}
                  key={classRecord.id}
                >
                  <h3 className="font-extrabold">{classRecord.name}</h3>
                  {(classRecord.schedule || classRecord.location) && (
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {[classRecord.schedule, classRecord.location].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  <span className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
                    Buka absensi
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#d8d1c5] bg-[#faf9f6] p-6 text-center dark:border-border dark:bg-muted/30">
              <p className="font-medium">Belum ada kelas aktif</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Admin perlu membuat kelas atau mengaktifkannya terlebih dahulu.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
