"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { downloadCsv } from "@/lib/csv";
import { prepareProofFile } from "@/lib/images/prepare-proof-file";
import { FormModal } from "@/components/form-modal";
import { RupiahInput } from "@/components/rupiah-input";

export type InvoiceStatus = "unpaid" | "paid" | "void";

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
  dueDate: string | null;
  status: InvoiceStatus;
  paidAt: string | null;
  proofPath?: string | null;
  proofUrl?: string | null;
};

type InvoiceManagerProps = {
  communityId: string;
  invoices: InvoiceRecord[];
  students: InvoiceStudentOption[];
  classes: InvoiceClassOption[];
  isAdmin: boolean;
  canWrite: boolean;
  today: string;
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
  if (invoice.status === "paid") return "Lunas";
  if (invoice.status === "void") return "Dibatalkan";
  if (invoice.proofPath) return "Menunggu konfirmasi";
  if (invoice.dueDate && invoice.dueDate < today) return "Terlambat";
  return "Belum lunas";
}

function getWhatsAppUrl(invoice: InvoiceRecord) {
  if (!invoice.parentPhone) return null;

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
  const message = `Halo, kami mengingatkan iuran ${invoice.title} untuk Rider ${invoice.studentName} sebesar ${formatCurrency(invoice.amount)}.${dueDateText}`;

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
}: InvoiceManagerProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"single" | "bulk">("single");
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [uploadingProofId, setUploadingProofId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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

  async function handleUploadProof(invoice: InvoiceRecord, file: File) {
    setErrorMessage("");
    setSuccessMessage("");
    setUploadingProofId(invoice.id);
    try {
      let prepared: Awaited<ReturnType<typeof prepareProofFile>>;
      try {
        prepared = await prepareProofFile(file);
      } catch (prepErr) {
        setErrorMessage(prepErr instanceof Error ? prepErr.message : "File bukti belum bisa diproses.");
        notifyActionFeedback({ kind: "error", message: prepErr instanceof Error ? prepErr.message : "File bukti belum bisa diproses." });
        return;
      }

      const supabase = createClient();
      const path = `${communityId}/${invoice.id}/${crypto.randomUUID()}.${prepared.ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("invoice-proofs")
        .upload(path, prepared.file, {
          contentType: prepared.contentType,
          upsert: false,
        });

      if (uploadErr) {
        setErrorMessage("Bukti transfer gagal diunggah. Coba lagi.");
        notifyActionFeedback({ kind: "error", message: "Bukti transfer gagal diunggah. Coba lagi." });
        return;
      }

      const { error: updateErr } = await supabase
        .from("invoices")
        .update({ proof_path: path })
        .eq("community_id", communityId)
        .eq("id", invoice.id);

      if (updateErr) {
        await supabase.storage.from("invoice-proofs").remove([path]);
        setErrorMessage("Bukti transfer belum berhasil disimpan.");
        notifyActionFeedback({ kind: "error", message: "Bukti transfer belum berhasil disimpan." });
        return;
      }

      if (invoice.proofPath && invoice.proofPath !== path) {
        await supabase.storage.from("invoice-proofs").remove([invoice.proofPath]);
      }

      setSuccessMessage("Bukti transfer berhasil diunggah.");
      notifyActionFeedback({ kind: "success", message: "Bukti transfer berhasil diunggah." });
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa jaringan, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa jaringan, lalu coba lagi." });
    } finally {
      setUploadingProofId(null);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `iuran-komunitas-${today}.csv`,
      ["Nama Tagihan", "Rider", "Nominal (IDR)", "Jatuh Tempo", "Status", "Tanggal Lunas"],
      invoices.map((inv) => [
        inv.title,
        inv.studentName,
        inv.amount,
        inv.dueDate ?? "",
        statusLabel(inv, today),
        inv.paidAt ? new Date(inv.paidAt).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }) : "",
      ]),
    );
  }

  return (
    <div className="mt-8 space-y-8">
      {isAdmin && canWrite && (
        <>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 pba-uiverse-btn"
          id="add-invoice"
          onClick={() => setCreateOpen(true)}
          type="button"
        >
          Catat iuran
        </button>
        <FormModal open={createOpen} onClose={closeCreateModal} title="Catat iuran" description="Buat tagihan untuk satu Rider atau beberapa Rider sekaligus.">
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
            <h2 className="text-lg font-semibold" id="invoice-list-heading">Daftar tagihan</h2>
            <p className="mt-1 text-sm text-muted-foreground">{invoices.length} tagihan</p>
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

        {invoices.length > 0 ? (
          <div className="mt-4 space-y-3">
            {invoices.map((invoice) => {
              const label = statusLabel(invoice, today);
              const whatsAppUrl = getWhatsAppUrl(invoice);
              return (
                <article className="rounded-2xl border border-border bg-card p-5 sm:p-6" key={invoice.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{invoice.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {invoice.studentName}{!invoice.studentIsActive && " · Rider nonaktif"}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${invoice.status === "paid" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : invoice.status === "void" ? "bg-muted text-muted-foreground" : label === "Menunggu konfirmasi" ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : label === "Terlambat" ? "bg-destructive/10 text-destructive" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"}`}>
                      {label}
                    </span>
                  </div>

                  <p className="mt-4 text-xl font-semibold">{formatCurrency(invoice.amount)}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    {invoice.dueDate && <span>Jatuh tempo {formatDate(invoice.dueDate)}</span>}
                    {invoice.paidAt && <span>Dibayar {new Date(invoice.paidAt).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}</span>}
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

                  {!isAdmin && canWrite && invoice.status === "unpaid" && (
                    <div className="mt-4 border-t border-border pt-3">
                      <label className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/85">
                        {uploadingProofId === invoice.id
                          ? "Mengunggah…"
                          : invoice.proofPath
                            ? "Ganti bukti transfer"
                            : "Unggah bukti transfer"}
                        <input
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          className="hidden"
                          disabled={uploadingProofId === invoice.id}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void handleUploadProof(invoice, file);
                          }}
                          type="file"
                        />
                      </label>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Foto otomatis dikompres maks. 300 KB (WebP), PDF maks. 500 KB.
                      </p>
                    </div>
                  )}

                  {isAdmin && canWrite && (
                    <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
                      {invoice.status === "unpaid" && (
                        <>
                          <button
                            className="min-h-10 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
                            disabled={updatingId === invoice.id}
                            onClick={() => updateInvoiceStatus(invoice, "paid")}
                            type="button"
                          >
                            Tandai lunas
                          </button>
                          <button
                            className="min-h-10 rounded-xl border border-border px-4 text-sm font-medium text-muted-foreground disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
                            disabled={updatingId === invoice.id}
                            onClick={() => updateInvoiceStatus(invoice, "void")}
                            type="button"
                          >
                            Batalkan tagihan
                          </button>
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
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">Belum ada tagihan</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isAdmin ? "Tagihan yang dibuat akan tampil di sini." : "Belum ada tagihan untuk Rider Anda."}
            </p>
          </div>
        )}
      </section>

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
