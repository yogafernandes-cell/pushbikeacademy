import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireCommunityStaff } from "@/lib/communities/staff";
import { InventoryManager, type CommunityBorrowedItemRecord, type InventoryItemRecord, type InventoryLoanRecord } from "@/components/inventory-manager";

export const metadata: Metadata = {
  title: "Inventaris Alat | Pushbike Academy Indonesia",
};

export default function InventoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat inventaris…" />}>
      <InventoryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function InventoryContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
  const { supabase, community, canWrite, userId } = await requireCommunityStaff(communityId);

  const [{ data: itemRows, error: itemsError }, { data: loanRows, error: loansError }, { data: borrowedRows, error: borrowedError }, { data: students }] = await Promise.all([
    supabase.from("community_inventory").select("id, name, category, total_qty, notes").eq("community_id", communityId).order("name"),
    supabase.from("inventory_loans").select("id, item_id, student_id, borrower_name, qty, borrowed_at, returned_at, notes").eq("community_id", communityId).order("created_at", { ascending: false }).limit(100),
    supabase.from("community_borrowed_items").select("id, item_name, qty, borrowed_date, returned_date, event_or_source, notes").eq("community_id", communityId).order("borrowed_date", { ascending: false }).order("created_at", { ascending: false }).limit(100),
    supabase.from("students").select("id, name").eq("community_id", communityId).eq("is_active", true).order("name"),
  ]);

  const itemById = new Map((itemRows ?? []).map((i) => [i.id, i.name]));
  const studentById = new Map((students ?? []).map((s) => [s.id, s.name]));

  const items: InventoryItemRecord[] = (itemRows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    totalQty: Number(r.total_qty),
    notes: r.notes,
  }));

  const loans: InventoryLoanRecord[] = (loanRows ?? []).map((r) => ({
    id: r.id,
    itemId: r.item_id,
    itemName: itemById.get(r.item_id) ?? "Alat",
    studentId: r.student_id,
    borrowerLabel: r.student_id ? (studentById.get(r.student_id) ?? "Rider") : (r.borrower_name || "Peminjam"),
    qty: Number(r.qty),
    borrowedAt: r.borrowed_at,
    returnedAt: r.returned_at,
    notes: r.notes,
  }));

  const borrowedItems: CommunityBorrowedItemRecord[] = (borrowedRows ?? []).map((r) => ({
    id: r.id,
    itemName: r.item_name,
    qty: Number(r.qty),
    borrowedDate: r.borrowed_date,
    returnedDate: r.returned_date,
    eventOrSource: r.event_or_source,
    notes: r.notes,
  }));

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-5 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header className="border-b border-border pb-5">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-primary">Operasional lapangan</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Inventaris &amp; Pinjaman</h1>
            </div>
            <Link className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground" href={`/communities/${communityId}`}>
              Kembali ke komunitas
            </Link>
          </div>
        </header>

        {itemsError || loansError || borrowedError ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data inventaris belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
          </p>
        ) : (
          <InventoryManager
            canWrite={canWrite}
            communityId={communityId}
            items={items}
            loans={loans}
            borrowedItems={borrowedItems}
            initialTab={query.tab === "community-borrowed" ? "community-borrowed" : "items"}
            students={students ?? []}
            today={today}
            userId={userId}
          />
        )}
      </div>
    </main>
  );
}
