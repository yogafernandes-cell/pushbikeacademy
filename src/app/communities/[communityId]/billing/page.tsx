import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
import { InvoiceManager, type InvoiceRecord, type InvoiceStatus, type InvoiceStudentOption, type InvoiceClassOption } from "@/components/invoice-manager";
import { requireCommunityBillingAccess } from "@/lib/communities/billing";
import { getGuardianStudentIds } from "@/lib/communities/guardians";
import { PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS } from "@/lib/supabase/storage";
import { formatFinancialDateRange, nextFinancialDate, resolveFinancialDateRange } from "@/lib/financial-period";

export const metadata: Metadata = {
  title: "Iuran | Pushbike Academy Indonesia",
};

export default function BillingPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ period?: string; startDate?: string; endDate?: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat tagihan…" />}>
      <BillingContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function BillingContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ period?: string; startDate?: string; endDate?: string }>;
}) {
  const { communityId } = await params;
  const { period, startDate: startParam, endDate: endParam } = await searchParams;
  const { supabase, community, userId, isAdmin, canWrite } = await requireCommunityBillingAccess(communityId);
  const { data: communitySettingsRow } = await supabase
    .from("communities")
    .select("settings")
    .eq("id", communityId)
    .maybeSingle();
  const communitySettings =
    communitySettingsRow?.settings &&
    typeof communitySettingsRow.settings === "object" &&
    !Array.isArray(communitySettingsRow.settings)
      ? (communitySettingsRow.settings as Record<string, unknown>)
      : {};
  const paymentInfo =
    typeof communitySettings.payment_info === "string"
      ? communitySettings.payment_info.trim()
      : "";
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const dateRange = resolveFinancialDateRange(period, startParam, endParam, today);
  const periodLabel = formatFinancialDateRange(dateRange.startDate, dateRange.endDate);
  const parentStudentLinks = isAdmin
    ? { studentIds: [] as string[], error: null }
    : await getGuardianStudentIds(supabase, communityId, userId);
  const parentStudentIds = parentStudentLinks.studentIds;
  let invoiceQuery = supabase
    .from("invoices")
    .select("id, student_id, title, amount, due_date, status, paid_at, proof_path, created_at")
    .eq("community_id", communityId)
    .gte("created_at", new Date(`${dateRange.startDate}T00:00:00+07:00`).toISOString())
    .lt("created_at", new Date(`${nextFinancialDate(dateRange.endDate)}T00:00:00+07:00`).toISOString())
    .order("created_at", { ascending: false });
  if (!isAdmin && parentStudentIds.length > 0) {
    invoiceQuery = invoiceQuery.in("student_id", parentStudentIds);
  }
  const { data: invoiceRows, error: invoicesError } = !isAdmin && parentStudentIds.length === 0
    ? { data: [], error: parentStudentLinks.error }
    : await invoiceQuery;
  const invoiceIds = (invoiceRows ?? []).map((invoice) => invoice.id);
  const { data: paymentRows, error: paymentsError } = invoiceIds.length > 0
    ? await supabase
      .from("invoice_payments")
      .select("id, invoice_id, amount, payment_date, cash_account, event_name, reference_number, proof_path, status, rejection_reason, created_at, confirmed_at")
      .eq("community_id", communityId)
      .in("invoice_id", invoiceIds)
      .order("created_at", { ascending: true })
    : { data: [], error: null };

  const invoiceStudentIds = [...new Set(invoiceRows?.map((invoice) => invoice.student_id) ?? [])];
  const [
    { data: invoiceStudents, error: invoiceStudentsError },
    { data: invoiceGuardianRows, error: invoiceGuardiansError },
    { data: activeStudents, error: activeStudentsError },
    { data: classRows, error: classesError },
  ] = await Promise.all([
    invoiceStudentIds.length > 0
      ? supabase
        .from("students")
        .select("id, name, is_active, parent_user_id")
        .eq("community_id", communityId)
        .in("id", invoiceStudentIds)
      : Promise.resolve({ data: [], error: null }),
    isAdmin && invoiceStudentIds.length > 0
      ? supabase
        .from("student_guardians")
        .select("student_id, parent_user_id, created_at")
        .eq("community_id", communityId)
        .in("student_id", invoiceStudentIds)
        .order("created_at")
      : Promise.resolve({ data: [], error: null }),
    isAdmin
      ? supabase
        .from("students")
        .select("id, name, is_active")
        .eq("community_id", communityId)
        .eq("is_active", true)
        .order("name")
      : Promise.resolve({ data: [], error: null }),
    isAdmin
      ? supabase
        .from("classes")
        .select("id, name")
        .eq("community_id", communityId)
        .eq("is_active", true)
        .order("name")
      : Promise.resolve({ data: [], error: null }),
  ]);

  const classIds = (classRows ?? []).map((c) => c.id);
  const { data: enrollmentRows, error: enrollmentsError } = isAdmin && classIds.length > 0
    ? await supabase
      .from("enrollments")
      .select("class_id, student_id")
      .eq("community_id", communityId)
      .in("class_id", classIds)
    : { data: [], error: null };

  const parentIds = [...new Set((invoiceGuardianRows ?? []).map((row) => row.parent_user_id))];
  const { data: parentProfiles, error: parentProfilesError } = isAdmin && parentIds.length > 0
    ? await supabase
      .from("profiles")
      .select("id, phone")
      .in("id", parentIds)
    : { data: [], error: null };

  const loadError = parentStudentLinks.error || invoicesError || paymentsError || invoiceStudentsError || invoiceGuardiansError || activeStudentsError || parentProfilesError || classesError || enrollmentsError;
  const studentById = new Map((invoiceStudents ?? []).map((student) => [student.id, student]));
  const parentPhoneById = new Map((parentProfiles ?? []).map((profile) => [profile.id, profile.phone]));
  const parentPhoneByStudentId = new Map<string, string | null>();
  for (const guardian of invoiceGuardianRows ?? []) {
    if (!parentPhoneByStudentId.has(guardian.student_id)) {
      parentPhoneByStudentId.set(guardian.student_id, parentPhoneById.get(guardian.parent_user_id) ?? null);
    }
  }
  const students: InvoiceStudentOption[] = (activeStudents ?? []).map((student) => ({
    id: student.id,
    name: student.name,
  }));

  // Build class → student ids map for bulk invoice target
  const activeStudentIdSet = new Set(students.map((s) => s.id));
  const studentIdsByClassId = new Map<string, string[]>();
  for (const enrollment of enrollmentRows ?? []) {
    if (!activeStudentIdSet.has(enrollment.student_id)) continue;
    const list = studentIdsByClassId.get(enrollment.class_id) ?? [];
    list.push(enrollment.student_id);
    studentIdsByClassId.set(enrollment.class_id, list);
  }
  const classes: InvoiceClassOption[] = (classRows ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    studentIds: studentIdsByClassId.get(c.id) ?? [],
  }));

  const proofPaths = [
    ...(invoiceRows ?? []).map((inv) => inv.proof_path),
    ...(paymentRows ?? []).map((payment) => payment.proof_path),
  ]
    .filter((p): p is string => Boolean(p));
  const proofUrlByPath = new Map<string, string>();
  if (proofPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("invoice-proofs")
      .createSignedUrls(proofPaths, PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS);
    for (const entry of signedUrls ?? []) {
      if (entry.path && entry.signedUrl) {
        proofUrlByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  const invoices: InvoiceRecord[] = (invoiceRows ?? []).map((invoice) => ({
    id: invoice.id,
    studentId: invoice.student_id,
    studentName: studentById.get(invoice.student_id)?.name ?? "Rider",
    studentIsActive: studentById.get(invoice.student_id)?.is_active ?? false,
    parentPhone: parentPhoneByStudentId.get(invoice.student_id)
      ?? parentPhoneById.get(studentById.get(invoice.student_id)?.parent_user_id ?? "")
      ?? null,
    title: invoice.title,
    amount: Number(invoice.amount),
    createdAt: invoice.created_at,
    dueDate: invoice.due_date,
    status: invoice.status as InvoiceStatus,
    paidAt: invoice.paid_at,
    proofPath: invoice.proof_path ?? null,
    proofUrl: invoice.proof_path ? (proofUrlByPath.get(invoice.proof_path) ?? null) : null,
    payments: (paymentRows ?? [])
      .filter((payment) => payment.invoice_id === invoice.id)
      .map((payment) => ({
        id: payment.id,
        amount: Number(payment.amount),
        paymentDate: payment.payment_date,
        cashAccount: payment.cash_account as "cash" | "bank" | "ewallet" | null,
        eventName: payment.event_name,
        referenceNumber: payment.reference_number,
        proofPath: payment.proof_path,
        proofUrl: payment.proof_path ? (proofUrlByPath.get(payment.proof_path) ?? null) : null,
        status: payment.status as "pending" | "confirmed" | "rejected",
        rejectionReason: payment.rejection_reason,
        createdAt: payment.created_at,
        confirmedAt: payment.confirmed_at,
      })),
  }));

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Operasional komunitas" title="Iuran" description={`Tagihan dibuat ${periodLabel}.`} />

        {!canWrite && isAdmin && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Riwayat tagihan tetap bisa dilihat.
          </p>
        )}

        {paymentInfo && (
          <div className="mb-4 rounded-2xl border border-[#eae4d9] bg-white px-4 py-3 text-sm dark:border-border dark:bg-card">
            <p className="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
              Info Rekening / Pembayaran Komunitas
            </p>
            <p className="mt-1 whitespace-pre-line text-foreground">{paymentInfo}</p>
          </div>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data iuran belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <InvoiceManager
            canWrite={canWrite}
            classes={classes}
            communityId={communityId}
            invoices={invoices}
            isAdmin={isAdmin}
            dateRangeError={dateRange.error}
            endDate={dateRange.endDate}
            period={dateRange.period}
            periodLabel={periodLabel}
            students={students}
            startDate={dateRange.startDate}
            today={today}
          />
        )}
      </div>
    </main>
  );
}
