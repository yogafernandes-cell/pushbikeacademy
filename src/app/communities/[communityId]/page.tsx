import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import {
  ArrowRight,
  Bike,
  BookOpenCheck,
  Check,
  ChevronRight,
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  CreditCard,
  Heart,
  Landmark,
  MapPin,
  Megaphone,
  NotebookPen,
  Package,
  Settings,
  Trophy,
  UserCheck,
  UserCog,
  UsersRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/components/logout-button";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isCommunityOwner } from "@/lib/communities/owner";
import { getGuardianStudentIds } from "@/lib/communities/guardians";
import { getTrialState, type CommunityStatus } from "@/lib/trial";
import { communityWorkspaceRoleLabel, getActiveCommunityWorkspaceRole } from "@/lib/workspace-context";

export const metadata: Metadata = {
  title: "Komunitas | Pushbike Academy Indonesia",
};

function getWeekStartIso() {
  return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
}

function formatIdr(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function getDaysOverdue(dueDate: string, today: string) {
  const dueAt = Date.parse(`${dueDate}T00:00:00Z`);
  const todayAt = Date.parse(`${today}T00:00:00Z`);
  return Math.max(1, Math.floor((todayAt - dueAt) / 86_400_000));
}

function getStudentAge(birthDate: string | null, today: string) {
  if (!birthDate) return null;
  const birth = new Date(`${birthDate}T00:00:00Z`);
  const current = new Date(`${today}T00:00:00Z`);
  let age = current.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday = current.getUTCMonth() < birth.getUTCMonth()
    || (current.getUTCMonth() === birth.getUTCMonth() && current.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 ? `${age} thn` : null;
}

function buildInvoiceReminderUrl(phone: string | null, name: string, title: string, amount: number, dueDate: string) {
  if (!phone) return null;
  const rawPhone = phone.trim();
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return null;
  const normalizedPhone = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62") || rawPhone.startsWith("+")
      ? digits
      : digits.startsWith("8")
        ? `62${digits}`
        : digits;
  const dueLabel = new Date(`${dueDate}T00:00:00Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const message = `Halo, kami mengingatkan iuran ${title} untuk Rider ${name} sebesar ${formatIdr(amount)} yang jatuh tempo ${dueLabel}.`;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

export default function CommunityPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat komunitas…" />}>
      <CommunityContent params={params} />
    </Suspense>
  );
}

async function CommunityContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const [{ data: community }, { data: memberships }] = await Promise.all([
    supabase
      .from("communities")
      .select("id, name, slug, logo_url, status, trial_started_at, trial_ends_at, subscription_ends_at, settings")
      .eq("id", communityId)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", userId)
  ]);

  if (!community || !memberships?.length) notFound();
  const availableRoles = memberships.map((membership) => membership.role);
  const activeRole = await getActiveCommunityWorkspaceRole(communityId, availableRoles);
  if (!activeRole) redirect("/dashboard");
  const isAdmin = activeRole === "admin";
  const isCoach = activeRole === "coach";
  const isStaff = activeRole === "admin" || activeRole === "coach";
  const isParent = activeRole === "parent";
  const roles = communityWorkspaceRoleLabel(activeRole);

  const trialState = getTrialState(community.status as CommunityStatus, community.trial_ends_at, community.subscription_ends_at);
  const route = `/communities/${communityId}`;

  const weekStartIso = getWeekStartIso();
  const todayJakarta = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const pendingInvitationsPromise = isAdmin
    ? (async () => {
        const [{ data: invitedCoaches }, { data: guardianInvitations }, adminClient] = await Promise.all([
          supabase
            .from("memberships")
            .select("user_id")
            .eq("community_id", communityId)
            .eq("role", "coach"),
          supabase
            .from("student_guardians")
            .select("parent_user_id, invite_sent_at")
            .eq("community_id", communityId)
            .not("invite_sent_at", "is", null),
          Promise.resolve(createSupabaseAdminClient()),
        ]);
        const coachUserIds = [...new Set((invitedCoaches ?? []).map((member) => member.user_id))];
        const guardianUserIds = [...new Set((guardianInvitations ?? []).map((invite) => invite.parent_user_id))];
        const invitedUserIds = [...new Set([...coachUserIds, ...guardianUserIds])];
        if (!adminClient || invitedUserIds.length === 0) return 0;

        const unconfirmedUserIds = new Set<string>();
        for (let offset = 0; offset < invitedUserIds.length; offset += 10) {
          const userBatch = invitedUserIds.slice(offset, offset + 10);
          const accountResults = await Promise.all(userBatch.map(async (id) => {
            const { data } = await adminClient.auth.admin.getUserById(id);
            return { id, unconfirmed: Boolean(data.user && !data.user.email_confirmed_at) };
          }));
          for (const result of accountResults) {
            if (result.unconfirmed) unconfirmedUserIds.add(result.id);
          }
        }
        const pendingCoachCount = coachUserIds.filter((id) => unconfirmedUserIds.has(id)).length;
        const pendingGuardianCount = (guardianInvitations ?? [])
          .filter((invite) => unconfirmedUserIds.has(invite.parent_user_id)).length;
        return pendingCoachCount + pendingGuardianCount;
      })()
    : Promise.resolve(0);
  const [
    { count: activeRidersCount },
    { count: pendingRegistrationsCount },
    { count: unpaidInvoicesCount },
    { count: pendingProofInvoicesCount },
    { count: overdueInvoicesCount },
    { count: weeklyAttendanceCount },
    isOwner,
    { data: platformAnnouncements },
    pendingInvitationsCount,
  ] = await Promise.all([
    isStaff
      ? supabase
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("is_active", true)
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("registrations")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "pending_verification")
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "unpaid")
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "unpaid")
        .not("proof_path", "is", null)
      : Promise.resolve({ count: 0 }),
    isAdmin
      ? supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "unpaid")
        .is("proof_path", null)
        .lt("due_date", todayJakarta)
      : Promise.resolve({ count: 0 }),
    isStaff
      ? supabase
        .from("attendances")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "present")
        .gte("created_at", weekStartIso)
      : Promise.resolve({ count: 0 }),
    isAdmin ? isCommunityOwner(supabase, communityId, userId) : Promise.resolve(false),
    isAdmin
      ? supabase
          .from("platform_announcements")
          .select("id, title, content")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(2)
      : Promise.resolve({ data: [] }),
    pendingInvitationsPromise,
  ]);

  type AdminInvoiceRow = {
    id: string;
    student_id: string;
    title: string;
    amount: number;
    due_date: string;
    proof_path: string | null;
  };
  type AdminTrainingRow = {
    id: string;
    title: string;
    details: string;
    starts_at: string;
    location: string;
  };
  type AdminTrainingParticipantRow = {
    training_id: string;
    rsvp_status: string;
    attendance_status: string | null;
    field_category: string | null;
  };
  type AdminCashTransactionRow = {
    id: string;
    type: "income" | "expense";
    amount: number;
    category: string;
    description: string;
    transaction_date: string;
    invoice_id: string | null;
  };
  type AdminStudentRow = {
    id: string;
    name: string;
    birth_date: string | null;
    current_level_id: string | null;
    parent_user_id: string | null;
  };

  const monthStart = `${todayJakarta.slice(0, 7)}-01`;
  const [monthYear, monthNumber] = monthStart.split("-").map(Number);
  const monthEnd = `${todayJakarta.slice(0, 7)}-${String(new Date(Date.UTC(monthYear, monthNumber, 0)).getUTCDate()).padStart(2, "0")}`;
  const monthLabel = new Date(`${monthStart}T00:00:00Z`).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
  const todayStartIso = new Date(`${todayJakarta}T00:00:00+07:00`).toISOString();
  const tomorrowStartIso = new Date(new Date(todayStartIso).getTime() + 24 * 60 * 60 * 1000).toISOString();
  const activeTrainingCutoffIso = new Date(new Date().getTime() - 2 * 60 * 60 * 1000).toISOString();
  const activeTodayStartIso = activeTrainingCutoffIso > todayStartIso ? activeTrainingCutoffIso : todayStartIso;
  const todayJakartaDate = new Date(`${todayJakarta}T00:00:00Z`);
  const daysSinceMonday = (todayJakartaDate.getUTCDay() + 6) % 7;
  const weekStartDate = new Date(todayJakartaDate.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000);
  const weekEndDate = new Date(weekStartDate.getTime() + 7 * 24 * 60 * 60 * 1000);
  const weekStartJakarta = weekStartDate.toISOString().slice(0, 10);
  const weekEndJakarta = weekEndDate.toISOString().slice(0, 10);
  const weeklyTrainingStartIso = new Date(`${weekStartJakarta}T00:00:00+07:00`).toISOString();
  const weeklyTrainingEndIso = new Date(`${weekEndJakarta}T00:00:00+07:00`).toISOString();
  const todayLabel = new Date(`${todayJakarta}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const todayCommunityLabel = new Date(`${todayJakarta}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  let monthlyInvoiceRows: { student_id: string; status: string; amount: number }[] = [];
  let overdueInvoiceRows: AdminInvoiceRow[] = [];
  let proofInvoiceRows: AdminInvoiceRow[] = [];
  let recentCashInvoiceRows: AdminInvoiceRow[] = [];
  let recentCashRows: AdminCashTransactionRow[] = [];
  let todayTrainingRows: AdminTrainingRow[] = [];
  let weeklyTrainingCount = 0;
  let trainingParticipantRows: AdminTrainingParticipantRow[] = [];
  let adminStudentRows: AdminStudentRow[] = [];
  let guardianRows: { student_id: string; parent_user_id: string; created_at: string }[] = [];
  let guardianPhones = new Map<string, string | null>();
  let levelNames = new Map<string, string>();
  let cashBalance = 0;
  let adminDashboardLoadError = false;
  let monthlyInvoiceLoadError = false;
  let cashBalanceLoadError = false;
  let recentCashLoadError = false;

  if (isAdmin) {
    const [monthlyResult, overdueResult, proofResult, trainingResult, weeklyTrainingResult, cashResult, recentCashResult] = await Promise.all([
      supabase
        .from("invoices")
        .select("student_id, status, amount")
        .eq("community_id", communityId)
        .gte("due_date", monthStart)
        .lte("due_date", monthEnd)
        .neq("status", "void"),
      supabase
        .from("invoices")
        .select("id, student_id, title, amount, due_date, proof_path")
        .eq("community_id", communityId)
        .eq("status", "unpaid")
        .is("proof_path", null)
        .lt("due_date", todayJakarta)
        .order("due_date", { ascending: true })
        .limit(4),
      supabase
        .from("invoices")
        .select("id, student_id, title, amount, due_date, proof_path")
        .eq("community_id", communityId)
        .eq("status", "unpaid")
        .not("proof_path", "is", null)
        .order("created_at", { ascending: false })
        .limit(4),
      supabase
        .from("community_trainings")
        .select("id, title, details, starts_at, location")
        .eq("community_id", communityId)
        .is("cancelled_at", null)
        .gt("starts_at", activeTodayStartIso)
        .lt("starts_at", tomorrowStartIso)
        .order("starts_at", { ascending: true }),
      supabase
        .from("community_trainings")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .is("cancelled_at", null)
        .gte("starts_at", weeklyTrainingStartIso)
        .lt("starts_at", weeklyTrainingEndIso),
      isAdmin
        ? supabase
          .from("cash_transactions")
          .select("type, amount")
          .eq("community_id", communityId)
        : Promise.resolve({ data: [], error: null }),
      isAdmin
        ? supabase
          .from("cash_transactions")
          .select("id, type, amount, category, description, transaction_date, invoice_id")
          .eq("community_id", communityId)
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(3)
        : Promise.resolve({ data: [], error: null }),
    ]);

    monthlyInvoiceRows = monthlyResult.data ?? [];
    overdueInvoiceRows = overdueResult.data ?? [];
    proofInvoiceRows = proofResult.data ?? [];
    todayTrainingRows = trainingResult.data ?? [];
    weeklyTrainingCount = weeklyTrainingResult.count ?? 0;
    recentCashRows = (recentCashResult.data ?? []) as AdminCashTransactionRow[];
    adminDashboardLoadError = Boolean(monthlyResult.error || overdueResult.error || proofResult.error || trainingResult.error || weeklyTrainingResult.error || cashResult.error || recentCashResult.error);
    monthlyInvoiceLoadError = Boolean(monthlyResult.error);
    cashBalanceLoadError = Boolean(cashResult.error);
    recentCashLoadError = Boolean(recentCashResult.error);
    for (const transaction of cashResult.data ?? []) {
      cashBalance += transaction.type === "income" ? Number(transaction.amount) : -Number(transaction.amount);
    }

    const trainingIds = todayTrainingRows.map((training) => training.id);
    if (trainingIds.length > 0) {
      const { data, error } = await supabase.rpc("get_community_training_roster", {
        p_community_id: communityId,
      });
      const selectedTrainingIds = new Set(trainingIds);
      trainingParticipantRows = ((data ?? []) as AdminTrainingParticipantRow[])
        .filter((row) => selectedTrainingIds.has(row.training_id))
        .map((row) => ({
          training_id: row.training_id,
          rsvp_status: row.rsvp_status,
          attendance_status: row.attendance_status,
          field_category: row.field_category,
        }));
      adminDashboardLoadError ||= Boolean(error);
    }

    const recentInvoiceIds = recentCashRows
      .map((transaction) => transaction.invoice_id)
      .filter((id): id is string => Boolean(id));
    if (recentInvoiceIds.length > 0) {
      const { data, error } = await supabase
        .from("invoices")
        .select("id, student_id, title, amount, due_date, proof_path")
        .eq("community_id", communityId)
        .in("id", recentInvoiceIds);
      recentCashInvoiceRows = data ?? [];
      adminDashboardLoadError ||= Boolean(error);
    }

    const dashboardInvoiceRows = [...overdueInvoiceRows, ...proofInvoiceRows, ...recentCashInvoiceRows];
    const dashboardStudentIds = [...new Set(dashboardInvoiceRows.map((invoice) => invoice.student_id))];
    if (dashboardStudentIds.length > 0) {
      const [{ data: studentData, error: studentError }, { data: guardianData, error: guardianError }] = await Promise.all([
        supabase
          .from("students")
          .select("id, name, birth_date, current_level_id, parent_user_id")
          .eq("community_id", communityId)
          .in("id", dashboardStudentIds),
        supabase
          .from("student_guardians")
          .select("student_id, parent_user_id, created_at")
          .eq("community_id", communityId)
          .in("student_id", dashboardStudentIds)
          .order("created_at", { ascending: true }),
      ]);
      adminStudentRows = studentData ?? [];
      guardianRows = guardianData ?? [];
      adminDashboardLoadError ||= Boolean(studentError || guardianError);

      const legacyParentIds = adminStudentRows
        .map((student) => student.parent_user_id)
        .filter((id): id is string => Boolean(id));
      const parentIds = [...new Set([...guardianRows.map((guardian) => guardian.parent_user_id), ...legacyParentIds])];
      const levelIds = [...new Set(adminStudentRows.map((student) => student.current_level_id).filter((id): id is string => Boolean(id)))];
      const [{ data: profileData, error: profileError }, { data: levelData, error: levelError }] = await Promise.all([
        parentIds.length > 0
          ? supabase.from("profiles").select("id, phone").in("id", parentIds)
          : Promise.resolve({ data: [], error: null }),
        levelIds.length > 0
          ? supabase.from("levels").select("id, name").in("id", levelIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      guardianPhones = new Map((profileData ?? []).map((profile) => [profile.id, profile.phone]));
      levelNames = new Map((levelData ?? []).map((level) => [level.id, level.name]));
      adminDashboardLoadError ||= Boolean(profileError || levelError);
    }
  }

  const monthlyStudents = new Map<string, boolean>();
  for (const invoice of monthlyInvoiceRows) {
    const alreadyPaid = monthlyStudents.get(invoice.student_id) ?? true;
    monthlyStudents.set(invoice.student_id, alreadyPaid && invoice.status === "paid");
  }
  const monthlyPaidRidersCount = [...monthlyStudents.values()].filter(Boolean).length;

  const [{ data: coachClasses }, { data: todaySessions }] = isCoach
    ? await Promise.all([
        supabase
          .from("classes")
          .select("id, name, schedule, location, coach_user_id")
          .eq("community_id", communityId)
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("sessions")
          .select("id, class_id, actual_coach_user_id")
          .eq("community_id", communityId)
          .eq("session_date", todayJakarta),
      ])
    : [{ data: [] }, { data: [] }];
  const coachClassById = new Map((coachClasses ?? []).map((classRecord) => [classRecord.id, classRecord]));
  const assignedCoachClasses = (coachClasses ?? []).filter((classRecord) => classRecord.coach_user_id === userId);
  const coachSessionsToday = (todaySessions ?? []).filter((session) => {
    const classRecord = coachClassById.get(session.class_id);
    return session.actual_coach_user_id === userId || classRecord?.coach_user_id === userId;
  });

  type ParentHomeStudent = { id: string; name: string; nickname: string | null; birth_date: string | null; is_active: boolean; photoUrl: string | null };
  type ParentHomeInvoice = { id: string; student_id: string; title: string; amount: number; due_date: string };
  type ParentHomeTraining = { id: string; title: string; starts_at: string; location: string | null };
  type ParentHomeRsvp = { training_id: string; student_id: string; rsvp_status: string };
  let parentHomeStudents: ParentHomeStudent[] = [];
  const parentHomeInvoices: ParentHomeInvoice[] = [];
  let parentHomeTrainings: ParentHomeTraining[] = [];
  let parentHomeRsvps: ParentHomeRsvp[] = [];
  let parentHomeLoadError = false;
  let parentStudentLoadError = false;
  let parentInvoiceLoadError = false;

  if (isParent) {
    const guardianLinks = await getGuardianStudentIds(supabase, communityId, userId);
    parentHomeLoadError ||= Boolean(guardianLinks.error);
    parentStudentLoadError ||= Boolean(guardianLinks.error);
    const linkedStudentIds = guardianLinks.studentIds;
    if (linkedStudentIds.length > 0) {
      const { data: studentRows, error: studentError } = await supabase
        .from("students")
        .select("id, name, nickname, birth_date, is_active, child_id")
        .eq("community_id", communityId)
        .in("id", linkedStudentIds)
        .order("name");
      const childIds = (studentRows ?? [])
        .map((student) => student.child_id)
        .filter((childId): childId is string => Boolean(childId));
      const { data: childRows, error: childError } = childIds.length > 0
        ? await supabase.from("children").select("id, photo_path").in("id", childIds)
        : { data: [], error: null };
      const photoEntries = await Promise.all((childRows ?? [])
        .filter((child): child is { id: string; photo_path: string } => Boolean(child.photo_path))
        .map(async (child) => {
          const { data, error } = await supabase.storage
            .from("child-photos")
            .createSignedUrl(child.photo_path, 60 * 60);
          return { childId: child.id, url: data?.signedUrl ?? null, error };
        }));
      const photoUrls = new Map(photoEntries.map((entry) => [entry.childId, entry.url]));
      parentHomeStudents = (studentRows ?? []).map((student) => ({
        id: student.id,
        name: student.name,
        nickname: student.nickname,
        birth_date: student.birth_date,
        is_active: student.is_active,
        photoUrl: student.child_id ? photoUrls.get(student.child_id) ?? null : null,
      }));
      parentHomeLoadError ||= Boolean(studentError);
      parentStudentLoadError ||= Boolean(studentError);
      parentHomeLoadError ||= Boolean(childError || photoEntries.some((entry) => entry.error));
      parentStudentLoadError ||= Boolean(childError);

      for (let offset = 0; ; offset += 1000) {
        const { data: invoiceRows, error: invoiceError } = await supabase
          .from("invoices")
          .select("id, student_id, title, amount, due_date")
          .eq("community_id", communityId)
          .eq("status", "unpaid")
          .in("student_id", linkedStudentIds)
          .order("due_date", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + 999);
        if (invoiceError) {
          parentHomeLoadError = true;
          parentInvoiceLoadError = true;
          break;
        }
        parentHomeInvoices.push(...(invoiceRows ?? []).map((invoice) => ({ ...invoice, amount: Number(invoice.amount) })));
        if (!invoiceRows || invoiceRows.length < 1000) break;
      }
    }

    const { data: trainingRows, error: trainingError } = await supabase
      .from("community_trainings")
      .select("id, title, starts_at, location")
      .eq("community_id", communityId)
      .is("cancelled_at", null)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(3);
    parentHomeTrainings = trainingRows ?? [];
    parentHomeLoadError ||= Boolean(trainingError);

    if (linkedStudentIds.length > 0 && parentHomeTrainings.length > 0) {
      const { data: rsvpRows, error: rsvpError } = await supabase
        .from("community_training_participants")
        .select("training_id, student_id, rsvp_status")
        .eq("community_id", communityId)
        .in("student_id", linkedStudentIds)
        .in("training_id", parentHomeTrainings.map((training) => training.id));
      parentHomeRsvps = rsvpRows ?? [];
      parentHomeLoadError ||= Boolean(rsvpError);
    }
  }
  type MenuItem = {
    href: string;
    title: string;
    icon: LucideIcon;
    iconStyle: string;
    badge?: number;
  };
  type MenuGroup = {
    label: string;
    items: MenuItem[];
  };

  const pendingRegBadge = (pendingRegistrationsCount ?? 0) > 0 ? (pendingRegistrationsCount ?? 0) : undefined;

  const staffGroups: MenuGroup[] = [];
  if (isAdmin) {
    const pendingProofBadge = (pendingProofInvoicesCount ?? 0) > 0 ? pendingProofInvoicesCount ?? 0 : undefined;
    staffGroups.push({
      label: "Anggota",
      items: [
        { href: `${route}/registrations`, title: "Pendaftaran", icon: UserCheck, iconStyle: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]", badge: pendingRegBadge },
        { href: `${route}/students`, title: "Rider", icon: UsersRound, iconStyle: "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]" },
        { href: `${route}/members`, title: "Coach & Wali", icon: UserCog, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
      ],
    });
    staffGroups.push({
      label: "Latihan",
      items: [
        { href: `${route}/classes`, title: "Kelas", icon: CalendarDays, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        { href: `${route}/training`, title: "Jadwal Latihan", icon: CalendarDays, iconStyle: "bg-[#eaf4e9] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
        { href: `${route}/clinics`, title: "Coaching Clinic", icon: UsersRound, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]" },
        { href: `${route}/attendance`, title: "Absensi", icon: CalendarCheck2, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        { href: `${route}/assessments`, title: "Penilaian", icon: ClipboardCheck, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
        { href: `${route}/coaching`, title: "Catatan Coach", icon: NotebookPen, iconStyle: "bg-[#faedf0] text-[#bf6376] dark:bg-[#331d22] dark:text-[#e88a9d]" },
        { href: `${route}/curriculum`, title: "Kurikulum", icon: BookOpenCheck, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      ],
    });
    staffGroups.push({
      label: "Aset",
      items: [
        { href: `${route}/inventory`, title: "Inventaris", icon: Package, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
        { href: `${route}/inventory?tab=community-borrowed`, title: "Peminjaman", icon: Package, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
      ],
    });
    const financialItems: MenuItem[] = [
      { href: `${route}/billing`, title: "Iuran", icon: WalletCards, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]", badge: pendingProofBadge },
    ];
    financialItems.push({ href: `${route}/cashbook`, title: "Kas Komunitas", icon: Landmark, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" });
    staffGroups.push({ label: "Keuangan", items: financialItems });
    const otherItems: MenuItem[] = [
      { href: `${route}/announcements`, title: "Pengumuman", icon: Megaphone, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/coaches`, title: "Rekap Coach", icon: UsersRound, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
    ];
    if (isOwner) {
      otherItems.push(
        { href: `${route}/settings`, title: "Pengaturan", icon: Settings, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        { href: `${route}/subscription`, title: "Langganan", icon: CreditCard, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]" },
      );
    }
    staffGroups.push({ label: "Lainnya", items: otherItems });
  } else if (isStaff) {
    staffGroups.push({
      label: "Latihan",
      items: [
        { href: `${route}/training`, title: "Jadwal Latihan", icon: CalendarDays, iconStyle: "bg-[#eaf4e9] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
        { href: `${route}/attendance`, title: "Absensi", icon: CalendarCheck2, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
        { href: `${route}/assessments`, title: "Penilaian", icon: ClipboardCheck, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
        { href: `${route}/coaching`, title: "Catatan Coach", icon: NotebookPen, iconStyle: "bg-[#faedf0] text-[#bf6376] dark:bg-[#331d22] dark:text-[#e88a9d]" },
        { href: `${route}/progress`, title: "Progres Rider", icon: Heart, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      ],
    });
    staffGroups.push({
      label: "Aset",
      items: [
        { href: `${route}/inventory`, title: "Inventaris", icon: Package, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
        { href: `${route}/inventory?tab=community-borrowed`, title: "Peminjaman", icon: Package, iconStyle: "bg-[#f2eef8] text-[#82659a] dark:bg-[#282032] dark:text-[#c5a7df]" },
      ],
    });
    staffGroups.push({
      label: "Lainnya",
      items: [
        { href: `${route}/announcements`, title: "Pengumuman", icon: Megaphone, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
        { href: `${route}/races`, title: "Riwayat Lomba", icon: Trophy, iconStyle: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]" },
        { href: `${route}/coaches`, title: "Rekap mengajar saya", icon: UsersRound, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
      ],
    });
  }

  const parentItems: MenuItem[] = [];
  if (isParent) {
    parentItems.push(
      { href: `${route}/training`, title: "Latihan", icon: CalendarDays, iconStyle: "bg-[#eaf4e9] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/progress`, title: "Progres Rider", icon: Heart, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
      { href: `${route}/schedule`, title: "Jadwal dan kehadiran", icon: Clock, iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
      { href: `${route}/billing`, title: "Iuran", icon: WalletCards, iconStyle: "bg-[#fbf4df] text-[#a78333] dark:bg-[#332a17] dark:text-[#ebc367]" },
      { href: `${route}/announcements`, title: "Pengumuman", icon: Megaphone, iconStyle: "bg-[#edf5eb] text-[#57835a] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
    );
  }

  const settingsObj = community.settings && typeof community.settings === "object" && !Array.isArray(community.settings)
    ? (community.settings as Record<string, unknown>)
    : {};
  const rawContactPhone = typeof settingsObj.contact_phone === "string" ? settingsObj.contact_phone.trim() : "";
  const contactDigits = rawContactPhone.replace(/\D/g, "");
  const normalizedPhone = contactDigits
    ? (contactDigits.startsWith("0") ? `62${contactDigits.slice(1)}` : contactDigits.startsWith("8") ? `62${contactDigits}` : contactDigits)
    : "";
  const adminWhatsAppUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(`Halo admin ${community.name}, saya wali Rider ingin bertanya.`)}`
    : null;

  const primaryAction = isAdmin
    ? { href: `${route}/students`, label: "Atur data Rider" }
    : isStaff
      ? { href: `${route}/attendance`, label: "Buka absensi" }
      : { href: `${route}/progress`, label: "Lihat progres Rider" };
  const actionItems = [
    ...(pendingRegistrationsCount ? [{ href: `${route}/registrations`, label: "Pendaftar menunggu verifikasi", count: pendingRegistrationsCount }] : []),
    ...(pendingProofInvoicesCount ? [{ href: `${route}/billing`, label: "Pembayaran menunggu konfirmasi", count: pendingProofInvoicesCount }] : []),
    ...(pendingInvitationsCount ? [{ href: `${route}/members`, label: "Undangan belum diterima", count: pendingInvitationsCount }] : []),
    ...(overdueInvoicesCount ? [{ href: `${route}/billing`, label: "Tagihan menunggak", count: overdueInvoicesCount }] : []),
  ];
  const quickActions = trialState.isReadOnly ? [] : [
    { href: `${route}/attendance`, label: "Absensi", icon: CalendarCheck2 },
    { href: `${route}/registrations`, label: "Pendaftaran wali", icon: UserCheck },
    { href: `${route}/billing#add-invoice`, label: "Tambah Iuran", icon: WalletCards },
  ];

  if (isAdmin) {
    const adminStudentById = new Map(adminStudentRows.map((student) => [student.id, student]));
    const guardianPhoneByStudentId = new Map<string, string | null>();
    for (const guardian of guardianRows) {
      const phone = guardianPhones.get(guardian.parent_user_id) ?? null;
      if (phone && !guardianPhoneByStudentId.get(guardian.student_id)) {
        guardianPhoneByStudentId.set(guardian.student_id, phone);
      }
    }
    for (const student of adminStudentRows) {
      if (!guardianPhoneByStudentId.get(student.id) && student.parent_user_id) {
        guardianPhoneByStudentId.set(student.id, guardianPhones.get(student.parent_user_id) ?? null);
      }
    }

    const trainingAttendanceById = new Map<string, { expected: number; present: number }>();
    const trainingCategoriesById = new Map<string, Set<string>>();
    for (const participant of trainingParticipantRows) {
      const counts = trainingAttendanceById.get(participant.training_id) ?? { expected: 0, present: 0 };
      if (participant.rsvp_status === "attending") counts.expected += 1;
      if (participant.rsvp_status === "attending" && participant.attendance_status === "present") counts.present += 1;
      trainingAttendanceById.set(participant.training_id, counts);
      if (participant.rsvp_status === "attending" && participant.field_category) {
        const categories = trainingCategoriesById.get(participant.training_id) ?? new Set<string>();
        categories.add(participant.field_category);
        trainingCategoriesById.set(participant.training_id, categories);
      }
    }
    const recentCashInvoiceById = new Map(recentCashInvoiceRows.map((invoice) => [invoice.id, invoice]));

    const communityLocation = typeof settingsObj.training_location === "string" && settingsObj.training_location.trim()
      ? settingsObj.training_location.trim()
      : "Lokasi belum diatur";
    const adminPendingCount = (pendingRegistrationsCount ?? 0)
      + (pendingProofInvoicesCount ?? 0)
      + (overdueInvoicesCount ?? 0)
      + pendingInvitationsCount
      + todayTrainingRows.length;
    const menuItems = [
      { href: `${route}/attendance`, label: "Absensi", detail: "QR jadwal & absen kelas", icon: CalendarCheck2, color: "bg-[#edf4fa] text-[#5a82a2]" },
      { href: `${route}/registrations`, label: "Pendaftaran", detail: pendingRegistrationsCount ? `${pendingRegistrationsCount} menunggu` : "Trial & reguler", icon: UserCheck, color: "bg-[#fff0e8] text-[#c85034]" },
      { href: `${route}/classes`, label: "Kelas", detail: "Atur kelas & coach", icon: CalendarDays, color: "bg-[#e4f3e9] text-[#3e7753]" },
      { href: `${route}/members`, label: "Coach & Wali", detail: "Atur akses anggota", icon: UserCog, color: "bg-[#f0eafa] text-[#77579c]" },
      { href: `${route}/clinics`, label: "Coaching Clinic", detail: "Latihan lintas komunitas", icon: UsersRound, color: "bg-[#fbf4df] text-[#a78333]" },
      { href: `${route}/inventory`, label: "Inventaris", detail: "Stok alat & pinjaman", icon: Package, color: "bg-[#e6f2fb] text-[#467a9d]" },
    ];
    const groupItems = (label: string) => staffGroups.find((group) => group.label === label)?.items ?? [];
    const ownerItems = groupItems("Lainnya").filter((item) =>
      item.href === `${route}/settings` || item.href === `${route}/subscription`,
    );
    const primaryMenuHrefs = new Set(menuItems.map((item) => item.href));
    const adminMenuGroups: MenuGroup[] = [
      { label: "Anggota", items: groupItems("Anggota") },
      { label: "Latihan", items: groupItems("Latihan") },
      { label: "Aset", items: groupItems("Aset") },
      {
        label: "Komunitas & laporan",
        items: groupItems("Lainnya").filter((item) => !ownerItems.includes(item)),
      },
      ...(ownerItems.length > 0 ? [{ label: "Khusus owner", items: ownerItems }] : []),
    ]
      .map((group) => ({ ...group, items: group.items.filter((item) => !primaryMenuHrefs.has(item.href)) }))
      .filter((group) => group.items.length > 0);

    const renderInvoiceAction = (invoice: AdminInvoiceRow, kind: "overdue" | "proof") => {
      const student = adminStudentById.get(invoice.student_id);
      const riderName = student?.name ?? "Rider";
      const age = getStudentAge(student?.birth_date ?? null, todayJakarta);
      const level = student?.current_level_id ? levelNames.get(student.current_level_id) : null;
      const guardianPhone = guardianPhoneByStudentId.get(invoice.student_id) ?? null;
      const reminderUrl = buildInvoiceReminderUrl(guardianPhone, riderName, invoice.title, Number(invoice.amount), invoice.due_date);
      const isOverdue = kind === "overdue";

      return (
        <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card" key={invoice.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold text-[#1e2922] dark:text-foreground">{riderName}{age ? ` (${age})` : ""}{level ? ` · ${level}` : ""}</h3>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {isOverdue
                  ? `${invoice.title} ${formatIdr(Number(invoice.amount))} · Lewat ${getDaysOverdue(invoice.due_date, todayJakarta)} hari`
                  : `Bukti transfer ${formatIdr(Number(invoice.amount))} masuk`}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${isOverdue ? "bg-[#fff0e7] text-[#b64d31]" : "bg-[#fff3dc] text-[#8a5e11]"}`}>
              {isOverdue ? "Terlambat" : "Menunggu"}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#eee8de] pt-2 dark:border-border">
            {isOverdue && <p className="text-[11px] text-muted-foreground">Kirim pengingat ke Wali</p>}
            {isOverdue && reminderUrl && !trialState.isReadOnly ? (
              <a className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]" href={reminderUrl} rel="noopener noreferrer" target="_blank">
                Ingatkan <ArrowRight aria-hidden="true" size={13} />
              </a>
            ) : (
              <Link className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e9e1d5] px-3 text-xs font-bold text-[#29342d] transition hover:bg-[#f8f5ef] dark:border-border dark:text-foreground dark:hover:bg-muted" href={`${route}/billing`}>
                {isOverdue ? "Lihat tagihan" : trialState.isReadOnly ? "Lihat pembayaran" : "Verifikasi"}
                {isOverdue ? <ArrowRight aria-hidden="true" size={13} /> : <Check aria-hidden="true" size={13} />}
              </Link>
            )}
          </div>
        </article>
      );
    };

    return (
      <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
        <div className="mx-auto max-w-5xl">
          <header className="flex items-center justify-between gap-2 rounded-2xl border border-[#eee8de] bg-white px-3 py-2 dark:border-border dark:bg-card">
            <Link aria-label="Pushbike Academy, beranda" className="inline-flex min-h-10 items-center" href="/dashboard">
              <BrandLogo size="sm" />
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <LogoutButton />
            </div>
          </header>

          <section className="mt-3 rounded-2xl border border-[#eee8de] bg-white px-3 py-3 dark:border-border dark:bg-card sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-tight sm:text-2xl">{community.name}</h1>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] leading-4 text-muted-foreground">
                  <MapPin aria-hidden="true" className="shrink-0" size={12} />
                  <span className="min-w-0 truncate">{communityLocation}</span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0">{todayCommunityLabel}</span>
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-[#eae4da] bg-[#f7f5f0] px-2.5 py-1 text-[10px] font-bold text-[#544c40] dark:border-border dark:bg-muted dark:text-foreground">Admin</span>
            </div>
            {trialState.isReadOnly && (
              <p className="mt-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                Komunitas dalam mode baca saja. Data tetap tersimpan, tetapi perubahan tidak dapat dilakukan.
              </p>
            )}
          </section>

          <section aria-label="Ringkasan kas komunitas" className="mt-3 rounded-2xl bg-[#21452f] p-3.5 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#c4d5c8]">
                  Kas Komunitas · {monthLabel}
                </p>
                <p className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                  {cashBalanceLoadError ? "Belum tersedia" : formatIdr(cashBalance)}
                </p>
              </div>
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#f4c66d] text-[#43300d]">
                <Landmark size={18} />
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5">
              <p className="text-[11px] font-medium leading-4 text-white/85">
                {monthlyInvoiceLoadError
                  ? "Ringkasan tagihan belum dapat dimuat."
                  : `${monthlyPaidRidersCount} dari ${monthlyStudents.size} Rider sudah lunas. Ada ${(overdueInvoicesCount ?? 0) + (pendingProofInvoicesCount ?? 0)} iuran perlu ditindaklanjuti dan ${todayTrainingRows.length} sesi latihan hari ini.`}
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]" href={`${route}/billing#add-invoice`}>
                <WalletCards aria-hidden="true" size={14} /> Tambah Iuran
              </Link>
              <Link className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#1f2a23] transition hover:bg-[#f4f1eb]" href={`${route}/cashbook`}>
                Buku Kas <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>
          </section>

          {adminDashboardLoadError && (
            <p className="mt-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              Sebagian ringkasan belum dapat dimuat. Buka menu terkait untuk memeriksa datanya.
            </p>
          )}

          {platformAnnouncements && platformAnnouncements.length > 0 && (
            <div className="mt-3 space-y-2">
              {platformAnnouncements.map((item) => (
                <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs" key={item.id}>
                  <p className="font-extrabold">{item.title}</p>
                  <p className="mt-1 line-clamp-2 text-muted-foreground">{item.content}</p>
                </div>
              ))}
            </div>
          )}

          <section aria-labelledby="admin-actions-heading" className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="admin-actions-heading">Perlu tindakan</h2>
              <span className="flex size-5 items-center justify-center rounded-full bg-[#e8593c] text-[10px] font-black text-white">{adminPendingCount}</span>
            </div>
            <div className="space-y-2">
              {overdueInvoiceRows.slice(0, 2).map((invoice) => renderInvoiceAction(invoice, "overdue"))}
              {proofInvoiceRows.slice(0, 2).map((invoice) => renderInvoiceAction(invoice, "proof"))}
              {(pendingRegistrationsCount ?? 0) > 0 && (
                <Link className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white px-3 py-2.5 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card" href={`${route}/registrations`}>
                  <span className="min-w-0"><span className="block text-sm font-extrabold">Pendaftaran menunggu verifikasi</span><span className="block text-xs text-muted-foreground">{pendingRegistrationsCount} pendaftar perlu ditinjau</span></span>
                  <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-[#e9e1d5] px-3 text-xs font-bold">Tinjau <ArrowRight aria-hidden="true" size={13} /></span>
                </Link>
              )}
              {pendingInvitationsCount > 0 && (
                <Link className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white px-3 py-2.5 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card" href={`${route}/members`}>
                  <span className="min-w-0"><span className="block text-sm font-extrabold">Undangan belum diterima</span><span className="block text-xs text-muted-foreground">{pendingInvitationsCount} akun belum mengonfirmasi email</span></span>
                  <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-[#e9e1d5] px-3 text-xs font-bold">Atur <ArrowRight aria-hidden="true" size={13} /></span>
                </Link>
              )}
              {todayTrainingRows.slice(0, 1).map((training) => {
                const attendance = trainingAttendanceById.get(training.id) ?? { expected: 0, present: 0 };
                const categories = [...(trainingCategoriesById.get(training.id) ?? [])];
                const startsAt = new Date(training.starts_at).toLocaleTimeString("id-ID", {
                  timeZone: "Asia/Jakarta",
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card" key={training.id}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold">{training.title}</h3>
                        <p className="mt-1 truncate text-xs text-muted-foreground">{startsAt}{training.location ? ` · ${training.location}` : ""}</p>
                        {(training.details.trim() || categories.length > 0) && (
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {[training.details.trim(), categories.join(" & ")].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-[#e1f5e8] px-2 py-1 text-[10px] font-bold text-[#32724c]">Hadir {attendance.present}/{attendance.expected}</span>
                    </div>
                    <div className="mt-3 flex justify-end border-t border-[#eee8de] pt-2 dark:border-border">
                      <Link className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e9e1d5] px-3 text-xs font-bold dark:border-border" href={`${route}/attendance`}>
                        <ClipboardCheck aria-hidden="true" size={13} /> Cek Absensi
                      </Link>
                    </div>
                  </article>
                );
              })}
              {adminPendingCount === 0 && !adminDashboardLoadError && (
                <p className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white/70 px-3 py-3 text-center text-[11px] leading-4 text-muted-foreground dark:border-border dark:bg-card">
                  Tidak ada tindakan tertunda. Data terbaru komunitas sudah diperiksa.
                </p>
              )}
            </div>
          </section>

          <section aria-labelledby="admin-menu-heading" className="mt-5">
            <h2 className="mb-2 text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="admin-menu-heading">Menu atur</h2>
            <div className="grid grid-cols-2 gap-2">
              {menuItems.map(({ href, label, detail, icon: Icon, color }) => (
                <Link className="flex min-h-[72px] flex-col items-start justify-center gap-1.5 rounded-2xl border border-[#eae4d9] bg-white p-2.5 transition hover:border-primary/40 dark:border-border dark:bg-card" href={href} key={label}>
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${color}`}><Icon aria-hidden="true" size={15} /></span>
                  <span className="min-w-0"><span className="block truncate text-xs font-extrabold">{label}</span><span className="mt-0.5 block truncate text-[10px] text-muted-foreground">{detail}</span></span>
                </Link>
              ))}
            </div>
          </section>

          <Link className="mt-2 flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white px-3 py-2.5 dark:border-border dark:bg-card" href={`${route}/progress`}>
            <span className="flex min-w-0 items-center gap-2.5"><span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#fff1d0] text-[#946e1b]"><Trophy aria-hidden="true" size={16} /></span><span className="min-w-0"><span className="block text-xs font-extrabold">Progres Rider</span><span className="block truncate text-[10px] text-muted-foreground">Lihat evaluasi dan perkembangan Rider</span></span></span>
            <ChevronRight aria-hidden="true" className="shrink-0 text-muted-foreground" size={17} />
          </Link>

          <section aria-labelledby="recent-cash-heading" className="mt-4">
              <h2 className="mb-2 text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="recent-cash-heading">Kas terbaru</h2>
              {recentCashRows.length > 0 ? (
                <div className="overflow-hidden rounded-2xl border border-[#eae4d9] bg-white dark:border-border dark:bg-card">
                  {recentCashRows.map((transaction, index) => {
                    const invoice = transaction.invoice_id ? recentCashInvoiceById.get(transaction.invoice_id) : undefined;
                    const student = invoice ? adminStudentById.get(invoice.student_id) : undefined;
                    const age = getStudentAge(student?.birth_date ?? null, todayJakarta);
                    const level = student?.current_level_id ? levelNames.get(student.current_level_id) : null;
                    const riderLabel = student
                      ? `${student.name}${age ? ` (${age})` : ""}${level ? ` · ${level}` : ""}`
                      : transaction.category;
                    const detail = invoice?.title || transaction.description || transaction.category;
                    return (
                      <Link className={`flex min-h-[66px] items-center justify-between gap-3 px-3 py-2.5 transition hover:bg-[#faf8f3] dark:hover:bg-muted/40 ${index > 0 ? "border-t border-[#eee8de] dark:border-border" : ""}`} href={`${route}/cashbook`} key={transaction.id}>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-extrabold">{riderLabel}</span>
                          <span className="mt-1 block truncate text-[10px] text-muted-foreground">{detail}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={`block text-[11px] font-black ${transaction.type === "income" ? "text-[#287346]" : "text-[#c3543a]"}`}>
                            {transaction.type === "income" ? "+" : "−"}{formatIdr(Number(transaction.amount))}
                          </span>
                          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${invoice ? "bg-[#e1f5e8] text-[#32724c]" : "bg-[#f2f0eb] text-[#6d675e]"}`}>
                            {invoice ? "Lunas" : transaction.type === "income" ? "Masuk" : "Keluar"}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white px-3 py-3 text-xs text-muted-foreground dark:border-border dark:bg-card">
                  {recentCashLoadError ? "Transaksi kas belum dapat dimuat." : "Belum ada transaksi kas."}
                </p>
              )}
          </section>

          {activeRidersCount === 0 && (
            <div className="mt-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-3">
              <h2 className="text-sm font-extrabold">Belum ada Rider</h2>
              <p className="mt-1 text-xs text-muted-foreground">Arahkan wali untuk mendaftarkan anaknya. Admin dapat meninjau pendaftaran dari halaman Pendaftaran Masuk.</p>
              <Link className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground" href={`${route}/registrations`}>Buka pendaftaran wali</Link>
            </div>
          )}
        </div>
      </main>
    );
  }

  if (isCoach) {
    return (
      <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
        <div className="mx-auto max-w-5xl space-y-3">
          <header className="flex items-center justify-between gap-2 rounded-2xl border border-[#eee8de] bg-white px-3 py-2 dark:border-border dark:bg-card">
            <Link aria-label="Pushbike Academy, beranda komunitas" className="inline-flex min-h-10 items-center" href="/dashboard"><BrandLogo size="sm" /></Link>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <LogoutButton />
            </div>
          </header>

          <section className="rounded-2xl border border-[#eee8de] bg-white px-3 py-3 dark:border-border dark:bg-card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-tight">{community.name}</h1>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{todayLabel}</p>
              </div>
              <span className="shrink-0 rounded-full bg-[#fff0e8] px-2.5 py-1 text-[10px] font-bold text-[#b34b32]">Coach</span>
            </div>
            {trialState.isReadOnly && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Komunitas sedang baca-saja. Data tetap bisa dilihat.</p>}
          </section>

          <section aria-labelledby="coach-home-sessions" className="rounded-2xl bg-[#21452f] p-3.5 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[.14em] text-white/70">Beranda Coach</p>
                <h2 className="mt-1 text-2xl font-black tracking-tight" id="coach-home-sessions">Sesi hari ini</h2>
                <p className="mt-1 text-xs text-white/75">{coachSessionsToday.length} sesi tercatat · {assignedCoachClasses.length} kelas ditugaskan</p>
              </div>
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f4c66d] text-[#43300d]"><CalendarCheck2 size={19} /></span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711]" href={`${route}/attendance`}><ClipboardCheck size={14} /> Absensi</Link>
              <Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#1f2a23]" href={`${route}/assessments`}>Penilaian cepat <ArrowRight size={14} /></Link>
            </div>
          </section>

          <section aria-label="Sesi Coach hari ini" className="space-y-2">
            {coachSessionsToday.length > 0 ? coachSessionsToday.map((session) => {
              const classRecord = coachClassById.get(session.class_id);
              if (!classRecord) return null;
              return (
                <Link className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card" href={`${route}/attendance/${classRecord.id}?date=${todayJakarta}`} key={session.id}>
                  <span className="min-w-0"><span className="block truncate text-sm font-extrabold">{classRecord.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{classRecord.schedule || "Jadwal belum diatur"}{classRecord.location ? ` · ${classRecord.location}` : ""}</span></span>
                  <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-[#e5f2e7] px-3 text-[11px] font-bold text-[#356e45]">Cek absensi <ChevronRight size={14} /></span>
                </Link>
              );
            }) : (
              <div className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white px-3 py-4 text-center dark:border-border dark:bg-card">
                <p className="text-sm font-bold">Belum ada sesi dicatat hari ini</p>
                <p className="mt-1 text-xs text-muted-foreground">Pilih kelas untuk mulai mengisi kehadiran Rider.</p>
              </div>
            )}
          </section>

          <section aria-labelledby="coach-classes-heading" className="space-y-2">
            <h2 className="text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="coach-classes-heading">Kelas saya</h2>
            {assignedCoachClasses.length > 0 ? assignedCoachClasses.map((classRecord) => (
              <Link className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white px-3 py-2.5 dark:border-border dark:bg-card" href={`${route}/attendance/${classRecord.id}?date=${todayJakarta}`} key={classRecord.id}>
                <span className="min-w-0"><span className="block truncate text-sm font-extrabold">{classRecord.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{classRecord.schedule || "Jadwal belum diatur"}</span></span>
                <ArrowRight className="shrink-0 text-primary" size={16} />
              </Link>
            )) : <p className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white px-3 py-4 text-xs text-muted-foreground dark:border-border dark:bg-card">Belum ada kelas yang ditugaskan ke akun Coach ini. Minta admin menetapkan kelas Anda.</p>}
          </section>

          <section aria-labelledby="coach-shortcuts" className="pb-3">
            <h2 className="mb-2 text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="coach-shortcuts">Menu Coach</h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                { href: `${route}/progress`, title: "Progres Rider", icon: Heart },
                { href: `${route}/inventory`, title: "Inventaris", icon: Package },
                { href: `${route}/races`, title: "Riwayat Lomba", icon: Trophy },
                { href: `${route}/coaches`, title: "Rekap Mengajar", icon: UsersRound },
              ].map(({ href, title, icon: Icon }) => <Link className="flex min-h-[68px] items-center gap-2.5 rounded-2xl border border-[#eae4d9] bg-white p-3 text-xs font-extrabold dark:border-border dark:bg-card" href={href} key={title}><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e4f3e9] text-[#3e7753]"><Icon size={17} /></span>{title}</Link>)}
            </div>
          </section>
        </div>
      </main>
    );
  }

  if (isParent) {
    const unpaidTotal = parentHomeInvoices.reduce((sum, invoice) => sum + invoice.amount, 0);
    const rsvpByStudentTraining = new Map(parentHomeRsvps.map((rsvp) => [`${rsvp.training_id}:${rsvp.student_id}`, rsvp.rsvp_status]));
    return (
      <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
        <div className="mx-auto max-w-5xl space-y-3">
          <header className="flex items-center justify-between gap-2 rounded-2xl border border-[#eee8de] bg-white px-3 py-2 dark:border-border dark:bg-card">
            <Link aria-label="Pushbike Academy, beranda komunitas" className="inline-flex min-h-10 items-center" href="/dashboard"><BrandLogo size="sm" /></Link>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <LogoutButton />
            </div>
          </header>

          <section className="rounded-2xl border border-[#eee8de] bg-white px-3 py-3 dark:border-border dark:bg-card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h1 className="truncate text-lg font-black tracking-tight">{community.name}</h1><p className="mt-0.5 text-[11px] text-muted-foreground">Beranda keluarga · {todayLabel}</p></div>
              <span className="shrink-0 rounded-full bg-[#fff0e8] px-2.5 py-1 text-[10px] font-bold text-[#b34b32]">Wali</span>
            </div>
          </section>

          <section aria-label="Rider yang terhubung" className="rounded-2xl bg-[#21452f] p-3.5 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[10px] font-extrabold uppercase tracking-[.14em] text-white/70">Rider tertaut ke akun wali</p><p className="mt-1 text-2xl font-black tracking-tight">{parentHomeStudents.length} Rider</p></div>
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f4c66d] text-[#43300d]"><Bike size={19} /></span>
            </div>
            <p className="mt-2 text-xs text-white/75">Progres, jadwal, dan iuran hanya menampilkan Rider yang terhubung ke akun Anda.</p>
          </section>

          {parentHomeLoadError && <p className="rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">Sebagian informasi belum dapat dimuat. Coba muat ulang halaman.</p>}

          <section aria-labelledby="parent-riders-heading" className="space-y-2">
            <div className="flex items-center justify-between"><h2 className="text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="parent-riders-heading">Rider saya</h2><Link className="text-[11px] font-bold text-primary" href="/children">Profil anak</Link></div>
            {parentHomeStudents.length > 0 ? parentHomeStudents.map((student) => {
              const age = getStudentAge(student.birth_date, todayJakarta);
              return <article className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white p-3 dark:border-border dark:bg-card" key={student.id}>
                <Link className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" href={`${route}/progress?student=${student.id}`}>
                  {student.photoUrl ? (
                    <Image alt="" className="size-12 shrink-0 rounded-xl object-cover" height={48} src={student.photoUrl} unoptimized width={48} />
                  ) : (
                    <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#edf5eb] text-[#57835a]"><Bike size={20} /></span>
                  )}
                  <span className="min-w-0"><span className="block truncate text-sm font-extrabold">{student.nickname || student.name}{age ? ` (${age})` : ""}</span>{student.nickname && <span className="block truncate text-xs text-muted-foreground">{student.name}</span>}<span className="mt-0.5 block text-xs text-muted-foreground">{student.is_active ? "Rider aktif · lihat progres" : "Rider nonaktif · riwayat tetap tersedia"}</span></span>
                </Link>
                <Link className="inline-flex min-h-10 items-center rounded-xl bg-[#f4c66d] px-3 text-[11px] font-extrabold text-[#352711]" href={`${route}/schedule?student=${student.id}`}>Jadwal</Link>
              </article>;
            }) : <div className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white p-4 dark:border-border dark:bg-card"><p className="text-sm font-bold">{parentStudentLoadError ? "Data Rider belum dapat dimuat" : "Belum ada Rider tertaut"}</p><p className="mt-1 text-xs text-muted-foreground">{parentStudentLoadError ? "Coba muat ulang halaman." : "Minta admin komunitas menautkan Rider atau daftarkan Rider terlebih dahulu."}</p><a className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-xs font-bold" href={adminWhatsAppUrl ?? `${route}/register`}>{adminWhatsAppUrl ? "Hubungi admin via WhatsApp" : "Daftarkan Rider"}</a></div>}
          </section>

          <section aria-label="Ringkasan iuran wali" className="rounded-2xl border border-[#eae4d9] bg-white p-3 dark:border-border dark:bg-card">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Iuran belum lunas</p><p className="mt-1 text-xl font-black">{parentInvoiceLoadError ? "Belum tersedia" : formatIdr(unpaidTotal)}</p><p className="mt-0.5 text-xs text-muted-foreground">{parentInvoiceLoadError ? "Data tagihan belum termuat lengkap" : `${parentHomeInvoices.length} tagihan tercatat`}</p></div><span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-[#f0eafa] text-[#77579c]"><WalletCards size={17} /></span></div>
            <Link className="mt-3 flex min-h-10 items-center justify-between rounded-xl border border-[#e9e1d5] px-3 text-xs font-bold dark:border-border" href={`${route}/billing`}>Lihat tagihan dan pembayaran <ArrowRight size={14} /></Link>
          </section>

          <section aria-labelledby="parent-training-heading" className="space-y-2 pb-3">
            <div className="flex items-center justify-between"><h2 className="text-[10px] font-black uppercase tracking-[.13em] text-[#55584f] dark:text-foreground/80" id="parent-training-heading">Latihan mendatang</h2><Link className="text-[11px] font-bold text-primary" href={`${route}/training`}>Semua latihan</Link></div>
            {parentHomeTrainings.length > 0 ? parentHomeTrainings.slice(0, 2).map((training) => {
              const dayLabel = new Date(training.starts_at).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short" });
              const timeLabel = new Date(training.starts_at).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
              return <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 dark:border-border dark:bg-card" key={training.id}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-sm font-extrabold">{training.title}</h3><p className="mt-1 text-xs text-muted-foreground">{dayLabel} · {timeLabel}{training.location ? ` · ${training.location}` : ""}</p></div><span className="shrink-0 rounded-full bg-[#e1f5e8] px-2 py-1 text-[10px] font-bold text-[#32724c]">Akan datang</span></div>
                {parentHomeStudents.length > 0 && <div className="mt-3 space-y-1 border-t border-[#eee8de] pt-2 dark:border-border">{parentHomeStudents.map((student) => { const status = rsvpByStudentTraining.get(`${training.id}:${student.id}`); return <p className="flex justify-between gap-2 text-[11px]" key={student.id}><span className="truncate">{student.nickname || student.name}</span><span className="shrink-0 font-bold text-muted-foreground">{status === "attending" ? "Ikut" : status === "not_attending" ? "Tidak ikut" : "Belum dijawab"}</span></p>; })}</div>}
                <Link className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-[11px] font-extrabold text-[#352711]" href={`${route}/training`}>Jawab undangan <ArrowRight size={13} /></Link></article>;
            }) : <p className="rounded-2xl border border-dashed border-[#d8d1c5] bg-white px-3 py-4 text-xs text-muted-foreground dark:border-border dark:bg-card">Belum ada jadwal latihan mendatang.</p>}
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-3 text-foreground sm:px-8 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between gap-3 py-1">
          <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold tracking-tight sm:hidden" href="/dashboard">
            <BrandLogo size="sm" />
          </Link>
          <ThemeToggle />
        </header>

        <section className="pb-10 pt-3 sm:pb-14 sm:pt-5">
          <div className="relative isolate overflow-hidden rounded-3xl bg-[#24402f] p-4 text-white shadow-[0_20px_50px_-30px_rgba(35,57,45,.5)] dark:border dark:border-[#2f5242] dark:shadow-none sm:p-6 lg:grid lg:grid-cols-[1fr_260px] lg:items-center lg:gap-8 lg:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 -z-10 size-72 rounded-full bg-[#e8593c]/25 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/3 -z-10 size-80 rounded-full bg-[#b6d6a6]/15 blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-3">
                {community.logo_url && <Image alt={`Logo ${community.name}`} className="size-11 shrink-0 rounded-xl bg-white object-contain p-1 sm:size-14" height={56} src={community.logo_url} unoptimized width={56} />}
                <h1 className="max-w-3xl break-words text-[28px] font-black leading-[1.1] tracking-[-.04em] sm:text-4xl">{community.name}</h1>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold capitalize text-white/90">Peran: {roles}</span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90">{trialState.label}</span>
              </div>
              <div className="mt-4">
                <Link className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f2c46d] px-4 text-sm font-extrabold text-[#271900] transition hover:bg-[#ffda8c] sm:w-auto" href={primaryAction.href}>
                  {primaryAction.label} <ArrowRight size={16} />
                </Link>
              </div>
            </div>
            <div className="relative mt-8 hidden rounded-[1.5rem] border border-white/10 bg-white/[.06] p-6 lg:block">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-[#e8593c] text-white shadow-lg shadow-black/15"><Bike size={30} /></span>
              <p className="mt-6 text-xs font-extrabold uppercase tracking-[.17em] text-white/50">Komunitas Anda</p>
              <p className="mt-2 break-all text-lg font-extrabold">/{community.slug}</p>
              <div className="mt-6 border-t border-white/10 pt-4">
                <p className="text-xs text-white/50">Trial dimulai</p>
                <p className="mt-1 text-sm font-bold text-white/90">{new Date(community.trial_started_at).toLocaleDateString("id-ID")}</p>
              </div>
            </div>
          </div>

          {trialState.isReadOnly && (
            <p className="mt-4 rounded-2xl border border-[#edc977] bg-[#fff8e7] p-4 text-sm leading-6 text-[#755b1f] dark:border-[#634c1c] dark:bg-[#2a2211] dark:text-[#f5d58b]">
              Komunitas ini dalam mode baca saja. Data tetap tersimpan, tetapi perubahan tidak dapat dilakukan.
            </p>
          )}

          {isAdmin && platformAnnouncements && platformAnnouncements.length > 0 && (
            <div className="mt-4 space-y-2">
              {platformAnnouncements.map((item) => (
                <div className="rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm" key={item.id}>
                  <p className="font-bold text-primary">{item.title}</p>
                  <p className="mt-0.5 text-muted-foreground">{item.content}</p>
                </div>
              ))}
            </div>
          )}

          {isStaff && (
            <div aria-label="Ringkasan komunitas" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              {isAdmin && (
                <>
                  <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/students`}>
                    <p className="text-[11px] font-semibold text-foreground/75">Rider aktif</p>
                    <p className="mt-0.5 text-lg font-extrabold">{activeRidersCount ?? 0}</p>
                  </Link>
                  <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/registrations`}>
                    <p className="text-[11px] font-semibold text-foreground/75">Perlu verifikasi</p>
                    <p className={`mt-0.5 text-lg font-extrabold ${(pendingRegistrationsCount ?? 0) > 0 ? "text-primary" : ""}`}>
                      {pendingRegistrationsCount ?? 0}
                    </p>
                  </Link>
                  <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/billing`}>
                    <p className="text-[11px] font-semibold text-foreground/75">Iuran belum lunas</p>
                    <p className="mt-0.5 text-lg font-extrabold">{unpaidInvoicesCount ?? 0}</p>
                  </Link>
                </>
              )}
              {!isAdmin && (
                <div className="rounded-2xl border border-border bg-card px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-foreground/75">Rider aktif</p>
                  <p className="mt-0.5 text-lg font-extrabold">{activeRidersCount ?? 0}</p>
                </div>
              )}
              <Link className="rounded-2xl border border-border bg-card px-3.5 py-2.5 transition hover:border-primary/40" href={`${route}/attendance`}>
                <p className="text-[11px] font-semibold text-foreground/75">Hadir 7 hari</p>
                <p className="mt-0.5 text-lg font-extrabold">{weeklyAttendanceCount ?? 0}</p>
              </Link>
            </div>
          )}

          {isCoach && (
            <section aria-labelledby="coach-today-heading" className="mt-5 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold" id="coach-today-heading">Sesi hari ini</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Kelas yang Anda ampu dan pintasan absensi di lapangan.</p>
                </div>
                <Link className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted" href={`${route}/assessments`}>Penilaian cepat</Link>
              </div>
              {coachSessionsToday.length > 0 ? (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {coachSessionsToday.map((session) => {
                    const classRecord = coachClassById.get(session.class_id);
                    if (!classRecord) return null;
                    return (
                      <Link className="rounded-xl border border-border p-3 transition hover:border-primary/50 hover:bg-muted/30" href={`${route}/attendance/${classRecord.id}?date=${todayJakarta}`} key={session.id}>
                        <p className="font-semibold">{classRecord.name}</p>
                        <p className="mt-1 text-sm text-muted-foreground">Buka daftar kehadiran dan QR wali</p>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 rounded-xl bg-muted/60 px-3 py-3 text-sm text-muted-foreground">Belum ada sesi yang dibuka hari ini. Pilih kelas di bawah untuk membuka absensi.</p>
              )}
              {assignedCoachClasses.length > 0 ? (
                <div className="mt-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-foreground/70">Kelas saya</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {assignedCoachClasses.map((classRecord) => (
                      <Link className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm transition hover:border-primary/50" href={`${route}/attendance/${classRecord.id}?date=${todayJakarta}`} key={classRecord.id}>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{classRecord.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{classRecord.schedule || "Jadwal belum diatur"}</span>
                        </span>
                        <span className="shrink-0 font-semibold text-primary">Absensi →</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">Belum ada kelas yang ditugaskan ke akun Coach ini. Minta admin menetapkan Anda sebagai Coach kelas.</p>
              )}
            </section>
          )}

          {isAdmin && actionItems.length > 0 && (
            <section aria-labelledby="action-needed-heading" className="mt-5 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-foreground/80" id="action-needed-heading">Perlu tindakan</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {actionItems.map((item) => (
                  <Link className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5 text-sm font-semibold transition hover:border-primary/50 hover:bg-muted/40" href={item.href} key={item.label}>
                    <span>{item.label}</span>
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{item.count}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {isAdmin && activeRidersCount === 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4 sm:p-5">
              <div>
                <h2 className="font-bold">Belum ada Rider</h2>
                <p className="mt-1 text-sm text-foreground/75">Bagikan tautan pendaftaran agar wali membuat profil anak dan mendaftarkannya sendiri. Admin meninjau permintaan dari halaman Pendaftaran Masuk.</p>
              </div>
              {!trialState.isReadOnly
                ? <Link className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90" href={`${route}/registrations`}>Buka Pendaftaran Masuk</Link>
                : <span className="text-sm font-semibold text-foreground/75">Komunitas sedang dalam mode baca saja.</span>}
            </div>
          )}

          {isAdmin && quickActions.length > 0 && (
            <section aria-labelledby="quick-actions-heading" className="mt-5">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-foreground/80" id="quick-actions-heading">Aksi cepat</h2>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                {quickActions.map(({ href, label, icon: Icon }) => (
                  <Link className="flex min-h-20 flex-col items-start justify-center gap-2 rounded-2xl border border-border bg-card p-3 text-sm font-bold transition hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row sm:items-center sm:gap-3 sm:p-4" href={href} key={label}>
                    <Icon aria-hidden="true" className="text-primary" size={20} />
                    <span>{label}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="operations-heading" className="mt-6 space-y-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]" id="operasional">
            {isStaff && (
              <div className="space-y-5">
                {isParent && (
                  <h2 className="community-section-label" id="operations-heading">
                    {isAdmin ? "Untuk Admin" : "Untuk Coach"}
                  </h2>
                )}
                {!isParent && (
                  <h2 className="sr-only" id="operations-heading">Menu Operasional</h2>
                )}
                {staffGroups.map((group) => (
                  <div className="space-y-2.5" key={group.label}>
                    <h3 className="community-section-label text-foreground/75">{group.label}</h3>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-3">
                      {group.items.map(({ href, title, icon: Icon, iconStyle, badge }) => (
                        <Link
                          className="group relative flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition hover:border-[#e8593c]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8593c]"
                          href={href}
                          key={title}
                        >
                          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                            <Icon size={19} />
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-bold leading-tight tracking-tight group-hover:text-[#af3017] dark:group-hover:text-[#ff9277]">
                            {title}
                          </span>
                          {badge !== undefined && (
                            <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                              {badge}
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isParent && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="community-section-label" id={isStaff ? undefined : "operations-heading"}>
                    Untuk Orang Tua
                  </h2>
                  {adminWhatsAppUrl && (
                    <a
                      className="inline-flex min-h-9 items-center rounded-xl border border-emerald-600/30 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200"
                      href={adminWhatsAppUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Chat WhatsApp Admin
                    </a>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-3">
                  {parentItems.map(({ href, title, icon: Icon, iconStyle }) => (
                    <Link
                      className="group flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition hover:border-[#e8593c]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8593c]"
                      href={href}
                      key={title}
                    >
                      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                        <Icon size={19} />
                      </span>
                      <span className="min-w-0 flex-1 text-sm font-bold leading-tight tracking-tight group-hover:text-[#af3017] dark:group-hover:text-[#ff9277]">
                        {title}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
