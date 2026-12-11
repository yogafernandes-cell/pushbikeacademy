"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { WalletCards } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { downloadCsv } from "@/lib/csv";
import { prepareProofFile } from "@/lib/images/prepare-proof-file";
import { FormModal } from "@/components/form-modal";
import { RupiahInput } from "@/components/rupiah-input";
import type { FinancialPeriod } from "@/lib/financial-period";

export type InvoiceStatus = "unpaid" | "paid" | "void";
export type InvoicePaymentStatus = "pending" | "confirmed" | "rejected";

export type InvoicePaymentRecord = {
  id: string;
  amount: number;
  paymentDate: string;
  cashAccount: "cash" | "bank" | "ewallet" | null;
  eventName: string | null;
  referenceNumber: string | null;
  proofPath: string | null;
  proofUrl: string | null;
  status: InvoicePaymentStatus;
  rejectionReason: string | null;
  createdAt: string;
  confirmedAt: string | null;
};

export type InvoiceStudentOption = {
  id: string;
  name: string;
};

export type InvoiceClassOption = {
  id: string;
  name: string;
  studentIds: string[];
};

export type InvoiceRecord = {
  id: string;
  studentId: string;
  studentName: string;
  studentIsActive: boolean;
  parentPhone: string | null;
  title: string;
  amount: number;
  createdAt: string;
  dueDate: string | null;
  status: InvoiceStatus;
  paidAt: string | null;
  proofPath?: string | null;
  proofUrl?: string | null;
  payments: InvoicePaymentRecord[];
};

type InvoiceManagerProps = {
  communityId: string;
  invoices: InvoiceRecord[];
  students: InvoiceStudentOption[];
  classes: InvoiceClassOption[];
  isAdmin: boolean;
  canWrite: boolean;
  today: string;
  period: FinancialPeriod;
  periodLabel: string;
  startDate: string;
  endDate: string;
  dateRangeError: boolean;
};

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
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function statusLabel(invoice: InvoiceRecord, today: string) {
  const paidAmount = invoice.payments
    .filter((payment) => payment.status === "confirmed")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const pendingAmount = invoice.payments
    .filter((payment) => payment.status === "pending")
    .reduce((sum, payment) => sum + payment.amount, 0);
  if (invoice.status === "void") return "Dibatalkan";
  if (invoice.status === "paid" || (invoice.amount > 0 && paidAmount >= invoice.amount)) return "Lunas";
  if (paidAmount > 0) return "Sebagian";
  if (pendingAmount > 0 || invoice.proofPath) return "Menunggu konfirmasi";
  if (invoice.dueDate && invoice.dueDate < today) return "Terlambat";
  return "Belum lunas";
}

function getPaidAmount(invoice: InvoiceRecord) {
  return invoice.payments
    .filter((payment) => payment.status === "confirmed")
    .reduce((sum, payment) => sum + payment.amount, 0);
}

function getPendingAmount(invoice: InvoiceRecord) {
  return invoice.payments
    .filter((payment) => payment.status === "pending")
    .reduce((sum, payment) => sum + payment.amount, 0);
}

function getAvailableBalance(invoice: InvoiceRecord) {
  return Math.max(0, invoice.amount - getPaidAmount(invoice) - getPendingAmount(invoice));
}

function dueBeforeMonths(today: string, months: number) {
  const [year, month, day] = today.split("-").map(Number);
  const targetMonthIndex = year * 12 + month - 1 - months;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12 + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

function getWhatsAppUrl(invoice: InvoiceRecord) {
  if (!invoice.parentPhone) return null;
  const remainingAmount = Math.max(0, invoice.amount - getPaidAmount(invoice));
  if (remainingAmount === 0) return null;

  const rawPhone = invoice.parentPhone.trim();
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return null;

  const phone = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62") || rawPhone.startsWith("+")
      ? digits
      : digits.startsWith("8")
        ? `62${digits}`
        : digits;
  const dueDateText = invoice.dueDate ? ` Jatuh tempo ${formatDate(invoice.dueDate)}.` : "";
  const message = `Halo, kami mengingatkan sisa iuran ${invoice.title} untuk Rider ${invoice.studentName} sebesar ${formatCurrency(remainingAmount)}.${dueDateText}`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function InvoiceManager({
  communityId,
  invoices,
  students,
  classes,
  isAdmin,
  canWrite,
  today,
  period,
  periodLabel,
  startDate,
  endDate,
  dateRangeError,
}: InvoiceManagerProps) {
  const router = useRouter();
  const [filterPaymentState, setFilterPaymentState] = useState("all");
  const [filterAging, setFilterAging] = useState("all");
  const [filterStudentStatus, setFilterStudentStatus] = useState("all");
  const [filterStudent, setFilterStudent] = useState("all");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterProof, setFilterProof] = useState("all");
  const [tab, setTab] = useState<"single" | "bulk">("single");
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<InvoiceRecord | null>(null);
  const [paymentMode, setPaymentMode] = useState<"parent" | "manual">("manual");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentAccount, setPaymentAccount] = useState<"cash" | "bank" | "ewallet">("cash");
  const [paymentDate, setPaymentDate] = useState(today);
  const [paymentEvent, setPaymentEvent] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentFile, setPaymentFile] = useState<File | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const studentsInRange = [...new Map(invoices.map((invoice) => [invoice.studentId, invoice.studentName])).entries()];
  const filteredInvoices = invoices.filter((invoice) => {
    const paidAmount = getPaidAmount(invoice);
    const pendingAmount = getPendingAmount(invoice);
    const hasProof = Boolean(invoice.proofPath || invoice.payments.some((payment) => payment.proofPath));
    if (filterPaymentState === "paid" && !(invoice.status === "paid" || (invoice.status !== "void" && invoice.amount > 0 && paidAmount >= invoice.amount))) return false;
    if (filterPaymentState === "partial" && !(paidAmount > 0 && paidAmount < invoice.amount)) return false;
    if (filterPaymentState === "unpaid" && !(invoice.status !== "void" && paidAmount === 0 && pendingAmount === 0)) return false;
    if (filterPaymentState === "pending" && pendingAmount === 0 && !invoice.proofPath) return false;
    if (filterAging !== "all") {
      const months = Number(filterAging);
      if (!invoice.dueDate || invoice.dueDate >= dueBeforeMonths(today, months) || (invoice.amount > 0 && paidAmount >= invoice.amount) || invoice.status === "void") return false;
    }
    if (filterStudentStatus === "active" && !invoice.studentIsActive) return false;
    if (filterStudentStatus === "inactive" && invoice.studentIsActive) return false;
    if (filterStudent !== "all" && invoice.studentId !== filterStudent) return false;
    if (filterProof === "with" && !hasProof) return false;
    if (filterProof === "without" && hasProof) return false;
    const search = filterSearch.trim().toLocaleLowerCase("id");
    const searchable = `${invoice.title} ${invoice.studentName} ${invoice.payments.map((payment) => payment.referenceNumber ?? "").join(" ")}`.toLocaleLowerCase("id");
    return !search || searchable.includes(search);
  });
  const unpaidInvoiceCount = filteredInvoices.filter((invoice) =>
    invoice.status !== "void" && getPaidAmount(invoice) < invoice.amount
  ).length;
  const partialInvoiceCount = filteredInvoices.filter((invoice) =>
    getPaidAmount(invoice) > 0 && getPaidAmount(invoice) < invoice.amount
  ).length;

  useEffect(() => {
    const syncFromHash = () => setCreateOpen(window.location.hash === "#add-invoice");
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  function closeCreateModal() {
    setCreateOpen(false);
    if (window.location.hash === "#add-invoice") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const invoiceTitle = title.trim();
    if (!invoiceTitle) {
      setErrorMessage("Masukkan nama tagihan.");
      notifyActionFeedback({ kind: "error", message: "Masukkan nama tagihan." });
      return;
    }

    const amountInRupiah = Number(amount);
    if (!Number.isSafeInteger(amountInRupiah) || amountInRupiah < 1) {
      setErrorMessage("Masukkan jumlah tagihan dalam rupiah, minimal Rp1.");
      notifyActionFeedback({ kind: "error", message: "Masukkan jumlah tagihan dalam rupiah, minimal Rp1." });
      return;
    }

    setIsCreating(true);
    try {
      const { error } = await createClient().from("invoices").insert({
        community_id: communityId,
        student_id: studentId,
        title: invoiceTitle,
        amount: amountInRupiah,
        due_date: dueDate || null,
        status: "unpaid",
      });

      if (error) {
        setErrorMessage("Tagihan belum berhasil dibuat. Periksa data lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Tagihan belum berhasil dibuat. Periksa data lalu coba lagi." });
        return;
      }

      setStudentId("");
      setTitle("");
      setAmount("");
      setDueDate("");
      setSuccessMessage("Tagihan berhasil dibuat.");
      notifyActionFeedback({ kind: "success", message: "Tagihan berhasil dibuat." });
      closeCreateModal();
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsCreating(false);
    }
  }

  async function updateInvoiceStatus(invoice: InvoiceRecord, status: InvoiceStatus) {
    const actionLabel = status === "paid" ? "Tandai lunas" : status === "unpaid" ? "Koreksi menjadi belum lunas" : "Batalkan tagihan";
    if (!window.confirm(`${actionLabel}: ${invoice.title} untuk ${invoice.studentName}?`)) return;

    setErrorMessage("");
    setSuccessMessage("");
    setUpdatingId(invoice.id);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("set_invoice_status", {
        p_community_id: communityId,
        p_invoice_id: invoice.id,
        p_status: status,
      });

      if (error) {
        setErrorMessage("Status tagihan belum berhasil diubah. Coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Status tagihan belum berhasil diubah. Coba lagi." });
        return;
      }

      if (status === "void" && invoice.proofPath) {
        const { error: removeError } = await supabase.storage
          .from("invoice-proofs")
          .remove([invoice.proofPath]);
        if (removeError) {
          setErrorMessage("Tagihan dibatalkan, tetapi bukti pembayaran belum terhapus.");
          router.refresh();
          return;
        }

        const { error: clearProofError } = await supabase
          .from("invoices")
          .update({ proof_path: null })
          .eq("community_id", communityId)
          .eq("id", invoice.id);
        if (clearProofError) {
          setErrorMessage("Tagihan dibatalkan, tetapi tautan bukti pembayaran belum dibersihkan.");
          router.refresh();
          return;
        }
      }

      setSuccessMessage("Status tagihan berhasil diperbarui.");
      notifyActionFeedback({ kind: "success", message: "Status tagihan berhasil diperbarui." });
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setUpdatingId(null);
    }
  }

  function openPaymentModal(invoice: InvoiceRecord, mode: "parent" | "manual") {
    setPaymentInvoice(invoice);
    setPaymentMode(mode);
    setPaymentAmount(String(Math.min(getAvailableBalance(invoice), 2147483647)));
    setPaymentAccount("cash");
    setPaymentDate(today);
    setPaymentEvent("");
    setPaymentReference("");
    setPaymentFile(null);
    setErrorMessage("");
  }

  function closePaymentModal() {
    setPaymentInvoice(null);
    setPaymentFile(null);
  }

  async function handlePaymentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentInvoice) return;
    setErrorMessage("");
    setSuccessMessage("");
    const amountInRupiah = Number(paymentAmount);
    if (!Number.isSafeInteger(amountInRupiah) || amountInRupiah < 1 || amountInRupiah > 2147483647) {
      setErrorMessage("Nominal cicilan harus antara Rp1 dan Rp2.147.483.647.");
      return;
    }
    if (amountInRupiah > getAvailableBalance(paymentInvoice)) {
      setErrorMessage("Nominal melebihi sisa tagihan yang belum diajukan atau dicatat.");
      return;
    }
    if (paymentMode === "parent" && !paymentFile) {
      setErrorMessage("Unggah bukti pembayaran.");
      return;
    }
    if (paymentMode === "manual" && !paymentDate) {
      setErrorMessage("Pilih tanggal pembayaran.");
      return;
    }

    setSavingPayment(true);
    let uploadedPath: string | null = null;
    try {
      const supabase = createClient();
      if (paymentMode === "parent" && paymentFile) {
        const prepared = await prepareProofFile(paymentFile);
        uploadedPath = `${communityId}/${paymentInvoice.id}/${crypto.randomUUID()}.${prepared.ext}`;
        const { error: uploadError } = await supabase.storage.from("invoice-proofs").upload(uploadedPath, prepared.file, {
          contentType: prepared.contentType,
          upsert: false,
        });
        if (uploadError) {
          setErrorMessage("Bukti pembayaran gagal diunggah. Coba lagi.");
          notifyActionFeedback({ kind: "error", message: "Bukti pembayaran gagal diunggah. Coba lagi." });
          return;
        }
      }

      const { error } = paymentMode === "parent"
        ? await supabase.rpc("submit_invoice_payment", {
          p_community_id: communityId,
          p_invoice_id: paymentInvoice.id,
          p_amount: amountInRupiah,
          p_cash_account: paymentAccount,
          p_event_name: paymentEvent.trim() || null,
          p_reference_number: paymentReference.trim() || null,
          p_proof_path: uploadedPath,
        })
        : await supabase.rpc("record_invoice_payment", {
          p_community_id: communityId,
          p_invoice_id: paymentInvoice.id,
          p_amount: amountInRupiah,
          p_cash_account: paymentAccount,
          p_payment_date: paymentDate,
          p_event_name: paymentEvent.trim() || null,
          p_reference_number: paymentReference.trim() || null,
        });

      if (error) {
        const cleanup = uploadedPath
          ? await supabase.storage.from("invoice-proofs").remove([uploadedPath])
          : { error: null };
        const message = cleanup.error
          ? "Pembayaran gagal disimpan dan file bukti sementara belum terhapus. Hubungi admin."
          : "Pembayaran belum berhasil disimpan. Periksa saldo tagihan dan coba lagi.";
        setErrorMessage(message);
        notifyActionFeedback({ kind: "error", message });
        return;
      }

      setSuccessMessage(paymentMode === "parent" ? "Bukti cicilan berhasil dikirim untuk diperiksa." : "Pembayaran berhasil dicatat di Buku Kas.");
      notifyActionFeedback({ kind: "success", message: paymentMode === "parent" ? "Bukti cicilan berhasil dikirim untuk diperiksa." : "Pembayaran berhasil dicatat di Buku Kas." });
      closePaymentModal();
      router.refresh();
    } catch (error) {
      let cleanupFailed = false;
      if (uploadedPath) {
        try {
          const { error: cleanupError } = await createClient().storage.from("invoice-proofs").remove([uploadedPath]);
          cleanupFailed = Boolean(cleanupError);
        } catch {
          cleanupFailed = true;
        }
      }
      const message = cleanupFailed
        ? "Pembayaran gagal disimpan dan file bukti sementara belum terhapus. Hubungi admin."
        : error instanceof Error ? error.message : "Koneksi belum siap. Periksa jaringan, lalu coba lagi.";
      setErrorMessage(message);
      notifyActionFeedback({ kind: "error", message });
    } finally {
      setSavingPayment(false);
    }
  }

  async function confirmPayment(payment: InvoicePaymentRecord) {
    setErrorMessage("");
    setUpdatingId(payment.id);
    try {
      const { error } = await createClient().rpc("confirm_invoice_payment", {
        p_community_id: communityId,
        p_payment_id: payment.id,
        p_cash_account: payment.cashAccount ?? "cash",
      });
      if (error) {
        setErrorMessage("Pembayaran belum berhasil dikonfirmasi. Muat ulang halaman lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Pembayaran belum berhasil dikonfirmasi. Muat ulang halaman lalu coba lagi." });
      } else {
        setSuccessMessage("Pembayaran dikonfirmasi dan dicatat di Buku Kas.");
        notifyActionFeedback({ kind: "success", message: "Pembayaran dikonfirmasi dan dicatat di Buku Kas." });
        router.refresh();
      }
    } catch {
      setErrorMessage("Koneksi terputus. Status pembayaran belum dapat dipastikan, muat ulang halaman.");
    }
    finally {
      setUpdatingId(null);
    }
  }

  async function rejectPayment(payment: InvoicePaymentRecord) {
    const reason = window.prompt("Alasan penolakan (opsional):");
    if (reason === null) return;
    setErrorMessage("");
    setUpdatingId(payment.id);
    try {
      const { error } = await createClient().rpc("reject_invoice_payment", {
        p_community_id: communityId,
        p_payment_id: payment.id,
        p_reason: reason.trim() || null,
      });
      if (error) {
        setErrorMessage("Pembayaran belum berhasil ditolak. Muat ulang halaman lalu coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Pembayaran belum berhasil ditolak. Muat ulang halaman lalu coba lagi." });
      } else {
        setSuccessMessage("Pengajuan pembayaran ditolak.");
        notifyActionFeedback({ kind: "success", message: "Pengajuan pembayaran ditolak." });
        router.refresh();
      }
    } catch {
      setErrorMessage("Koneksi terputus. Status pembayaran belum dapat dipastikan, muat ulang halaman.");
    }
    finally {
      setUpdatingId(null);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `iuran-komunitas-${startDate}-${endDate}.csv`,
      ["Nama Tagihan", "Rider", "Status Rider", "Nominal Tagihan (IDR)", "Terbayar (IDR)", "Sisa Tagihan (IDR)", "Jatuh Tempo", "Status", "Jumlah Cicilan", "Lampiran"],
      filteredInvoices.map((inv) => [
        inv.title,
        inv.studentName,
        inv.studentIsActive ? "Aktif" : "Nonaktif",
        inv.amount,
        getPaidAmount(inv),
        Math.max(0, inv.amount - getPaidAmount(inv)),
        inv.dueDate ?? "",
        statusLabel(inv, today),
        inv.payments.length,
        inv.proofPath || inv.payments.some((payment) => payment.proofPath) ? "Ya" : "Tidak",
      ]),
    );
  }

  return (
    <div className="mt-3 space-y-4">
      <section
        aria-label="Ringkasan iuran"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#21452f] px-4 py-3 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:px-5 sm:py-4"
      >
        <div className="text-sm">
          <span className="block text-[10px] font-extrabold uppercase tracking-[.14em] text-white/70">Iuran · {periodLabel}</span>
          <span className="mt-0.5 block text-2xl font-black tracking-tight">{filteredInvoices.length} Tagihan</span>
          <span className="mt-1 block text-xs text-white/75">{unpaidInvoiceCount} belum lunas · {partialInvoiceCount} sebagian</span>
        </div>
      </section>

      <section className="space-y-3 print:hidden">
        <form className="flex flex-wrap items-end gap-2" method="get">
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Periode dibuat
            <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" defaultValue={period} name="period">
              <option value="today">Hari ini</option>
              <option value="this_week">Minggu ini</option>
              <option value="this_month">Bulan ini</option>
              <option value="last_month">Bulan lalu</option>
              <option value="this_year">Tahun ini</option>
              <option value="custom">Rentang tanggal</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Dari
            <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" defaultValue={startDate} name="startDate" type="date" />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Sampai
            <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" defaultValue={endDate} name="endDate" type="date" />
          </label>
          <button className="h-10 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground pba-uiverse-btn pba-uiverse-btn-sm" type="submit">Tampilkan</button>
        </form>

        <div className="grid gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Status bayar
            <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(event) => setFilterPaymentState(event.target.value)} value={filterPaymentState}>
              <option value="all">Semua status</option>
              <option value="paid">Lunas</option>
              <option value="partial">Sebagian</option>
              <option value="unpaid">Belum bayar</option>
              <option value="pending">Menunggu konfirmasi</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Lama tunggakan
            <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(event) => setFilterAging(event.target.value)} value={filterAging}>
              <option value="all">Semua durasi</option>
              <option value="1">Lebih dari 1 bulan</option>
              <option value="2">Lebih dari 2 bulan</option>
              <option value="3">Lebih dari 3 bulan</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Status Rider
            <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(event) => setFilterStudentStatus(event.target.value)} value={filterStudentStatus}>
              <option value="all">Aktif dan nonaktif</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Rider
            <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(event) => setFilterStudent(event.target.value)} value={filterStudent}>
              <option value="all">Semua Rider</option>
              {studentsInRange.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Lampiran bukti
            <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(event) => setFilterProof(event.target.value)} value={filterProof}>
              <option value="all">Ada atau tidak</option>
              <option value="with">Ada bukti</option>
              <option value="without">Tanpa bukti</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Pencarian
            <input className="h-10 rounded-xl border border-input bg-background px-3 text-sm" onChange={(event) => setFilterSearch(event.target.value)} placeholder="Nama tagihan, Rider, nomor bukti" value={filterSearch} />
          </label>
        </div>
      </section>
      {dateRangeError && (
        <p className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
          Rentang tanggal tidak valid. Filter dikembalikan ke bulan ini.
        </p>
      )}

      {isAdmin && canWrite && (
        <>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]"
          id="add-invoice"
          onClick={() => setCreateOpen(true)}
          type="button"
        >
          <WalletCards aria-hidden="true" size={16} /> Buat iuran
        </button>
        <FormModal open={createOpen} onClose={closeCreateModal} title="Buat iuran" description="Buat tagihan untuk satu Rider atau beberapa Rider sekaligus.">
        <div className="rounded-2xl border border-border bg-card p-2 sm:p-4">
          {errorMessage && <p aria-live="assertive" className="mb-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
            <button
              aria-pressed={tab === "single"}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${tab === "single" ? "bg-primary text-primary-foreground" : "hover:bg-muted"} pba-uiverse-btn pba-uiverse-btn-sm`}
              onClick={() => setTab("single")}
              type="button"
            >
              Tagihan satu Rider
            </button>
            <button
              aria-pressed={tab === "bulk"}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${tab === "bulk" ? "bg-primary text-primary-foreground" : "hover:bg-muted"} pba-uiverse-btn pba-uiverse-btn-sm`}
              onClick={() => setTab("bulk")}
              type="button"
            >
              Tagihan massal
            </button>
          </div>

          {tab === "single" ? (
            <form className="mt-4" onSubmit={createInvoice}>
              <h2 className="font-semibold">Buat tagihan</h2>
              {students.length > 0 ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-2 text-sm font-medium">
                    Rider
                    <select
                      className="h-11 rounded-xl border border-input bg-background px-3"
                      disabled={isCreating}
                      onChange={(event) => setStudentId(event.target.value)}
                      required
                      value={studentId}
                    >
                      <option value="">Pilih Rider</option>
                      {students.map((student) => (
                        <option key={student.id} value={student.id}>{student.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="grid gap-2 text-sm font-medium">
                    Nama tagihan
                    <input
                      className="h-11 rounded-xl border border-input bg-background px-3"
                      disabled={isCreating}
                      maxLength={120}
                      onChange={(event) => setTitle(event.target.value)}
                      required
                      value={title}
                    />
                  </label>

                  <label className="grid gap-2 text-sm font-medium">
                    Jumlah (rupiah)
                    <RupiahInput
                      className="h-11 rounded-xl border border-input bg-background px-3"
                      disabled={isCreating}
                      onValueChange={setAmount}
                      required
                      value={amount}
                    />
                  </label>

                  <label className="grid gap-2 text-sm font-medium">
                    Jatuh tempo <span className="font-normal text-muted-foreground">(opsional)</span>
                    <input
                      className="h-11 rounded-xl border border-input bg-background px-3"
                      disabled={isCreating}
                      onChange={(event) => setDueDate(event.target.value)}
                      type="date"
                      value={dueDate}
                    />
                  </label>
                </div>
              ) : (
                <p className="mt-3 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                  Belum ada Rider aktif. Tambahkan Rider sebelum membuat tagihan.
                </p>
              )}

              <button
                className="mt-5 h-11 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
                disabled={isCreating || students.length === 0}
                type="submit"
              >
                {isCreating ? "Menyimpan…" : "Buat tagihan"}
              </button>
            </form>
          ) : (
            <BulkInvoiceForm
              classes={classes}
              communityId={communityId}
              onCreated={closeCreateModal}
              router={router}
              setErrorMessage={setErrorMessage}
              setSuccessMessage={setSuccessMessage}
              students={students}
            />
          )}
        </div>
        </FormModal>
        </>
      )}

      <section aria-labelledby="invoice-list-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold" id="invoice-list-heading">Daftar iuran</h2>
            <p className="mt-1 text-sm text-muted-foreground">{filteredInvoices.length} iuran · dibuat {periodLabel}</p>
          </div>
          {isAdmin && invoices.length > 0 && (
            <button
              className="min-h-10 rounded-xl border border-border bg-card px-4 text-sm font-medium transition hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm"
              onClick={handleExportCsv}
              type="button"
            >
              Ekspor CSV
            </button>
          )}
        </div>

        {filteredInvoices.length > 0 ? (
          <div className="mt-4 space-y-3">
            {filteredInvoices.map((invoice) => {
              const label = statusLabel(invoice, today);
              const whatsAppUrl = getWhatsAppUrl(invoice);
              const paidAmount = getPaidAmount(invoice);
              const pendingAmount = getPendingAmount(invoice);
              const balance = Math.max(0, invoice.amount - paidAmount);
              return (
                <article className="rounded-2xl border border-border bg-card p-5 sm:p-6" key={invoice.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{invoice.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {invoice.studentName}{!invoice.studentIsActive && " · Rider nonaktif"}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${label === "Lunas" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : label === "Dibatalkan" ? "bg-muted text-muted-foreground" : label === "Menunggu konfirmasi" ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : label === "Terlambat" ? "bg-destructive/10 text-destructive" : label === "Sebagian" ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"}`}>
                      {label}
                    </span>
                  </div>

                  <p className="mt-4 text-xl font-semibold">{formatCurrency(invoice.amount)}</p>
                  {invoice.status !== "void" && (
                    <div className="mt-2 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                      <span>Terbayar: {formatCurrency(paidAmount)}</span>
                      <span>Sisa tagihan: {formatCurrency(balance)}</span>
                      {pendingAmount > 0 && <span className="sm:col-span-2">Menunggu pemeriksaan: {formatCurrency(pendingAmount)}</span>}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    {invoice.dueDate && <span>Jatuh tempo {formatDate(invoice.dueDate)}</span>}
                    {invoice.paidAt && <span>Dibayar {new Date(invoice.paidAt).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}</span>}
                    <span>Dibuat {formatDate(invoice.createdAt.slice(0, 10))}</span>
                    {invoice.proofUrl && (
                      <a
                        className="font-medium text-primary underline"
                        href={invoice.proofUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        Lihat bukti transfer
                      </a>
                    )}
                  </div>

                  {invoice.payments.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-border pt-3">
                      <h4 className="text-sm font-semibold">Riwayat pembayaran</h4>
                      {invoice.payments.map((payment) => (
                        <div className="rounded-xl bg-muted/60 p-3 text-sm" key={payment.id}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">{formatCurrency(payment.amount)} · {formatDate(payment.paymentDate)}</span>
                            <span>{payment.status === "confirmed" ? "Dikonfirmasi" : payment.status === "pending" ? "Menunggu konfirmasi" : "Ditolak"}</span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {payment.cashAccount === "cash" ? "Kas tunai" : payment.cashAccount === "bank" ? "Bank" : payment.cashAccount === "ewallet" ? "E-wallet" : "Akun belum diketahui"}
                            {payment.eventName ? ` · ${payment.eventName}` : ""}
                            {payment.referenceNumber ? ` · Bukti ${payment.referenceNumber}` : ""}
                          </p>
                          {payment.proofUrl && (
                            <a className="mt-1 inline-block text-xs font-medium text-primary underline" href={payment.proofUrl} rel="noopener noreferrer" target="_blank">
                              Lihat bukti pembayaran
                            </a>
                          )}
                          {payment.rejectionReason && <p className="mt-1 text-xs text-destructive">Alasan: {payment.rejectionReason}</p>}
                          {isAdmin && canWrite && payment.status === "pending" && (
                            <div className="mt-2 flex gap-2">
                              <button className="min-h-9 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-60" disabled={updatingId === payment.id} onClick={() => void confirmPayment(payment)} type="button">Konfirmasi</button>
                              <button className="min-h-9 rounded-lg border border-border px-3 text-xs font-semibold text-destructive disabled:opacity-60" disabled={updatingId === payment.id} onClick={() => void rejectPayment(payment)} type="button">Tolak</button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {isAdmin && canWrite && (
                    <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
                      {invoice.status === "unpaid" && (
                        <>
                          {getAvailableBalance(invoice) > 0 && (
                            <button className="min-h-10 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => openPaymentModal(invoice, "manual")} type="button">
                              Catat pembayaran
                            </button>
                          )}
                          {paidAmount === 0 && pendingAmount === 0 && (
                            <button className="min-h-10 rounded-xl border border-border px-4 text-sm font-medium text-muted-foreground pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={updatingId === invoice.id} onClick={() => updateInvoiceStatus(invoice, "void")} type="button">
                              Batalkan tagihan
                            </button>
                          )}
                          {whatsAppUrl ? (
                            <a
                              className="inline-flex min-h-10 items-center rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-muted"
                              href={whatsAppUrl}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              Buka WhatsApp
                            </a>
                          ) : (
                            <span className="inline-flex min-h-10 items-center px-2 text-xs text-muted-foreground">
                              Nomor WhatsApp orang tua belum diisi.
                            </span>
                          )}
                        </>
                      )}
                      {invoice.status === "paid" && (
                        <button
                          className="min-h-10 rounded-xl border border-border px-4 text-sm font-medium text-muted-foreground disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
                          disabled={updatingId === invoice.id}
                          onClick={() => updateInvoiceStatus(invoice, "unpaid")}
                          type="button"
                        >
                          Koreksi jadi belum lunas
                        </button>
                      )}
                    </div>
                  )}
                  {!isAdmin && canWrite && invoice.status === "unpaid" && getAvailableBalance(invoice) > 0 && (
                    <div className="mt-4 border-t border-border pt-3">
                      <button className="min-h-10 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => openPaymentModal(invoice, "parent")} type="button">
                        Kirim bukti cicilan
                      </button>
                      <p className="mt-1.5 text-xs text-muted-foreground">Foto dikompres otomatis. Pembayaran masuk ke kas setelah admin mengonfirmasi.</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">Tidak ada iuran pada filter ini</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isAdmin ? "Sesuaikan filter atau buat tagihan baru." : "Sesuaikan filter periode untuk melihat tagihan."}
            </p>
          </div>
        )}
      </section>

      <FormModal
        open={Boolean(paymentInvoice)}
        onClose={closePaymentModal}
        title={paymentMode === "parent" ? "Kirim bukti cicilan" : "Catat pembayaran"}
        description={paymentInvoice ? `${paymentInvoice.title} · ${paymentInvoice.studentName}` : ""}
      >
        {paymentInvoice && (
          <form className="space-y-4" onSubmit={handlePaymentSubmit}>
            {errorMessage && <p aria-live="assertive" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{errorMessage}</p>}
            <p className="rounded-xl bg-muted px-4 py-3 text-sm">
              Sisa yang dapat dicatat: <strong>{formatCurrency(getAvailableBalance(paymentInvoice))}</strong>
            </p>
            <label className="grid gap-2 text-sm font-medium">
              Nominal cicilan
              <RupiahInput className="h-11 rounded-xl border border-input bg-background px-3" disabled={savingPayment} onValueChange={setPaymentAmount} required value={paymentAmount} />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Akun kas
              <select className="h-11 rounded-xl border border-input bg-background px-3" disabled={savingPayment}               onChange={(event) => {
                const value = event.target.value;
                if (value === "cash" || value === "bank" || value === "ewallet") setPaymentAccount(value);
              }} required value={paymentAccount}>
                <option value="cash">Kas tunai</option>
                <option value="bank">Bank</option>
                <option value="ewallet">E-wallet</option>
              </select>
            </label>
            {paymentMode === "manual" && (
              <label className="grid gap-2 text-sm font-medium">
                Tanggal pembayaran
                <input className="h-11 rounded-xl border border-input bg-background px-3" disabled={savingPayment} onChange={(event) => setPaymentDate(event.target.value)} required type="date" value={paymentDate} />
              </label>
            )}
            <label className="grid gap-2 text-sm font-medium">
              Kegiatan / event <span className="font-normal text-muted-foreground">(opsional)</span>
              <input className="h-11 rounded-xl border border-input bg-background px-3" disabled={savingPayment} maxLength={120} onChange={(event) => setPaymentEvent(event.target.value)} value={paymentEvent} />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Nomor bukti <span className="font-normal text-muted-foreground">(opsional)</span>
              <input className="h-11 rounded-xl border border-input bg-background px-3" disabled={savingPayment} maxLength={80} onChange={(event) => setPaymentReference(event.target.value)} value={paymentReference} />
            </label>
            {paymentMode === "parent" && (
              <label className="grid gap-2 text-sm font-medium">
                Bukti pembayaran
                <input accept="image/png,image/jpeg,image/webp,application/pdf" className="block w-full text-sm text-muted-foreground" disabled={savingPayment} onChange={(event) => setPaymentFile(event.target.files?.[0] ?? null)} required type="file" />
                <span className="text-xs font-normal text-muted-foreground">Foto dikompres otomatis; PDF maksimal 500 KB.</span>
              </label>
            )}
            <button className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-60 pba-uiverse-btn" disabled={savingPayment || getAvailableBalance(paymentInvoice) <= 0} type="submit">
              {savingPayment ? "Menyimpan…" : paymentMode === "parent" ? "Kirim bukti pembayaran" : "Simpan pembayaran"}
            </button>
          </form>
        )}
      </FormModal>

      {errorMessage && (
        <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
          {successMessage}
        </p>
      )}
    </div>
  );
}

function BulkInvoiceForm({
  communityId,
  students,
  classes,
  onCreated,
  setErrorMessage,
  setSuccessMessage,
  router,
}: {
  communityId: string;
  students: InvoiceStudentOption[];
  classes: InvoiceClassOption[];
  onCreated: () => void;
  setErrorMessage: (v: string) => void;
  setSuccessMessage: (v: string) => void;
  router: ReturnType<typeof useRouter>;
}) {
  const [bulkTitle, setBulkTitle] = useState("");
  const [bulkAmount, setBulkAmount] = useState("");
  const [bulkDueDate, setBulkDueDate] = useState("");
  const [bulkTarget, setBulkTarget] = useState("all");
  const [isSaving, setIsSaving] = useState(false);

  const targetStudentIds: string[] = bulkTarget === "all"
    ? students.map((s) => s.id)
    : (classes.find((c) => c.id === bulkTarget)?.studentIds ?? []).filter((id) =>
      students.some((s) => s.id === id)
    );

  async function handleBulkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const invoiceTitle = bulkTitle.trim();
    if (!invoiceTitle) { setErrorMessage("Masukkan nama tagihan."); notifyActionFeedback({ kind: "error", message: "Masukkan nama tagihan." }); return; }
    const amountInRupiah = Number(bulkAmount);
    if (!Number.isSafeInteger(amountInRupiah) || amountInRupiah < 1) {
      setErrorMessage("Masukkan jumlah tagihan dalam rupiah, minimal Rp1.");
      notifyActionFeedback({ kind: "error", message: "Masukkan jumlah tagihan dalam rupiah, minimal Rp1." });
      return;
    }
    if (targetStudentIds.length === 0) {
      setErrorMessage("Tidak ada Rider aktif pada target yang dipilih.");
      notifyActionFeedback({ kind: "error", message: "Tidak ada Rider aktif pada target yang dipilih." });
      return;
    }
    if (!window.confirm(`Buat ${targetStudentIds.length} tagihan "${invoiceTitle}"?`)) return;

    setIsSaving(true);
    try {
      const rows = targetStudentIds.map((studentId) => ({
        community_id: communityId,
        student_id: studentId,
        title: invoiceTitle,
        amount: amountInRupiah,
        due_date: bulkDueDate || null,
        status: "unpaid",
      }));

      const { error } = await createClient().from("invoices").insert(rows);
      if (error) {
        setErrorMessage("Tagihan massal belum berhasil dibuat. Coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Tagihan massal belum berhasil dibuat. Coba lagi." });
        return;
      }
      setBulkTitle("");
      setBulkAmount("");
      setBulkDueDate("");
      setBulkTarget("all");
      setSuccessMessage(`${targetStudentIds.length} tagihan berhasil dibuat.`);
      notifyActionFeedback({ kind: "success", message: `${targetStudentIds.length} tagihan berhasil dibuat.` });
      onCreated();
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="mt-4" onSubmit={handleBulkSubmit}>
      <h2 className="font-semibold">Buat tagihan massal</h2>
      <p className="mt-1 text-sm text-muted-foreground">Buat satu tagihan sekaligus untuk semua Rider aktif atau satu kelas.</p>
      {students.length === 0 ? (
        <p className="mt-3 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          Belum ada Rider aktif. Tambahkan Rider sebelum membuat tagihan.
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">
              Target Rider
              <select
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                onChange={(event) => setBulkTarget(event.target.value)}
                value={bulkTarget}
              >
                <option value="all">Semua Rider aktif</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>Kelas: {c.name}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-2 text-sm font-medium">
              Nama tagihan
              <input
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                maxLength={120}
                onChange={(event) => setBulkTitle(event.target.value)}
                required
                value={bulkTitle}
              />
            </label>

            <label className="grid gap-2 text-sm font-medium">
              Jumlah (rupiah)
              <RupiahInput
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                onValueChange={setBulkAmount}
                required
                value={bulkAmount}
              />
            </label>

            <label className="grid gap-2 text-sm font-medium">
              Jatuh tempo <span className="font-normal text-muted-foreground">(opsional)</span>
              <input
                className="h-11 rounded-xl border border-input bg-background px-3"
                disabled={isSaving}
                onChange={(event) => setBulkDueDate(event.target.value)}
                type="date"
                value={bulkDueDate}
              />
            </label>
          </div>

          {targetStudentIds.length > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Akan membuat <strong>{targetStudentIds.length}</strong> tagihan.
            </p>
          )}

          <button
            className="mt-5 h-11 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
            disabled={isSaving || targetStudentIds.length === 0}
            type="submit"
          >
            {isSaving ? "Menyimpan…" : `Buat ${targetStudentIds.length} tagihan`}
          </button>
        </>
      )}
    </form>
  );
}
