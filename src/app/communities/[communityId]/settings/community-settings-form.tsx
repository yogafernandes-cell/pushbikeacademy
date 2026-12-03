"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { compressImage } from "@/lib/images/compress-image";
import { archiveOwnCommunity, saveCommunitySettings, type CommunitySettingsState } from "./actions";

const initialState: CommunitySettingsState = { ok: false, message: "" };
const inputClass = "h-11 w-full rounded-xl border border-input bg-background px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const maxLogoBytes = 2 * 1024 * 1024;

export function CommunitySettingsForm({
  communityId,
  name,
  logoUrl,
  contactPhone,
  trainingLocation,
  canWrite,
  expectedUserId,
  serverProjectRef,
}: {
  communityId: string;
  name: string;
  logoUrl: string;
  contactPhone: string;
  trainingLocation: string;
  canWrite: boolean;
  expectedUserId: string;
  serverProjectRef: string;
}) {
  const [saveState, saveAction, isSaving] = useActionState(saveCommunitySettings, initialState);
  const [archiveState, archiveAction, isArchiving] = useActionState(archiveOwnCommunity, initialState);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadInProgress = useRef(false);
  const previewUrlRef = useRef<string | null>(null);
  const [selectedLogo, setSelectedLogo] = useState<File | null>(null);
  const [logoUrlValue, setLogoUrlValue] = useState(logoUrl);
  const [logoPreview, setLogoPreview] = useState(logoUrl);
  const [logoMessage, setLogoMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (saveState.ok) router.refresh();
  }, [router, saveState.ok]);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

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

  return (
    <div className="mt-7 space-y-6">
      <form action={saveAction} className="rounded-2xl border border-border bg-card p-5 sm:p-6" onSubmit={handleSave} ref={formRef}>
        <input name="communityId" type="hidden" value={communityId} />
        <input name="logoUrl" type="hidden" value={logoUrlValue} readOnly />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-2 text-sm font-medium sm:col-span-2">
            Nama komunitas
            <input autoComplete="organization" className={inputClass} disabled={!canWrite || isSaving} maxLength={100} minLength={1} name="name" required defaultValue={name} />
          </label>
          <div className="space-y-3 text-sm font-medium sm:col-span-2">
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
            <span className="block text-xs font-normal text-muted-foreground">PNG, JPG, atau WebP akan dikompres otomatis menjadi WebP. Maksimal 20 MB sebelum kompresi dan 2 MB setelahnya. Logo dapat dilihat publik.</span>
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
        </div>
        <button className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60" disabled={!canWrite || isSaving || isUploading} type="submit">{isUploading ? "Mengunggah logo…" : isSaving ? "Menyimpan…" : "Simpan pengaturan"}</button>
        {saveState.message && <p aria-live="polite" className={`mt-4 rounded-xl px-4 py-3 text-sm ${saveState.ok ? "bg-emerald-50 text-emerald-900" : "bg-destructive/10 text-destructive"}`}>{saveState.message}</p>}
      </form>

      <section className="rounded-2xl border border-destructive/30 bg-card p-5 sm:p-6">
        <h2 className="font-semibold">Arsipkan komunitas</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Komunitas dan anggotanya tidak bisa membuka data lagi. Rider, absensi, iuran, dan riwayat tetap tersimpan. Super Admin dapat memulihkannya.</p>
        <form action={archiveAction} className="mt-4" onSubmit={(event) => {
          if (!window.confirm("Arsipkan komunitas ini? Semua anggota kehilangan akses, tetapi semua data tetap tersimpan.")) event.preventDefault();
        }}>
          <input name="communityId" type="hidden" value={communityId} />
          <button className="inline-flex min-h-11 items-center justify-center rounded-xl border border-destructive/40 px-4 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:opacity-60" disabled={isArchiving} type="submit">{isArchiving ? "Mengarsipkan…" : "Arsipkan komunitas"}</button>
        </form>
        {archiveState.message && <p aria-live="polite" className={`mt-4 rounded-xl px-4 py-3 text-sm ${archiveState.ok ? "bg-emerald-50 text-emerald-900" : "bg-destructive/10 text-destructive"}`}>{archiveState.message}</p>}
        {archiveState.ok && <button className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-semibold text-foreground shadow-sm transition hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => router.push("/dashboard")} type="button"><ArrowLeft aria-hidden="true" size={16} />Kembali ke dashboard</button>}
      </section>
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
