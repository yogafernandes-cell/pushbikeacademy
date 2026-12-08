import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import {
  ArrowRight,
  BadgeCheck,
  Bike,
  BookOpen,
  Building2,
  ChartNoAxesColumnIncreasing,
  Check,
  ClipboardList,
  Clock3,
  CreditCard,
  Home,
  Megaphone,
  MoreHorizontal,
  Plus,
  Receipt,
  Settings,
} from "lucide-react";
import { CommunityApprovalQuickAction, type PlatformCommunity } from "./community-control";
import { PlatformCommunitiesView } from "./platform-communities-view";
import { PlanRequestControl } from "./plan-request-control";

export const metadata: Metadata = {
  title: "Panel Super Admin | Pushbike Academy Indonesia",
};

export default function PlatformCommunitiesPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat komunitas…" />}>
      <PlatformCommunitiesContent />
    </Suspense>
  );
}

async function PlatformCommunitiesContent() {
  const { supabase } = await requirePlatformAdmin();
  const now = new Date();
  const jakartaParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = jakartaParts.find((part) => part.type === "year")?.value ?? "2026";
  const month = jakartaParts.find((part) => part.type === "month")?.value ?? "01";
  const monthStart = `${year}-${month}-01`;
  const monthEnd = new Date(Date.UTC(Number(year), Number(month), 1)).toISOString().slice(0, 10);
  const monthLabel = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", month: "long" })
    .format(now)
    .toLocaleUpperCase("id-ID");
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(now);

  const [
    { data: communities, error },
    { data: memberships },
    { data: requests },
    { data: plans },
    { data: activeStudents },
    { data: monthlyPayments, error: paymentError },
  ] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name, slug, status, plan, trial_ends_at, subscription_ends_at, created_at, archived_at, approved_at, public_registration_requested_at, public_registration_rejected_at, public_registration_enabled, settings")
      .order("created_at", { ascending: false }),
    supabase.from("memberships").select("community_id, user_id, role"),
    supabase.from("subscription_plan_requests").select("id, community_id, requested_plan, duration_months, monthly_price_idr_snapshot, created_at").eq("status", "pending").order("created_at"),
    supabase.from("subscription_plans").select("code, name, max_riders, max_coaches"),
    supabase.from("students").select("community_id").eq("is_active", true),
    supabase
      .from("platform_subscription_payments")
      .select("amount_idr")
      .gte("paid_at", monthStart)
      .lt("paid_at", monthEnd),
  ]);

  const userIds = [...new Set((memberships ?? []).map((membership) => membership.user_id))];
  const { data: profiles } = userIds.length > 0
    ? await supabase.from("profiles").select("id, full_name, phone").in("id", userIds)
    : { data: [] };

  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const activeRidersByCommunity = new Map<string, number>();
  for (const student of activeStudents ?? []) {
    activeRidersByCommunity.set(
      student.community_id,
      (activeRidersByCommunity.get(student.community_id) ?? 0) + 1,
    );
  }

  const communityMembers = new Map<
    string,
    { count: number; coachCount: number; adminNames: string[]; adminOptions: Array<{ userId: string; name: string }>; adminPhones: string[] }
  >();
  for (const membership of memberships ?? []) {
    const entry = communityMembers.get(membership.community_id) ?? {
      count: 0,
      coachCount: 0,
      adminNames: [],
      adminOptions: [],
      adminPhones: [],
    };
    entry.count += 1;
    if (membership.role === "coach") entry.coachCount += 1;
    if (membership.role === "admin") {
      const profile = profileById.get(membership.user_id);
      const adminName = profile?.full_name?.trim() || "Nama belum diisi";
      entry.adminNames.push(adminName);
      entry.adminOptions.push({ userId: membership.user_id, name: adminName });
      if (profile?.phone?.trim()) entry.adminPhones.push(profile.phone.trim());
    }
    communityMembers.set(membership.community_id, entry);
  }

  const planByCode = new Map((plans ?? []).map((plan) => [plan.code, plan]));
  const communityNames = new Map((communities ?? []).map((community) => [community.id, community.name]));
  const mappedCommunities: PlatformCommunity[] = (communities ?? []).map((community) => {
    const memberInfo = communityMembers.get(community.id) ?? {
      count: 0,
      coachCount: 0,
      adminNames: [],
      adminOptions: [],
      adminPhones: [],
    };
    const planInfo = planByCode.get(community.plan);
    const settings = community.settings && typeof community.settings === "object" && !Array.isArray(community.settings)
      ? community.settings as Record<string, unknown>
      : {};

    return {
      id: community.id,
      name: community.name,
      slug: community.slug,
      status: community.status as PlatformCommunity["status"],
      plan: community.plan,
      trial_ends_at: community.trial_ends_at,
      subscription_ends_at: community.subscription_ends_at,
      created_at: community.created_at,
      archived_at: community.archived_at,
      approved_at: community.approved_at,
      public_registration_requested_at: community.public_registration_requested_at,
      public_registration_rejected_at: community.public_registration_rejected_at,
      public_registration_enabled: community.public_registration_enabled,
      count: memberInfo.count,
      activeRiders: activeRidersByCommunity.get(community.id) ?? 0,
      coachCount: memberInfo.coachCount,
      maxRiders: planInfo?.max_riders ?? null,
      maxCoaches: planInfo?.max_coaches ?? null,
      adminNames: memberInfo.adminNames,
      adminOptions: memberInfo.adminOptions,
      adminPhones: memberInfo.adminPhones,
      contactPhone: typeof settings.contact_phone === "string" && settings.contact_phone.trim() ? settings.contact_phone.trim() : null,
      trainingLocation: typeof settings.training_location === "string" && settings.training_location.trim() ? settings.training_location.trim() : null,
    };
  });

  const pendingApprovals = mappedCommunities.filter((community) =>
    !community.archived_at && !community.approved_at && community.public_registration_requested_at,
  );
  const expiredCommunities = mappedCommunities.filter((community) => !community.archived_at && community.status === "expired");
  const activeRiderCount = mappedCommunities.reduce(
    (total, community) => total + (community.archived_at ? 0 : community.activeRiders),
    0,
  );
  const monthlyRevenue = (monthlyPayments ?? []).reduce((total, payment) => total + Number(payment.amount_idr), 0);
  const needsActionCount = pendingApprovals.length + expiredCommunities.length + (requests?.length ?? 0);
  const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

  return (
    <main
      className="min-h-[100dvh] bg-[#121714] px-3 py-4 text-slate-100 sm:px-6 sm:py-8"
      style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.08) 1px, transparent 1px)", backgroundSize: "16px 16px" }}
    >
      <div className="mx-auto w-full max-w-[420px] lg:max-w-none">
        <p className="mb-3 px-1 text-sm font-semibold tracking-wide text-slate-300">Super Admin — Beranda</p>
        <div className="community-theme relative min-h-[calc(100dvh_-_4.5rem)] overflow-hidden rounded-2xl bg-background text-foreground shadow-2xl lg:min-h-[calc(100dvh_-_7rem)] lg:rounded-3xl">
          <div className="px-3 pb-28 pt-3 sm:px-4 lg:px-8 lg:pb-10 lg:pt-6">
            <header className="flex items-center justify-between border-b border-border pb-3">
              <Link aria-label="Beranda Super Admin" className="flex items-center gap-2" href="/platform/communities">
                <BrandLogo size="sm" />
              </Link>
              <ThemeToggle />
            </header>

            <nav aria-label="Navigasi Super Admin" className="hidden items-center gap-2 border-b border-border py-3 lg:flex">
              <Link aria-current="page" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#173b2b] px-4 text-sm font-bold text-white" href="/platform/communities"><Home className="size-4" />Beranda</Link>
              <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground" href="#community-list"><Building2 className="size-4" />Klub</Link>
              <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground" href="/platform/plans"><CreditCard className="size-4" />Paket</Link>
              <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground" href="/platform/billing"><ChartNoAxesColumnIncreasing className="size-4" />Laporan</Link>
              <details className="group relative ml-auto">
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden"><Settings className="size-4" />Atur</summary>
                <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-border bg-card p-2 shadow-xl">
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/announcements"><Megaphone className="size-4" />Pengumuman</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/exercises"><ClipboardList className="size-4" />Bank latihan</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/templates"><BookOpen className="size-4" />Template kurikulum</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/platform/audit-logs"><MoreHorizontal className="size-4" />Log audit</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted" href="/dashboard?stay=1"><Bike className="size-4" />Komunitas saya</Link>
                  <form action={signOut}><button className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-destructive hover:bg-muted" type="submit">Keluar</button></form>
                </div>
              </details>
            </nav>

            <section aria-labelledby="platform-heading" className="mt-3 flex items-center justify-between gap-2 lg:mt-6">
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold tracking-tight lg:text-3xl" id="platform-heading">Pusat Platform</h1>
                <p className="truncate text-[10px] text-muted-foreground">Nasional · {dateLabel}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted px-2 py-1 text-[9px] font-bold lg:px-3 lg:py-2 lg:text-xs">
                <BadgeCheck className="size-3 text-primary lg:size-4" /> Super Admin
              </span>
            </section>

            <div className="mt-3 grid gap-5 lg:mt-6 lg:grid-cols-2 lg:gap-6">
            <section aria-labelledby="saas-summary-heading" className="rounded-2xl bg-[#173b2b] p-3 text-white shadow-sm lg:p-6">
              <p className="text-[8px] font-bold uppercase tracking-[0.14em] text-[#e8c878]">Ringkasan SaaS · {monthLabel}</p>
              <h2 className="mt-1 text-2xl font-extrabold leading-none tracking-tight lg:mt-3 lg:text-4xl" id="saas-summary-heading">
                {mappedCommunities.length} Komunitas
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-2.5 lg:mt-6 lg:gap-6 lg:pt-4">
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-wide text-white/70">Rider aktif</p>
                  <p className="mt-0.5 text-sm font-bold lg:mt-1 lg:text-xl">{activeRiderCount.toLocaleString("id-ID")} Rider</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-wide text-white/70">Langganan</p>
                  <p className="mt-0.5 truncate text-sm font-bold lg:mt-1 lg:text-xl">
                    {paymentError ? "Belum tersedia" : money.format(monthlyRevenue)}
                  </p>
                  <p className="mt-0.5 text-[8px] text-white/60">Pembayaran bulan ini</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 lg:mt-5 lg:max-w-xl lg:gap-3">
                <Link className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg bg-[#f1c66c] px-2 text-[10px] font-bold text-[#211b10] transition hover:brightness-95 lg:min-h-12 lg:gap-2 lg:text-sm" href="/communities/new">
                  <Plus className="size-3.5" /> Tambah Klub
                </Link>
                <Link className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg bg-white px-2 text-[10px] font-bold text-[#1a211c] transition hover:bg-slate-100 lg:min-h-12 lg:gap-2 lg:text-sm" href="/platform/billing">
                  <Receipt className="size-3.5" /> Tagihan SaaS
                </Link>
              </div>
            </section>

            <section aria-labelledby="attention-heading">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[9px] font-extrabold uppercase tracking-[0.12em] lg:text-sm" id="attention-heading">Perlu tindakan</h2>
                <span className="grid size-4 place-items-center rounded-full bg-[#e8583e] text-[9px] font-bold text-white lg:size-6 lg:text-xs">{needsActionCount}</span>
              </div>

              {error ? (
                <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  Daftar komunitas belum dapat dimuat. Coba muat ulang halaman.
                </p>
              ) : needsActionCount === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-[#d9e8dd] bg-[#f3faf5] p-3 text-xs text-[#315d3e]">
                  <Check className="size-4" /> Tidak ada tindakan yang menunggu.
                </div>
              ) : (
                <div className="space-y-2">
                  {pendingApprovals.slice(0, 2).map((community) => (
                    <article className="rounded-xl border border-[#eee7db] bg-card p-2.5 shadow-sm lg:p-4" key={community.id}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-[11px] font-extrabold lg:text-sm">{community.name}</h3>
                          <p className="mt-0.5 truncate text-[9px] text-muted-foreground lg:text-xs">
                            {community.trainingLocation || community.adminNames[0] || `/${community.slug}`} · Meminta pendaftaran wali
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff1dc] px-2 py-1 text-[8px] font-bold text-[#92540b] lg:text-[10px]">
                          <Clock3 className="size-3" /> Menunggu
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#eee7db] pt-2 lg:mt-3 lg:pt-3">
                        <p className="text-[9px] text-muted-foreground lg:text-xs">Periksa kesiapan pendaftaran wali</p>
                        <CommunityApprovalQuickAction communityId={community.id} />
                      </div>
                    </article>
                  ))}

                  {expiredCommunities.slice(0, 2).map((community) => (
                    <article className="rounded-xl border border-[#eee7db] bg-card p-2.5 shadow-sm lg:p-4" key={community.id}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-[11px] font-extrabold lg:text-sm">{community.name}</h3>
                          <p className="mt-0.5 truncate text-[9px] text-muted-foreground lg:text-xs">
                            Paket {community.plan} · {community.subscription_ends_at
                              ? `berakhir ${new Date(community.subscription_ends_at).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })}`
                              : "masa langganan berakhir"}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ffebe6] px-2 py-1 text-[8px] font-bold text-[#ae3924] lg:text-[10px]">
                          <Clock3 className="size-3" /> Berakhir
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#eee7db] pt-2 lg:mt-3 lg:pt-3">
                        <p className="text-[9px] text-muted-foreground lg:text-xs">Akses komunitas baca saja</p>
                        <Link className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-[#eadfcd] px-2 text-[9px] font-bold lg:min-h-9 lg:px-3 lg:text-xs" href="/platform/billing">
                          <Receipt className="size-3" /> Tagih
                        </Link>
                      </div>
                    </article>
                  ))}

                  {requests?.length ? (
                    <div className="space-y-2">
                      {requests.map((request) => (
                        <PlanRequestControl
                          communityName={communityNames.get(request.community_id) ?? "Komunitas"}
                          createdAt={request.created_at}
                          durationMonths={request.duration_months}
                          key={request.id}
                          planName={planByCode.get(request.requested_plan)?.name ?? request.requested_plan}
                          requestId={request.id}
                          totalPrice={request.monthly_price_idr_snapshot * request.duration_months}
                        />
                      ))}
                    </div>
                  ) : null}

                  {pendingApprovals.length > 2 || expiredCommunities.length > 2 ? (
                    <Link className="block py-1 text-center text-[10px] font-bold text-primary" href="#community-list">
                      Lihat semua komunitas <ArrowRight className="ml-1 inline size-3" />
                    </Link>
                  ) : null}
                </div>
              )}
            </section>

            {error ? null : (
              <PlatformCommunitiesView communities={mappedCommunities} plans={(plans ?? []).map((plan) => ({ code: plan.code, name: plan.name }))} />
            )}
            </div>
          </div>

          <nav aria-label="Navigasi Super Admin" className="fixed bottom-3 left-1/2 z-40 w-[calc(100%_-_1.5rem)] max-w-[420px] -translate-x-1/2 rounded-2xl border border-[#e7e1d6] bg-card/95 px-2 pt-1.5 shadow-[0_8px_28px_rgba(0,0,0,.14)] backdrop-blur lg:hidden" style={{ paddingBottom: "calc(0.375rem + env(safe-area-inset-bottom))" }}>
            <div className="flex items-stretch justify-around">
              <Link aria-current="page" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-[#d84d32]" href="/platform/communities">
                <Home className="size-4" /><span>Beranda</span>
              </Link>
              <Link className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground" href="#community-list">
                <Building2 className="size-4" /><span>Klub</span>
              </Link>
              <Link className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground" href="/platform/plans">
                <CreditCard className="size-4" /><span>Paket</span>
              </Link>
              <Link className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground" href="/platform/billing">
                <ChartNoAxesColumnIncreasing className="size-4" /><span>Laporan</span>
              </Link>
              <details className="group relative flex flex-1 justify-center">
                <summary className="flex min-h-12 cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold text-muted-foreground [&::-webkit-details-marker]:hidden">
                  <Settings className="size-4" /><span>Atur</span>
                </summary>
                <div className="absolute bottom-full right-0 mb-3 w-56 rounded-xl border border-border bg-card p-2 shadow-xl">
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/platform/announcements"><Megaphone className="size-4" />Pengumuman</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/platform/exercises"><ClipboardList className="size-4" />Bank latihan</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/platform/templates"><BookOpen className="size-4" />Template kurikulum</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/platform/audit-logs"><MoreHorizontal className="size-4" />Log audit</Link>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-muted" href="/dashboard?stay=1"><Bike className="size-4" />Komunitas saya</Link>
                  <form action={signOut}>
                    <button className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-destructive hover:bg-muted" type="submit">Keluar</button>
                  </form>
                </div>
              </details>
            </div>
          </nav>
        </div>
      </div>
    </main>
  );
}
