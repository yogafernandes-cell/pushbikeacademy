"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, BookOpen, Receipt, WalletCards } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MAX_PROOF_PDF_BYTES, prepareProofFile } from "@/lib/images/prepare-proof-file";
import { FormModal } from "@/components/form-modal";
import { RupiahInput } from "@/components/rupiah-input";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type CashTransactionType = "income" | "expense";

export type CashTransactionRecord = {
  id: string;
  type: CashTransactionType;
  category: string;
  amount: number;
  transactionDate: string;
  description: string;
  receiptPath: string | null;
  receiptUrl: string | null;
  invoiceId: string | null;
};

type CashbookManagerProps = {
  communityId: string;
  communityName: string;
  transactions: CashTransactionRecord[];
  selectedMonth: string;
  monthLabel: string;
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  canWrite: boolean;
  today: string;
  userId: string;
};

const INCOME_CATEGORIES = [
  "Iuran / Pendaftaran",
  "Sponsor / Donasi",
  "Penjualan Merchandise",
  "Pemasukan Lainnya",
];

const EXPENSE_CATEGORIES = [
  "Honor Coach",
  "Sewa Lapangan / Track",
  "Perlengkapan & Alat",
  "Event / Lomba",
  "Operasional Lainnya",
];

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function CashbookManager({
  communityId,
  communityName,
  transactions,
  selectedMonth,
  monthLabel,
  totalBalance,
  monthIncome,
  monthExpense,
  canWrite,
  today,
  userId,
}: CashbookManagerProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [type, setType] = useState<CashTransactionType>("expense");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState(today);
  const [description, setDescription] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [filterType, setFilterType] = useState<"all" | CashTransactionType>("all");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const categories = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const filteredTransactions = filterType === "all"
    ? transactions
    : transactions.filter((item) => item.type === filterType);

  function handleTypeChange(nextType: CashTransactionType) {
    setType(nextType);
    setCategory(nextType === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  }

  function clearSelectedFile() {
    setReceiptFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (file?.type === "application/pdf" && file.size > MAX_PROOF_PDF_BYTES) {
      setErrorMessage("Ukuran file PDF maksimal 500 KB.");
      clearSelectedFile();
      return;
    }
    if (file && file.size > 20 * 1024 * 1024) {
      setErrorMessage("Ukuran foto sebelum dikompres maksimal 20 MB.");
      clearSelectedFile();
      return;
    }
    setErrorMessage("");
    setReceiptFile(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const amountInRupiah = Number(amount);
    if (!Number.isSafeInteger(amountInRupiah) || amountInRupiah < 1) {
      setErrorMessage("Masukkan nominal dalam rupiah, minimal Rp1.");
      notifyActionFeedback({ kind: "error", message: "Masukkan nominal dalam rupiah, minimal Rp1." });
      return;
    }
    if (!transactionDate) {
      setErrorMessage("Pilih tanggal transaksi.");
      notifyActionFeedback({ kind: "error", message: "Pilih tanggal transaksi." });
      return;
    }

    setIsSaving(true);
    try {
      const supabase = createClient();
      let receiptPath: string | null = null;

      if (receiptFile) {
        let prepared: Awaited<ReturnType<typeof prepareProofFile>>;
        try {
          prepared = await prepareProofFile(receiptFile);
        } catch (prepError) {
          setErrorMessage(prepError instanceof Error ? prepError.message : "File bukti belum bisa diproses.");
          notifyActionFeedback({ kind: "error", message: prepError instanceof Error ? prepError.message : "File bukti belum bisa diproses." });
          return;
        }

        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${prepared.ext}`;
        const storagePath = `${communityId}/${fileName}`;
        const { error: uploadError } = await supabase.storage
          .from("cash-receipts")
          .upload(storagePath, prepared.file, {
            contentType: prepared.contentType,
            upsert: false,
          });

        if (uploadError) {
          setErrorMessage("Bukti transaksi gagal diunggah. Coba lagi tanpa lampiran atau pilih file lain.");
          notifyActionFeedback({ kind: "error", message: "Bukti transaksi gagal diunggah. Coba lagi tanpa lampiran atau pilih file lain." });
          return;
        }
        receiptPath = storagePath;
      }

      const { error } = await supabase.from("cash_transactions").insert({
        community_id: communityId,
        type,
        category,
        amount: amountInRupiah,
        transaction_date: transactionDate,
        description: description.trim(),
        receipt_path: receiptPath,
        created_by: userId,
      });

      if (error) {
        if (receiptPath) {
          await supabase.storage.from("cash-receipts").remove([receiptPath]);
        }
        setErrorMessage("Transaksi kas belum berhasil disimpan. Coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Transaksi kas belum berhasil disimpan. Coba lagi." });
        return;
      }

      setAmount("");
      setDescription("");
      clearSelectedFile();
      setSuccessMessage("Transaksi kas berhasil dicatat.");
      notifyActionFeedback({ kind: "success", message: "Transaksi kas berhasil dicatat." });
      setCreateOpen(false);
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(item: CashTransactionRecord) {
    if (!window.confirm(`Hapus catatan kas "${item.category}" (${formatCurrency(item.amount)})?`)) return;
    setErrorMessage("");
    setSuccessMessage("");
    setDeletingId(item.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("cash_transactions")
        .delete()
        .eq("community_id", communityId)
        .eq("id", item.id);

      if (error) {
        setErrorMessage("Catatan kas belum berhasil dihapus. Coba lagi.");
        return;
      }

      if (item.receiptPath) {
        await supabase.storage.from("cash-receipts").remove([item.receiptPath]);
      }

      setSuccessMessage("Catatan kas berhasil dihapus.");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mt-3 space-y-4">
      {/* Print header (visible only when printing/saving as PDF) */}
      <div className="hidden print:block">
        <p className="text-xs font-semibold uppercase tracking-wider">{communityName}</p>
        <h2 className="mt-1 text-xl font-bold">Laporan Kas Komunitas – {monthLabel}</h2>
      </div>

      <section className="rounded-2xl bg-[#21452f] p-4 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[#f4c66d]">Saldo kas bersih · {monthLabel}</p>
            <p className={`mt-1 text-2xl font-black tracking-tight ${totalBalance < 0 ? "text-[#ffd2c8]" : "text-white"}`}>
              {formatCurrency(totalBalance)}
            </p>
          </div>
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f4c66d] text-[#352711]">
            <WalletCards aria-hidden="true" size={19} />
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-white/70">Kas masuk</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-[#f4c66d]">+{formatCurrency(monthIncome)}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-white/70">Pengeluaran</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">−{formatCurrency(monthExpense)}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {canWrite && (
            <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#f4c66d] px-3 text-sm font-bold text-[#352711] transition hover:brightness-95 pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => setCreateOpen(true)} type="button">
              <WalletCards aria-hidden="true" size={16} /> Catat Kas
            </button>
          )}
          <Link className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-bold text-[#1f2a23] transition hover:bg-[#f6f4ef] ${canWrite ? "" : "col-span-2"}`} href={`/communities/${communityId}/billing`}>
            <Receipt aria-hidden="true" size={16} /> {canWrite ? "Tagih Iuran" : "Lihat Iuran"}
          </Link>
        </div>
      </section>

      <nav aria-label="Bagian keuangan" className="grid grid-cols-2 gap-1 rounded-xl border border-[#eae4d9] bg-[#f0eee8] p-1 dark:border-border dark:bg-muted print:hidden">
        <Link aria-current="page" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-3 text-sm font-bold text-[#1f2a23] shadow-sm dark:bg-card dark:text-foreground" href={`/communities/${communityId}/cashbook`}>
          <BookOpen aria-hidden="true" className="text-[#bf4931]" size={16} /> Buku Kas
        </Link>
        <Link className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted-foreground transition hover:bg-white/70 dark:hover:bg-card" href={`/communities/${communityId}/billing`}>
          <Receipt aria-hidden="true" size={16} /> Iuran
        </Link>
      </nav>

      <section className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <form className="flex flex-wrap items-end gap-2" method="get">
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Bulan
            <input className="h-10 rounded-xl border border-[#eae4d9] bg-white px-3 text-sm text-foreground dark:border-border dark:bg-card" defaultValue={selectedMonth} name="month" type="month" />
          </label>
          <button className="h-10 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/85 pba-uiverse-btn pba-uiverse-btn-sm" type="submit">Tampilkan</button>
        </form>
        <button className="h-10 rounded-xl border border-[#eae4d9] bg-white px-4 text-sm font-bold transition hover:bg-muted dark:border-border dark:bg-card pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => window.print()} type="button">Cetak / Simpan PDF</button>
      </section>

      {/* Form Catat Transaksi */}
      {canWrite && (
        <div className="print:hidden">
          <FormModal open={createOpen} onClose={() => setCreateOpen(false)} title="Catat transaksi kas" description="Catat pemasukan atau pengeluaran komunitas.">
          {errorMessage && <p aria-live="assertive" className="mb-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
          <form className="pt-1" onSubmit={handleSubmit}>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              aria-pressed={type === "expense"}
              className={`min-h-11 rounded-xl px-4 text-sm font-bold transition ${type === "expense" ? "bg-rose-600 text-white" : "border border-border hover:bg-muted"} pba-uiverse-btn pba-uiverse-btn-danger`}
              onClick={() => handleTypeChange("expense")}
              type="button"
            >
              Pengeluaran
            </button>
            <button
              aria-pressed={type === "income"}
              className={`min-h-11 rounded-xl px-4 text-sm font-bold transition ${type === "income" ? "bg-emerald-600 text-white" : "border border-border hover:bg-muted"} pba-uiverse-btn`}
              onClick={() => handleTypeChange("income")}
              type="button"
            >
              Pemasukan
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">
              Kategori
              <select
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                onChange={(event) => setCategory(event.target.value)}
                value={category}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-2 text-sm font-medium">
              Nominal (rupiah)
              <RupiahInput
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                onValueChange={setAmount}
                required
                value={amount}
              />
            </label>

            <label className="grid gap-2 text-sm font-medium">
              Tanggal transaksi
              <input
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                onChange={(event) => setTransactionDate(event.target.value)}
                required
                type="date"
                value={transactionDate}
              />
            </label>

            <label className="grid gap-2 text-sm font-medium">
              Keterangan <span className="font-normal text-muted-foreground">(opsional)</span>
              <input
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                maxLength={200}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Misal: Honor Coach Budi"
                value={description}
              />
            </label>

            <div className="grid gap-2 text-sm font-medium sm:col-span-2">
              <label className="grid gap-2" htmlFor="cash-receipt-input">
                <span>
                  Bukti / Struk{" "}
                  <span className="font-normal text-muted-foreground">
                    (opsional — foto otomatis dikompres maks. 300 KB, PDF maks. 500 KB)
                  </span>
                </span>
                <input
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="block w-full text-sm text-muted-foreground file:mr-4 file:rounded-lg file:border-0 file:bg-muted file:px-4 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted/80"
                  disabled={isSaving}
                  id="cash-receipt-input"
                  onChange={handleFileChange}
                  ref={fileInputRef}
                  type="file"
                />
              </label>
              {receiptFile && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>Dipilih: {receiptFile.name}</span>
                  <button
                    className="font-medium text-destructive underline hover:opacity-80"
                    disabled={isSaving}
                    onClick={clearSelectedFile}
                    type="button"
                  >
                    Batal pilih file
                  </button>
                </div>
              )}
            </div>
          </div>

          <button
            className="mt-5 min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
            disabled={isSaving}
            type="submit"
          >
            {isSaving ? "Menyimpan…" : "Simpan transaksi"}
          </button>
          </form>
          </FormModal>
        </div>
      )}

      {errorMessage && (
        <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive print:hidden">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100 print:hidden">
          {successMessage}
        </p>
      )}

      {/* Transaction List */}
      <section aria-labelledby="cashbook-list-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black" id="cashbook-list-heading">
              Riwayat Transaksi – {monthLabel}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{filteredTransactions.length} transaksi</p>
          </div>

          <div className="flex gap-1.5 print:hidden">
            {(["all", "income", "expense"] as const).map((opt) => (
              <button
                className={`min-h-10 rounded-full px-3 text-xs font-bold transition ${filterType === opt ? "bg-[#21452f] text-white" : "border border-[#eae4d9] bg-white hover:bg-muted dark:border-border dark:bg-card"}`}
                key={opt}
                onClick={() => setFilterType(opt)}
                type="button"
              >
                {opt === "all" ? "Semua" : opt === "income" ? "Pemasukan" : "Pengeluaran"}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length > 0 ? (
          <div className="mt-4 space-y-3">
            {filteredTransactions.map((item) => (
              <article
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card sm:p-4"
                key={item.id}
              >
                <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${item.type === "income" ? "bg-[#dcf5e6] text-[#1a3626] dark:bg-emerald-950 dark:text-emerald-200" : "bg-[#ffe8df] text-[#8d1701] dark:bg-rose-950 dark:text-rose-200"}`}>
                  {item.type === "income" ? <ArrowDownLeft aria-hidden="true" size={18} /> : <ArrowUpRight aria-hidden="true" size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        item.type === "income"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200"
                      }`}
                    >
                      {item.type === "income" ? "Masuk" : "Keluar"}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatDate(item.transactionDate)}</span>
                    {item.invoiceId && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                        Otomatis dari Iuran
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 font-semibold">{item.category}</h3>
                  {item.description && (
                    <p className="mt-0.5 text-sm text-muted-foreground">{item.description}</p>
                  )}
                  {item.receiptUrl && (
                    <a
                      className="mt-2 inline-block text-xs font-medium text-primary underline print:hidden"
                      href={item.receiptUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Lihat bukti transaksi
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <p
                    className={`text-lg font-bold ${
                      item.type === "income"
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {item.type === "income" ? "+" : "−"} {formatCurrency(item.amount)}
                  </p>
                  {canWrite && (
                    <button
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-60 print:hidden pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item)}
                      type="button"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-2xl border border-dashed border-[#d8d1c5] bg-white p-5 text-center dark:border-border dark:bg-card">
            <p className="font-medium">Belum ada transaksi di bulan ini</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Catat pemasukan atau pengeluaran, atau tandai tagihan lunas di menu Iuran.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
