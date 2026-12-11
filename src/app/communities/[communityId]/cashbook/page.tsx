import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
import { CashbookManager, type CashTransactionRecord, type CashTransactionType } from "@/components/cashbook-manager";
import { requireCommunityBillingAccess } from "@/lib/communities/billing";
import { PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS } from "@/lib/supabase/storage";
import { formatFinancialDateRange, resolveFinancialDateRange } from "@/lib/financial-period";

export const metadata: Metadata = {
  title: "Kas Komunitas | Pushbike Academy Indonesia",
};

export default function CashbookPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{
    period?: string;
    startDate?: string;
    endDate?: string;
    month?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat kas komunitas…" />}
    >
      <CashbookContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CashbookContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{
    period?: string;
    startDate?: string;
    endDate?: string;
    month?: string;
  }>;
}) {
  const { communityId } = await params;
  const { period, startDate: startParam, endDate: endParam, month: monthParam } = await searchParams;
  const { supabase, community, isAdmin, canWrite } = await requireCommunityBillingAccess(communityId);

  if (!isAdmin) notFound();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub ?? "";

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const requestedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam ?? "") && !period
    ? monthParam
    : null;
  const dateRange = requestedMonth
    ? {
      period: "custom" as const,
      startDate: `${requestedMonth}-01`,
      endDate: `${requestedMonth}-${String(new Date(Number(requestedMonth.slice(0, 4)), Number(requestedMonth.slice(5, 7)), 0).getDate()).padStart(2, "0")}`,
      error: false,
    }
    : resolveFinancialDateRange(period, startParam, endParam, today);
  const periodStart = dateRange.startDate;
  const periodEnd = dateRange.endDate;
  const periodLabel = formatFinancialDateRange(periodStart, periodEnd);

  const [{ data: periodRows, error: periodError }, { data: allRows, error: allError }] = await Promise.all([
    supabase
      .from("cash_transactions")
      .select("id, type, category, amount, transaction_date, description, receipt_path, invoice_id, invoice_payment_id, cash_account, event_name, receipt_number, student_id, created_by, invoice_payments(proof_path)")
      .eq("community_id", communityId)
      .gte("transaction_date", periodStart)
      .lte("transaction_date", periodEnd)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("cash_transactions")
      .select("type, amount")
      .eq("community_id", communityId),
  ]);

  const studentIds = [...new Set((periodRows ?? []).map((row) => row.student_id).filter((id): id is string => Boolean(id)))];
  const creatorIds = [...new Set((periodRows ?? []).map((row) => row.created_by).filter((id): id is string => Boolean(id)))];
  const [
    { data: students, error: studentsError },
    { data: profiles, error: profilesError },
    { data: activeStudents, error: activeStudentsError },
  ] = await Promise.all([
    studentIds.length > 0
      ? supabase.from("students").select("id, name, is_active").eq("community_id", communityId).in("id", studentIds)
      : Promise.resolve({ data: [], error: null }),
    creatorIds.length > 0
      ? supabase.from("profiles").select("id, full_name").in("id", creatorIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("students").select("id, name").eq("community_id", communityId).eq("is_active", true).order("name"),
  ]);
  const studentById = new Map((students ?? []).map((student) => [student.id, student]));
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

  let totalBalance = 0;
  for (const row of allRows ?? []) {
    totalBalance += row.type === "income" ? Number(row.amount) : -Number(row.amount);
  }

  const receiptPaths = (periodRows ?? []).flatMap((row) => {
    const payment = Array.isArray(row.invoice_payments) ? row.invoice_payments[0] : row.invoice_payments;
    return [
      row.receipt_path ? { path: row.receipt_path, bucket: "cash-receipts" as const } : null,
      payment?.proof_path ? { path: payment.proof_path, bucket: "invoice-proofs" as const } : null,
    ].filter((item): item is { path: string; bucket: "cash-receipts" | "invoice-proofs" } => Boolean(item));
  });
  const cashReceiptPaths = receiptPaths.filter((item) => item.bucket === "cash-receipts").map((item) => item.path);
  const invoiceProofPaths = receiptPaths.filter((item) => item.bucket === "invoice-proofs").map((item) => item.path);
  const [cashSigned, invoiceSigned] = await Promise.all([
    cashReceiptPaths.length > 0
      ? supabase.storage.from("cash-receipts").createSignedUrls(cashReceiptPaths, PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS)
      : Promise.resolve({ data: [] }),
    invoiceProofPaths.length > 0
      ? supabase.storage.from("invoice-proofs").createSignedUrls(invoiceProofPaths, PRIVATE_STORAGE_SIGNED_URL_TTL_SECONDS)
      : Promise.resolve({ data: [] }),
  ]);
  const signedUrlByBucketPath = new Map<string, string>();
  for (const [bucket, entries] of [["cash-receipts", cashSigned.data], ["invoice-proofs", invoiceSigned.data]] as const) {
    for (const entry of entries ?? []) {
      if (entry.path && entry.signedUrl) signedUrlByBucketPath.set(`${bucket}:${entry.path}`, entry.signedUrl);
    }
  }

  const transactions: CashTransactionRecord[] = (periodRows ?? []).map((row) => {
    const payment = Array.isArray(row.invoice_payments) ? row.invoice_payments[0] : row.invoice_payments;
    const receiptPath = row.receipt_path ?? payment?.proof_path ?? null;
    const receiptBucket = row.receipt_path ? "cash-receipts" : payment?.proof_path ? "invoice-proofs" : null;
    const student = row.student_id ? studentById.get(row.student_id) : null;
    const creator = row.created_by ? profileById.get(row.created_by) : null;
    return {
    id: row.id,
    type: row.type as CashTransactionType,
    category: row.category,
    amount: Number(row.amount),
    transactionDate: row.transaction_date,
    description: row.description,
    receiptPath,
    receiptBucket,
    receiptUrl: receiptPath && receiptBucket
      ? (signedUrlByBucketPath.get(`${receiptBucket}:${receiptPath}`) ?? null)
      : null,
    invoiceId: row.invoice_id,
    cashAccount: row.cash_account,
    eventName: row.event_name,
    receiptNumber: row.receipt_number,
    studentId: row.student_id,
    studentName: student?.name ?? null,
    studentIsActive: student?.is_active ?? null,
    createdBy: row.created_by,
    createdByName: creator?.full_name ?? null,
  };
  });

  const loadError = periodError || allError || studentsError || profilesError || activeStudentsError;

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl">
        <CommunityPageHeader communityId={communityId} communityName={community.name} section="Keuangan komunitas" title="Keuangan" description={periodLabel} stickyBrand />

        {!canWrite && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100 print:hidden">
            Komunitas dalam mode baca saja. Catatan kas tetap bisa dilihat dan dicetak.
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data kas belum dapat dimuat. Pastikan migrasi database sudah dijalankan, lalu muat ulang halaman.
          </p>
        ) : (
          <CashbookManager
            canWrite={canWrite}
            communityId={communityId}
            communityName={community.name}
            dateRangeError={dateRange.error}
            endDate={periodEnd}
            period={dateRange.period}
            periodLabel={periodLabel}
            startDate={periodStart}
            students={activeStudents ?? []}
            today={today}
            totalBalance={totalBalance}
            transactions={transactions}
            userId={userId}
          />
        )}
      </div>
    </main>
  );
}
