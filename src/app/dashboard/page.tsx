import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import { PageLoader } from "@/components/page-loader";
import { BrandLogo } from "@/components/brand-logo";
import { DashboardHeaderMenu } from "@/components/dashboard-header-menu";
import { selectWorkspace } from "@/app/actions/workspace";
import { PlanRequestControl } from "@/app/platform/communities/plan-request-control";
import { createClient } from "@/lib/supabase/server";
import { getTrialState, type CommunityStatus } from "@/lib/trial";

export const metadata: Metadata = {
  title: "Komunitas | Pushbike Academy Indonesia",
};

type WorkspaceChoice = {
  id: string;
  mode: "platform" | "admin" | "coach" | "parent" | "guest_coach";
  communityId?: string;
  role: string;
  title: string;
  description: string;
  href: string;
};

function getSevenDaysFromNowIso() {
  return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat komunitas…" />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  await connection();
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;

  if (!userId) redirect("/login");

  const [{ data: memberships, error }, { data: platformAdmin }, { data: canCreateTrial }] = await Promise.all([
    supabase
      .from("memberships")
      .select("community_id, role")
      .eq("user_id", userId),
    supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.rpc("can_create_trial_community"),
    supabase.rpc("claim_my_coaching_clinic_guest_access"),
  ]);
  const { data: assignedClinics } = await supabase.rpc("get_my_assigned_coaching_clinics");
  const canCreateCommunity = canCreateTrial !== false;

  const communityIds = [...new Set(memberships?.map((membership) => membership.community_id) ?? [])];
  const { data: communities } = communityIds.length > 0
    ? await supabase
      .from("communities")
      .select("id, name, slug, logo_url, status, plan, trial_ends_at, subscription_ends_at")
      .in("id", communityIds)
      .order("name")
    : { data: [] };

  const rolesByCommunity = new Map<string, string[]>();
  for (const membership of memberships ?? []) {
    const existing = rolesByCommunity.get(membership.community_id) ?? [];
    if (!existing.includes(membership.role)) existing.push(membership.role);
    rolesByCommunity.set(membership.community_id, existing);
  }

  const isParentOnly = Boolean(memberships?.length && memberships.every((m) => m.role === "parent"));
  const workspaceChoices: WorkspaceChoice[] = [];

  if (platformAdmin) {
    workspaceChoices.push({
      id: "platform-admin",
      mode: "platform",
      role: "Super Admin",
      title: "Panel platform",
      description: "Atur komunitas, paket langganan, dan fitur platform.",
      href: "/platform/communities",
    });
  }

  for (const community of communities ?? []) {
    const roles = rolesByCommunity.get(community.id) ?? [];
    if (roles.includes("admin")) {
      workspaceChoices.push({
        id: `admin-${community.id}`,
        mode: "admin",
        communityId: community.id,
        role: "Admin komunitas",
        title: community.name,
        description: "Atur Rider, kelas, pendaftaran, iuran, dan pengaturan komunitas.",
        href: `/communities/${community.id}`,
      });
    }
    if (roles.includes("coach")) {
      workspaceChoices.push({
        id: `coach-${community.id}`,
        mode: "coach",
        communityId: community.id,
        role: "Coach",
        title: community.name,
        description: "Buka jadwal, absensi, penilaian, dan catatan latihan.",
        href: `/communities/${community.id}`,
      });
    }
    if (roles.includes("parent")) {
      workspaceChoices.push({
        id: `parent-${community.id}`,
        mode: "parent",
        communityId: community.id,
        role: "Orang tua / Wali",
        title: community.name,
        description: "Lihat progres Rider, jadwal, kehadiran, dan tagihan.",
        href: `/communities/${community.id}`,
      });
    }
  }

  if (Array.isArray(assignedClinics) && assignedClinics.length > 0) {
    workspaceChoices.push({
      id: "guest-coach-clinics",
      mode: "guest_coach",
      role: "Coach tamu",
      title: "Coaching Clinic",
      description: `Atur kehadiran, rubrik, dan laporan ${assignedClinics.length} clinic yang ditugaskan.`,
      href: "/coach/clinics",
    });
  }

  if (workspaceChoices.length === 1) {
    redirect(workspaceChoices[0].href);
  }

  if (workspaceChoices.length > 1) {
    return (
      <main className="community-theme min-h-screen bg-background px-4 py-3 text-foreground sm:px-8 sm:py-5">
        <div className="mx-auto max-w-4xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <header className="flex items-center justify-between gap-3 py-1">
            <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold tracking-tight" href="/dashboard">
              <BrandLogo size="sm" />
            </Link>
            <DashboardHeaderMenu
              isParentOnly={isParentOnly}
              isPlatformAdmin={Boolean(platformAdmin)}
              pendingPlanRequestsCount={0}
            />
          </header>

          <section className="mx-auto max-w-3xl pt-10 sm:pt-16">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-primary">Ruang kerja</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Masuk sebagai apa?</h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Akun Anda punya beberapa akses. Pilih halaman yang ingin dibuka.
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              {workspaceChoices.map((choice) => (
                <form action={selectWorkspace} key={choice.id}>
                  <input name="mode" type="hidden" value={choice.mode} />
                  {choice.communityId && <input name="communityId" type="hidden" value={choice.communityId} />}
                  <button
                    className="group flex min-h-36 w-full flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left transition hover:border-primary/50 hover:bg-muted/40"
                    type="submit"
                  >
                    <span>
                      <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                        {choice.role}
                      </span>
                      <span className="mt-3 block text-lg font-extrabold tracking-tight">{choice.title}</span>
                      <span className="mt-1 block text-sm leading-5 text-muted-foreground">{choice.description}</span>
                    </span>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary">
                      Masuk <ArrowRight className="transition group-hover:translate-x-1" size={16} />
                    </span>
                  </button>
                </form>
              ))}
            </div>
          </section>
        </div>
      </main>
    );
  }

  const { count: ownedChildProfilesCount } = workspaceChoices.length === 0 && !platformAdmin
    ? await supabase
      .from("children")
      .select("id", { count: "exact", head: true })
      .eq("owner_user_id", userId)
      .is("archived_at", null)
    : { count: 0 };
  const isUnlinkedGuardian = (ownedChildProfilesCount ?? 0) > 0;

  // Efficient count-only queries for Super Admin KPIs
  const sevenDaysIso = getSevenDaysFromNowIso();
  const [
    { count: totalCommunitiesCount },
    { count: pendingPlanRequestsCount },
    { count: pendingApprovalCount },
    { count: expiringTrialCount },
  ] = platformAdmin
      ? await Promise.all([
        supabase.from("communities").select("id", { count: "exact", head: true }),
        supabase
          .from("subscription_plan_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        supabase
          .from("communities")
          .select("id", { count: "exact", head: true })
          .is("archived_at", null)
          .is("approved_at", null),
        supabase
          .from("communities")
          .select("id", { count: "exact", head: true })
          .is("archived_at", null)
          .eq("status", "trial")
          .lte("trial_ends_at", sevenDaysIso),
      ])
      : [{ count: 0 }, { count: 0 }, { count: 0 }, { count: 0 }];

  // Fetch up to 5 pending plan requests for quick review (S5)
  let quickRequests: Array<{ id: string; communityName: string; planName: string; createdAt: string; durationMonths: number; totalPrice: number }> = [];
  if (platformAdmin && (pendingPlanRequestsCount ?? 0) > 0) {
    const [{ data: reqRows }, { data: planRows }] = await Promise.all([
      supabase
        .from("subscription_plan_requests")
        .select("id, community_id, requested_plan, duration_months, monthly_price_idr_snapshot, created_at, communities(name)")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(5),
      supabase.from("subscription_plans").select("code, name"),
    ]);
    const planMap = new Map((planRows ?? []).map((p) => [p.code, p]));
    quickRequests = (reqRows ?? []).map((r) => {
      const comm = Array.isArray(r.communities) ? r.communities[0] : r.communities;
      return {
        id: r.id,
        communityName: comm?.name ?? "Komunitas",
        planName: planMap.get(r.requested_plan)?.name ?? r.requested_plan,
        createdAt: r.created_at,
        durationMonths: r.duration_months,
        totalPrice: r.monthly_price_idr_snapshot * r.duration_months,
      };
    });
  }
  return (
    <main className="community-theme min-h-screen bg-background px-4 py-3 text-foreground sm:px-8 sm:py-5">
      <div className="mx-auto max-w-5xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {/* S1: Compact 1-row header */}
        <header className="flex items-center justify-between gap-3 py-1">
          <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold tracking-tight" href="/dashboard">
            <BrandLogo size="sm" />
          </Link>
          <DashboardHeaderMenu
            isParentOnly={isParentOnly}
            isPlatformAdmin={Boolean(platformAdmin)}
            pendingPlanRequestsCount={pendingPlanRequestsCount ?? 0}
          />
        </header>

        <section className="pt-3 sm:pt-6">
          {/* S2: Super Admin Panel with 2x2 actionable count strip */}
          {platformAdmin && (
            <div className="mb-7 rounded-3xl bg-[#24402f] p-4 text-white dark:border dark:border-[#2f5242] sm:p-6">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#b6d6a6]">Mode Super Admin</p>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Panel Pengelola Platform</h1>
              <p className="mt-1 text-sm text-white/80">
                Pantau komunitas, kuota, dan permintaan paket dalam satu tempat.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Link
                  className="rounded-2xl border border-white/15 bg-white/10 p-3 transition hover:bg-white/15"
                  href="/platform/communities"
                >
                  <p className="text-xs text-white/75">Total komunitas</p>
                  <p className="mt-1 text-xl font-extrabold">{totalCommunitiesCount ?? 0}</p>
                </Link>
                <Link
                  className="rounded-2xl border border-white/15 bg-white/10 p-3 transition hover:bg-white/15"
                  href="/platform/communities#plan-requests"
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs text-white/75">Permintaan paket</p>
                    {(pendingPlanRequestsCount ?? 0) > 0 && (
                      <span className="rounded-full bg-[#f2c46d] px-1.5 py-0.5 text-[10px] font-bold text-[#271900]">
                        {pendingPlanRequestsCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xl font-extrabold">{pendingPlanRequestsCount ?? 0}</p>
                </Link>
                <Link
                  className="rounded-2xl border border-white/15 bg-white/10 p-3 transition hover:bg-white/15"
                  href="/platform/communities"
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs text-white/75">Perlu approval</p>
                    {(pendingApprovalCount ?? 0) > 0 && (
                      <span className="rounded-full bg-[#f2c46d] px-1.5 py-0.5 text-[10px] font-bold text-[#271900]">
                        {pendingApprovalCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xl font-extrabold">{pendingApprovalCount ?? 0}</p>
                </Link>
                <Link
                  className="rounded-2xl border border-white/15 bg-white/10 p-3 transition hover:bg-white/15"
                  href="/platform/communities"
                >
                  <p className="text-xs text-white/75">Trial ≤ 7 hari</p>
                  <p className="mt-1 text-xl font-extrabold">{expiringTrialCount ?? 0}</p>
                </Link>
              </div>

              <div className="mt-4">
                <Link
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f2c46d] px-4 text-sm font-bold text-[#271900] transition hover:bg-[#ffda8c] sm:w-auto"
                  href="/platform/communities"
                >
                  Buka Atur Komunitas <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          )}

          {/* S5: Quick pending plan requests */}
          {platformAdmin && quickRequests.length > 0 && (
            <div className="mb-7 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold tracking-tight sm:text-lg">
                  Permintaan paket menunggu ({pendingPlanRequestsCount})
                </h2>
                <Link className="text-xs font-semibold text-primary hover:underline" href="/platform/communities#plan-requests">
                  Lihat semua
                </Link>
              </div>
              <div className="space-y-3">
                {quickRequests.map((req) => (
                  <PlanRequestControl
                    communityName={req.communityName}
                    createdAt={req.createdAt}
                  durationMonths={req.durationMonths}
                    key={req.id}
                    planName={req.planName}
                    requestId={req.id}
                  totalPrice={req.totalPrice}
                  />
                ))}
              </div>
            </div>
          )}

          {/* S3: Clear context separation for user's own communities */}
          <div className={platformAdmin ? "border-t border-border pt-6" : ""}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-primary">Ruang Anda</p>
                <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Komunitas Anda</h2>
                <p className="mt-1 text-sm text-muted-foreground">Pilih komunitas untuk membuka menu operasional.</p>
              </div>
              {canCreateCommunity ? (
                <Link
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:bg-muted"
                  href="/communities/new"
                >
                  <Plus size={16} /> Buat komunitas
                </Link>
              ) : (
                <p className="max-w-sm text-right text-xs leading-5 text-muted-foreground">
                  Jatah trial gratis satu komunitas per akun sudah digunakan.
                </p>
              )}
            </div>

            {error ? (
              <p className="mt-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                Daftar komunitas belum dapat dimuat. Coba muat ulang halaman.
              </p>
            ) : communities && communities.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
                {communities.map((community) => {
                  const communityRoles = rolesByCommunity.get(community.id) ?? [];
                  const trialState = getTrialState(community.status as CommunityStatus, community.trial_ends_at, community.subscription_ends_at);
                  return (
                    <Link
                      className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40 sm:p-5"
                      href={`/communities/${community.id}`}
                      key={community.id}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        {community.logo_url && (
                          <Image
                            alt=""
                            className="size-11 shrink-0 rounded-xl bg-muted object-contain p-1"
                            height={44}
                            src={community.logo_url}
                            unoptimized
                            width={44}
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-extrabold tracking-tight group-hover:text-primary sm:text-lg">
                            {community.name}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">/komunitas/{community.slug}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold capitalize text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                              {communityRoles.join(", ") || "Anggota"}
                            </span>
                            <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-foreground">
                              {trialState.label}
                            </span>
                            <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium capitalize text-muted-foreground">
                              Paket: {community.plan}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="shrink-0 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" size={18} />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-6 text-center sm:p-10">
                <h3 className="text-base font-extrabold">
                  {isUnlinkedGuardian ? "Akun wali belum terhubung ke komunitas" : "Belum terhubung ke komunitas"}
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                  {isUnlinkedGuardian
                    ? "Buka tautan pendaftaran Rider yang diberikan admin komunitas. Setelah Rider terdaftar, komunitas akan muncul di dashboard Anda."
                    : canCreateCommunity
                      ? "Jika Anda wali Rider, buka tautan pendaftaran dari admin untuk mendaftarkan Rider. Setelah terdaftar, komunitas akan muncul di sini. Jika Anda pengelola komunitas, buat komunitas pertama untuk memulai trial 30 hari."
                      : "Jika Anda wali Rider, buka tautan pendaftaran dari admin untuk mendaftarkan Rider. Setelah terdaftar, komunitas akan muncul di sini. Untuk membuat komunitas berbayar, hubungi Super Admin."}
                </p>
                {canCreateCommunity && !isUnlinkedGuardian && (
                  <Link
                    className="mt-5 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-4 text-sm font-semibold transition hover:bg-muted"
                    href="/communities/new"
                  >
                    <Plus size={16} /> Buat komunitas
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
