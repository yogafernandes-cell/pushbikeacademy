import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { CashbookManager, type CashTransactionRecord, type CashTransactionType } from "@/components/cashbook-manager";
import { requireCommunityBillingAccess } from "@/lib/communities/billing";
import { isCommunityOwner } from "@/lib/communities/owner";

export const metadata: Metadata = {
  title: "Kas Komunitas | Pushbike Academy Indonesia",
};

export default function CashbookPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ month?: string }>;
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
  searchParams: Promise<{ month?: string }>;
}) {
  const { communityId } = await params;
  const { month: monthParam } = await searchParams;
  const { supabase, community, isAdmin, canWrite } = await requireCommunityBillingAccess(communityId);

  if (!isAdmin) notFound();

  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub ?? "";
  const isOwner = userId ? await isCommunityOwner(supabase, communityId, userId) : false;
  if (!isOwner) notFound();

  const nowInJakarta = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  const selectedMonth = /^\d{4}-\d{2}$/.test(monthParam ?? "") ? monthParam! : nowInJakarta;
  const monthStart = `${selectedMonth}-01`;
  const [year, month] = selectedMonth.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const monthEnd = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;

  const monthLabel = new Date(`${monthStart}T00:00:00Z`).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [{ data: monthRows, error: monthError }, { data: allRows, error: allError }] = await Promise.all([
    supabase
      .from("cash_transactions")
      .select("id, type, category, amount, transaction_date, description, receipt_path, invoice_id")
      .eq("community_id", communityId)
      .gte("transaction_date", monthStart)
      .lte("transaction_date", monthEnd)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("cash_transactions")
      .select("type, amount")
      .eq("community_id", communityId),
  ]);

  let totalBalance = 0;
  for (const row of allRows ?? []) {
    totalBalance += row.type === "income" ? Number(row.amount) : -Number(row.amount);
  }

  let monthIncome = 0;
  let monthExpense = 0;
  for (const row of monthRows ?? []) {
    if (row.type === "income") monthIncome += Number(row.amount);
    else monthExpense += Number(row.amount);
  }

  const receiptPaths = (monthRows ?? [])
    .map((r) => r.receipt_path)
    .filter((p): p is string => Boolean(p));

  const signedUrlByPath = new Map<string, string>();
  if (receiptPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("cash-receipts")
      .createSignedUrls(receiptPaths, 60 * 60);
    for (const entry of signedUrls ?? []) {
      if (entry.path && entry.signedUrl) {
        signedUrlByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  const transactions: CashTransactionRecord[] = (monthRows ?? []).map((row) => ({
    id: row.id,
    type: row.type as CashTransactionType,
    category: row.category,
    amount: Number(row.amount),
    transactionDate: row.transaction_date,
    description: row.description,
    receiptPath: row.receipt_path,
    receiptUrl: row.receipt_path ? (signedUrlByPath.get(row.receipt_path) ?? null) : null,
    invoiceId: row.invoice_id,
  }));

  const loadError = monthError || allError;

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-6 print:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">Keuangan komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Kas Komunitas</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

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
            monthExpense={monthExpense}
            monthIncome={monthIncome}
            monthLabel={monthLabel}
            selectedMonth={selectedMonth}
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
