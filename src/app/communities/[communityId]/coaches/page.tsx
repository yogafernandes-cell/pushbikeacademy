import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "Rekap Coach | Pushbike Academy Indonesia",
};

export default function CoachesSummaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat rekap coach…" />}
    >
      <CoachesSummaryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CoachesSummaryContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const { month: monthParam } = await searchParams;

  // Determine selected month (default: current month in WIB)
  const nowInJakarta = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date()); // "YYYY-MM"
  const selectedMonth = /^\d{4}-\d{2}$/.test(monthParam ?? "") ? monthParam! : nowInJakarta;
  const monthStart = `${selectedMonth}-01`;
  // Last day of month
  const [year, month] = selectedMonth.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const monthEnd = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;

  const monthLabel = new Date(`${monthStart}T00:00:00Z`).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase.from("communities").select("id, name").eq("id", communityId).maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .in("role", ["admin", "coach"]),
  ]);

  const isAdmin = memberships?.some((m) => m.role === "admin") ?? false;
  const isCoach = memberships?.some((m) => m.role === "coach") ?? false;
  if (!community || (!isAdmin && !isCoach)) notFound();

  const [{ data: coachMembers }, { data: classes }, { data: sessions }] = await Promise.all([
    supabase
      .from("memberships")
      .select("user_id, profiles(full_name, phone)")
      .eq("community_id", communityId)
      .eq("role", "coach"),
    supabase
      .from("classes")
      .select("id, name, coach_user_id")
      .eq("community_id", communityId),
    supabase
      .from("sessions")
      .select("id, class_id, session_date, actual_coach_user_id")
      .eq("community_id", communityId)
      .gte("session_date", monthStart)
      .lte("session_date", monthEnd)
      .order("session_date", { ascending: false }),
  ]);

  const classCoachMap = new Map<string, string | null>(
    (classes ?? []).map((c) => [c.id, c.coach_user_id])
  );
  const classNameMap = new Map<string, string>(
    (classes ?? []).map((c) => [c.id, c.name])
  );

  const sessionCountByCoach = new Map<string, number>();
  const substituteCountByCoach = new Map<string, number>();

  for (const s of sessions ?? []) {
    const defaultCoach = classCoachMap.get(s.class_id) ?? null;
    const effectiveCoach = s.actual_coach_user_id ?? defaultCoach;
    if (effectiveCoach) {
      sessionCountByCoach.set(
        effectiveCoach,
        (sessionCountByCoach.get(effectiveCoach) ?? 0) + 1
      );
      if (s.actual_coach_user_id && s.actual_coach_user_id !== defaultCoach) {
        substituteCountByCoach.set(
          effectiveCoach,
          (substituteCountByCoach.get(effectiveCoach) ?? 0) + 1
        );
      }
    }
  }

  const visibleCoaches = isAdmin
    ? (coachMembers ?? [])
    : (coachMembers ?? []).filter((m) => m.user_id === userId);

  const visibleSessions = isAdmin
    ? (sessions ?? [])
    : (sessions ?? []).filter((s) => {
        const defaultCoach = classCoachMap.get(s.class_id) ?? null;
        return (s.actual_coach_user_id ?? defaultCoach) === userId;
      });

  return (
    <main className="min-h-screen bg-[#fbfaf7] px-4 py-6 text-[#17211e] dark:bg-[#0f1512] dark:text-[#edf2ee] sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke {community.name}</BackLink>
            <h1 className="mt-1 text-2xl font-bold text-[#17211e] dark:text-[#edf2ee]">
              {isAdmin ? "Rekap Mengajar Coach" : "Rekap Mengajar Saya"}
            </h1>
            <p className="text-sm text-[#748078] dark:text-[#9aa89e]">
              {isAdmin
                ? "Jumlah pertemuan yang diampu masing-masing coach, termasuk sesi sebagai coach pengganti."
                : "Jumlah pertemuan yang Anda ampu pada bulan terpilih, termasuk sesi sebagai coach pengganti."}
            </p>
          </div>
          <ThemeToggle />
        </div>

        {/* Filter bulan */}
        <form className="flex flex-wrap items-end gap-3" method="get">
          <label className="grid gap-1.5 text-sm font-medium text-[#17211e] dark:text-[#edf2ee]">
            Bulan
            <input
              className="h-10 rounded-xl border border-[#e5e2db] bg-white px-3 text-sm dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#edf2ee]"
              defaultValue={selectedMonth}
              name="month"
              type="month"
            />
          </label>
          <button
            className="h-10 rounded-xl bg-[#17211e] px-4 text-sm font-medium text-white transition hover:opacity-85 dark:bg-[#edf2ee] dark:text-[#17211e]"
            type="submit"
          >
            Tampilkan
          </button>
        </form>

        <p className="text-sm font-semibold text-[#17211e] dark:text-[#edf2ee]">
          Rekap bulan <span className="text-[#356389] dark:text-[#7db3dd]">{monthLabel}</span>
          {" · "}
          <span className="font-normal text-[#748078] dark:text-[#9aa89e]">{visibleSessions.length} sesi tercatat</span>
        </p>

        {visibleCoaches.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Belum ada coach terdaftar di komunitas ini.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleCoaches.map((m) => {
              const prof = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
              const total = sessionCountByCoach.get(m.user_id) ?? 0;
              const subs = substituteCountByCoach.get(m.user_id) ?? 0;
              const visibleCoaches = isAdmin
    ? (coachMembers ?? [])
    : (coachMembers ?? []).filter((m) => m.user_id === userId);

  const visibleSessions = isAdmin
    ? (sessions ?? [])
    : (sessions ?? []).filter((s) => {
        const defaultCoach = classCoachMap.get(s.class_id) ?? null;
        return (s.actual_coach_user_id ?? defaultCoach) === userId;
      });

  return (
                <div
                  key={m.user_id}
                  className="rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-[#17211e] dark:text-[#edf2ee]">
                        {prof?.full_name || "Coach"}
                      </h2>
                      <p className="text-xs text-[#748078] dark:text-[#9aa89e]">{prof?.phone || "-"}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-[#17211e] dark:text-[#edf2ee]">{total}</p>
                      <p className="text-[11px] text-[#748078] dark:text-[#9aa89e]">sesi bulan ini</p>
                    </div>
                  </div>
                  {subs > 0 && (
                    <p className="mt-2 text-xs text-[#356389] dark:text-[#7db3dd]">
                      Termasuk {subs} sesi sebagai coach pengganti
                    </p>
                  )}
                  {total === 0 && (
                    <p className="mt-2 text-xs text-[#748078] dark:text-[#9aa89e]">
                      Tidak ada sesi pada bulan ini.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-[#17211e] dark:text-[#edf2ee]">
            Riwayat Sesi – {monthLabel}
          </h2>
          {visibleSessions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#dcd8cf] bg-white px-4 py-6 text-center text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
              Belum ada sesi tercatat pada bulan ini.
            </p>
          ) : (
            <div className="space-y-2">
              {visibleSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e2db] bg-white px-4 py-2.5 text-xs dark:border-[#28352e] dark:bg-[#161f1b]"
                >
                  <span className="font-medium text-[#17211e] dark:text-[#edf2ee]">
                    {classNameMap.get(s.class_id) ?? "Kelas"}
                  </span>
                  <span className="text-[#748078] dark:text-[#9aa89e]">{s.session_date}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
