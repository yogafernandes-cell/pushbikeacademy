"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, Flag, HeartHandshake, Settings, ShieldCheck } from "lucide-react";
import { FormModal } from "@/components/form-modal";
import { RupiahInput } from "@/components/rupiah-input";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { compressImage } from "@/lib/images/compress-image";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import {
  archiveOwnCommunity,
  saveBillingPreferences,
  saveCommunitySettings,
  switchCommunityWorkspaceRole,
  type CommunitySettingsState,
} from "./actions";

const initialState: CommunitySettingsState = { ok: false, message: "" };
const inputClass = "h-11 w-full rounded-xl border border-input bg-background px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const maxLogoBytes = 2 * 1024 * 1024;

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function CommunitySettingsForm({
  communityId,
  name,
  logoUrl,
  contactPhone,
  trainingLocation,
  paymentInfo,
  instagramUrl,
  leadCoachName,
  activeRidersCount,
  availableRoles,
  monthlyFeeIdr,
  billingDueDay,
  autoBillingReminder,
  canWrite,
  expectedUserId,
  serverProjectRef,
}: {
  communityId: string;
  name: string;
  logoUrl: string;
  contactPhone: string;
  trainingLocation: string;
  paymentInfo: string;
  instagramUrl: string;
  leadCoachName: string | null;
  activeRidersCount: number;
  availableRoles: string[];
  monthlyFeeIdr: number;
  billingDueDay: number;
  autoBillingReminder: boolean;
  canWrite: boolean;
  expectedUserId: string;
  serverProjectRef: string;
}) {
  const router = useRouter();
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [billingModalOpen, setBillingModalOpen] = useState(false);
  const [saveState, saveAction, isSaving] = useActionState(
    async (prevState: { ok: boolean; message: string }, formData: FormData) => {
      const result = await saveCommunitySettings(prevState, formData);
      if (result.ok) {
        setInfoModalOpen(false);
        router.refresh();
      }
      return result;
    },
    initialState,
  );
  const [billingState, billingAction, isSavingBilling] = useActionState(
    async (prevState: { ok: boolean; message: string }, formData: FormData) => {
      const result = await saveBillingPreferences(prevState, formData);
      if (result.ok) {
        setBillingModalOpen(false);
        router.refresh();
      }
      return result;
    },
    initialState,
  );
  const [archiveState, archiveAction, isArchiving] = useActionState(archiveOwnCommunity, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadInProgress = useRef(false);
  const previewUrlRef = useRef<string | null>(null);

  const [selectedLogo, setSelectedLogo] = useState<File | null>(null);
  const [logoUrlValue, setLogoUrlValue] = useState(logoUrl);
  const [logoPreview, setLogoPreview] = useState(logoUrl);
  const [logoMessage, setLogoMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const [feeInput, setFeeInput] = useState(String(monthlyFeeIdr));
  const [dueDayInput, setDueDayInput] = useState(String(billingDueDay));
  const [reminderEnabled, setReminderEnabled] = useState(autoBillingReminder);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  useEffect(() => {
    if (saveState.message) notifyActionFeedback({ kind: saveState.ok ? "success" : "error", message: saveState.message });
    if (billingState.message) notifyActionFeedback({ kind: billingState.ok ? "success" : "error", message: billingState.message });
    if (archiveState.message) notifyActionFeedback({ kind: archiveState.ok ? "success" : "error", message: archiveState.message });
  }, [archiveState, billingState, saveState]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    if (!selectedLogo || uploadInProgress.current) return;
    event.preventDefault();

    setIsUploading(true);
    setLogoMessage("Mengompres logo…");
    let compressedLogo: File;
    try {
      compressedLogo = await compressImage(selectedLogo, { maxBytes: maxLogoBytes });
    } catch (error) {
      setIsUploading(false);
      setLogoMessage(error instanceof Error ? error.message : "Logo belum dapat dikompres. Coba lagi.");
      return;
    }

    setLogoMessage("Mengunggah logo…");
    const path = `${communityId}/${crypto.randomUUID()}.webp`;
    const supabase = createClient();
    const clientProjectRef = new URL(getSupabaseConfig().url).hostname.split(".")[0];
    if (clientProjectRef !== serverProjectRef) {
      setIsUploading(false);
      setLogoMessage(`Proyek Supabase browser (${clientProjectRef}) berbeda dari server (${serverProjectRef}). Samakan konfigurasi Supabase lalu muat ulang aplikasi.`);
      return;
    }
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || authData.user?.id !== expectedUserId) {
      setIsUploading(false);
      setLogoMessage("Sesi login browser tidak cocok dengan akun admin yang membuka halaman. Muat ulang, keluar, lalu masuk kembali.");
      return;
    }
    const { error } = await supabase.storage.from("community-logos").upload(path, compressedLogo, {
      cacheControl: "3600",
      contentType: compressedLogo.type,
      upsert: false,
    });

    if (error) {
      setIsUploading(false);
      setLogoMessage(getLogoUploadErrorMessage(error, clientProjectRef));
      return;
    }

    const { url } = getSupabaseConfig();
    const { data } = supabase.storage.from("community-logos").getPublicUrl(path);
    if (!data.publicUrl.startsWith(`${url.replace(/\/+$/, "")}/storage/v1/object/public/community-logos/`)) {
      setIsUploading(false);
      setLogoMessage("Alamat logo belum dapat disiapkan. Coba lagi.");
      return;
    }

    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = "";
    setLogoUrlValue(data.publicUrl);
    setLogoPreview(data.publicUrl);
    setSelectedLogo(null);
    setLogoMessage("");
    uploadInProgress.current = true;
    setIsUploading(false);
    formRef.current?.requestSubmit();
  }

  function clearLogo() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = "";
    setSelectedLogo(null);
    setLogoUrlValue("");
    setLogoPreview("");
    setLogoMessage("Logo akan dihapus setelah pengaturan disimpan.");
  }

  const roleCards = [
    availableRoles.includes("admin") && {
      role: "admin",
      title: "Admin Komunitas",
      subtitle: "Iuran, buku kas & jadwal",
      icon: ShieldCheck,
      iconStyle: "bg-[#edf5eb] text-[#3c6e41] dark:bg-[#1c2b1e] dark:text-[#8fd18b]",
    },
    availableRoles.includes("coach") && {
      role: "coach",
      title: leadCoachName ? `Coach (${leadCoachName})` : "Coach",
      subtitle: "Absensi & catatan rider",
      icon: Flag,
      iconStyle: "bg-[#fff0e7] text-[#d96a45] dark:bg-[#311f18] dark:text-[#f08b5c]",
    },
    availableRoles.includes("parent") && {
      role: "parent",
      title: "Wali Rider (Orang Tua)",
      subtitle: "Jadwal anak, iuran & progres",
      icon: HeartHandshake,
      iconStyle: "bg-[#edf4fa] text-[#5a82a2] dark:bg-[#1a2834] dark:text-[#7db3dd]",
    },
  ].filter((item): item is Exclude<typeof item, false> => Boolean(item));

  const heroSummaryParts = [
    trainingLocation ? `Lokasi latihan: ${trainingLocation}` : null,
    leadCoachName ? `Pelatih utama: ${leadCoachName}` : null,
    `${activeRidersCount} rider aktif.`,
  ].filter(Boolean);

  return (
    <div className="mt-4 space-y-6">
      {/* Kartu Hero Komunitas Aktif */}
      <section className="relative overflow-hidden rounded-3xl bg-[#203c30] p-5 text-white shadow-[0_20px_50px_-30px_rgba(35,57,45,.5)] dark:border dark:border-[#2f5242] dark:shadow-none sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#b6d6a6]">Komunitas Aktif</p>
            <h2 className="mt-1 break-words text-2xl font-black tracking-tight sm:text-3xl">{name}</h2>
          </div>
          {logoUrl ? (
            <Image
              alt={`Logo ${name}`}
              className="size-11 shrink-0 rounded-xl bg-white object-contain p-1"
              height={44}
              src={logoUrl}
              unoptimized
              width={44}
            />
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#f4c66f]">
              <ShieldCheck size={20} />
            </span>
          )}
        </div>

        <p className="mt-3 text-xs leading-5 text-white/80 sm:text-sm">
          {heroSummaryParts.join(" · ")}
        </p>

        <button
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f4c66f] px-4 text-sm font-extrabold text-[#26382c] transition hover:bg-[#ffda8c] pba-uiverse-btn"
          onClick={() => setInfoModalOpen(true)}
          type="button"
        >
          <Settings size={16} />
          Ubah Info Komunitas
        </button>

        {saveState.message && (
          <p aria-live="polite" className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-medium ${saveState.ok ? "bg-emerald-950/60 text-emerald-100" : "bg-rose-950/70 text-rose-100"}`}>
            {saveState.message}
          </p>
        )}
      </section>

      {/* Bagian Ganti Peran Beranda */}
      {roleCards.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
            Ganti Peran Beranda
          </h2>
          <div className="space-y-2.5">
            {roleCards.map(({ role, title, subtitle, icon: Icon, iconStyle }) => (
              <form action={switchCommunityWorkspaceRole} key={role}>
                <input name="communityId" type="hidden" value={communityId} />
                <input name="role" type="hidden" value={role} />
                <button
                  className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left transition hover:border-primary/40"
                  type="submit"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                      <Icon size={19} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">{title}</p>
                      <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
                    </div>
                  </div>
                  <ChevronRight className="shrink-0 text-muted-foreground" size={18} />
                </button>
              </form>
            ))}
          </div>
        </section>
      )}

      {/* Bagian Pengaturan Komunitas (Iuran & Pengingat) */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
          Pengaturan Komunitas
        </h2>
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          <button
            className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-muted/50 disabled:opacity-60"
            disabled={!canWrite}
            onClick={() => setBillingModalOpen(true)}
            type="button"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">Nominal Iuran Bulanan</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Jatuh tempo setiap tanggal {billingDueDay}</p>
            </div>
            <span className="shrink-0 text-sm font-extrabold text-foreground">{formatRupiah(monthlyFeeIdr)}</span>
          </button>

          <form action={billingAction} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3.5">
            <input name="communityId" type="hidden" value={communityId} />
            <input name="monthlyFeeIdr" type="hidden" value={feeInput} />
            <input name="billingDueDay" type="hidden" value={dueDayInput} />
            <input name="autoBillingReminder" type="hidden" value={reminderEnabled ? "false" : "true"} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">Pengingat Iuran Otomatis</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Kirim pengingat H-2 ke Wali</p>
            </div>
            <button
              aria-checked={reminderEnabled}
              aria-label="Aktifkan pengingat iuran otomatis"
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                reminderEnabled ? "bg-[#2f855a]" : "bg-muted"
              } pba-uiverse-btn`}
              disabled={!canWrite || isSavingBilling}
              onClick={() => setReminderEnabled((prev) => !prev)}
              role="switch"
              type="submit"
            >
              <span
                className={`inline-block size-5 transform rounded-full bg-white shadow transition-transform ${
                  reminderEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </form>
        </div>

        {billingState.message && (
          <p aria-live="polite" className={`rounded-xl px-4 py-3 text-sm ${billingState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>
            {billingState.message}
          </p>
        )}
      </section>

      {/* Arsipkan Komunitas */}
      <section className="rounded-2xl border border-destructive/30 bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold">Arsipkan komunitas</h2>
        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
          Komunitas dan anggotanya tidak bisa membuka data lagi. Rider, absensi, iuran, dan riwayat tetap tersimpan. Super Admin dapat memulihkannya.
        </p>
        <form action={archiveAction} className="mt-3" onSubmit={(event) => {
          if (!window.confirm("Arsipkan komunitas ini? Semua anggota kehilangan akses, tetapi semua data tetap tersimpan.")) event.preventDefault();
        }}>
          <input name="communityId" type="hidden" value={communityId} />
          <button className="inline-flex min-h-10 items-center justify-center rounded-xl border border-destructive/40 px-4 text-xs font-semibold text-destructive transition hover:bg-destructive/10 disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={isArchiving} type="submit">
            {isArchiving ? "Mengarsipkan…" : "Arsipkan komunitas"}
          </button>
        </form>
        {archiveState.message && <p aria-live="polite" className={`mt-3 rounded-xl px-4 py-3 text-sm ${archiveState.ok ? "bg-emerald-50 text-emerald-900" : "bg-destructive/10 text-destructive"}`}>{archiveState.message}</p>}
        {archiveState.ok && <button className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm transition hover:border-primary/40 hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => router.push("/dashboard")} type="button"><ArrowLeft aria-hidden="true" size={15} />Kembali ke dashboard</button>}
      </section>

      {/* Modal Ubah Info Komunitas */}
      <FormModal
        description="Perbarui nama, logo, nomor WhatsApp, dan lokasi latihan komunitas."
        onClose={() => setInfoModalOpen(false)}
        open={infoModalOpen}
        title="Ubah Info Komunitas"
      >
        <form action={saveAction} className="space-y-4" onSubmit={handleSave} ref={formRef}>
          <input name="communityId" type="hidden" value={communityId} />
          <input name="logoUrl" type="hidden" value={logoUrlValue} readOnly />
          <label className="block space-y-2 text-sm font-medium">
            Nama komunitas
            <input autoComplete="organization" className={inputClass} disabled={!canWrite || isSaving} maxLength={100} minLength={1} name="name" required defaultValue={name} />
          </label>
          <div className="space-y-3 text-sm font-medium">
            <span className="block">Logo komunitas</span>
            {logoPreview && <Image alt="Pratinjau logo komunitas" className="size-20 rounded-xl border border-border bg-white object-contain p-2" height={80} src={logoPreview} unoptimized width={80} />}
            <input
              accept="image/png,image/jpeg,image/webp"
              className="block min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:font-semibold disabled:opacity-60"
              disabled={!canWrite || isSaving || isUploading}
              ref={fileInputRef}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0] ?? null;
                if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = file ? URL.createObjectURL(file) : null;
                setSelectedLogo(file);
                setLogoPreview(previewUrlRef.current ?? logoUrlValue);
                setLogoMessage("");
              }}
              type="file"
            />
            <span className="block text-xs font-normal text-muted-foreground">PNG, JPG, atau WebP akan dikompres otomatis menjadi WebP (maks. 2 MB).</span>
            {logoUrlValue && <button className="text-sm font-semibold text-destructive underline disabled:opacity-60" disabled={!canWrite || isSaving || isUploading} onClick={clearLogo} type="button">Hapus logo</button>}
            {logoMessage && <p aria-live="polite" className="text-sm text-muted-foreground">{logoMessage}</p>}
          </div>
          <label className="block space-y-2 text-sm font-medium">
            Nomor WhatsApp
            <input autoComplete="tel" className={inputClass} disabled={!canWrite || isSaving} maxLength={40} name="contactPhone" defaultValue={contactPhone} />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Lokasi latihan
            <input autoComplete="street-address" className={inputClass} disabled={!canWrite || isSaving} maxLength={200} name="trainingLocation" defaultValue={trainingLocation} />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Info rekening / pembayaran pendaftaran <span className="font-normal text-muted-foreground">(opsional)</span>
            <textarea
              className="min-h-20 w-full rounded-xl border border-input bg-background p-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              disabled={!canWrite || isSaving}
              maxLength={500}
              name="paymentInfo"
              placeholder="Contoh: Bank BCA 1234567890 a.n. Pushbike Club"
              defaultValue={paymentInfo}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Instagram komunitas (opsional)
            <input
              className={inputClass}
              defaultValue={instagramUrl}
              disabled={!canWrite || isSaving}
              maxLength={250}
              name="instagramUrl"
              placeholder="https://instagram.com/komunitas atau @komunitas"
              type="text"
            />
          </label>
          <div className="flex flex-wrap gap-2 pt-2">
            <button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60 pba-uiverse-btn" disabled={!canWrite || isSaving || isUploading} type="submit">
              {isUploading ? "Mengunggah logo…" : isSaving ? "Menyimpan…" : "Simpan pengaturan"}
            </button>
            <button className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted pba-uiverse-btn" onClick={() => setInfoModalOpen(false)} type="button">
              Batal
            </button>
          </div>
        </form>
      </FormModal>

      {/* Modal Nominal Iuran Bulanan */}
      <FormModal
        description="Atur nominal iuran bulanan default dan tanggal jatuh tempo setiap bulan."
        onClose={() => setBillingModalOpen(false)}
        open={billingModalOpen}
        title="Nominal Iuran Bulanan"
      >
        <form action={billingAction} className="space-y-4">
          <input name="communityId" type="hidden" value={communityId} />
          <input name="monthlyFeeIdr" type="hidden" value={feeInput} />
          <input name="autoBillingReminder" type="hidden" value={reminderEnabled ? "true" : "false"} />
          <label className="block space-y-2 text-sm font-medium">
            Nominal Iuran Bulanan (Rp)
            <RupiahInput
              className={inputClass}
              disabled={!canWrite || isSavingBilling}
              onValueChange={setFeeInput}
              required
              value={feeInput}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Tanggal Jatuh Tempo Setiap Bulan (1–28)
            <input
              className={inputClass}
              disabled={!canWrite || isSavingBilling}
              max={28}
              min={1}
              name="billingDueDay"
              onChange={(e) => setDueDayInput(e.target.value)}
              required
              type="number"
              value={dueDayInput}
            />
          </label>
          <div className="flex flex-wrap gap-2 pt-2">
            <button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60 pba-uiverse-btn" disabled={!canWrite || isSavingBilling} type="submit">
              {isSavingBilling ? "Menyimpan…" : "Simpan nominal"}
            </button>
            <button className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted pba-uiverse-btn" onClick={() => setBillingModalOpen(false)} type="button">
              Batal
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}

function getLogoUploadErrorMessage(error: { message: string; statusCode?: string }, projectRef: string) {
  const detail = error.message.toLowerCase();

  if (detail.includes("row-level security") || detail.includes("permission denied")) {
    return `Supabase menolak unggahan pada proyek ${projectRef}. Pastikan policy dan keanggotaan admin berlaku di proyek ini.`;
  }
  if (detail.includes("bucket not found") || (error.statusCode === "404" && detail.includes("bucket"))) {
    return "Bucket penyimpanan logo belum tersedia. Terapkan migrasi community_logo_storage, lalu coba lagi.";
  }
  if (detail.includes("payload too large") || detail.includes("maximum allowed size") || detail.includes("entity too large")) {
    return "Ukuran logo hasil kompresi masih melebihi batas 2 MB. Coba gambar dengan ukuran atau detail yang lebih sederhana.";
  }
  if (detail.includes("mime type") || detail.includes("content type") || detail.includes("not allowed")) {
    return "Penyimpanan logo menolak format WebP. Pastikan konfigurasi bucket community-logos menerima image/webp.";
  }

  return `Logo gagal diunggah${error.statusCode ? ` (${error.statusCode})` : ""}: ${error.message || "periksa koneksi lalu coba lagi."}`;
}
