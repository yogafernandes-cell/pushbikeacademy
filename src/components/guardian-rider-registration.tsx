"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "@/components/form-modal";
import { selectWorkspace } from "@/app/actions/workspace";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { compressImage } from "@/lib/images/compress-image";
import { prepareProofFile } from "@/lib/images/prepare-proof-file";
import { createClient } from "@/lib/supabase/client";

export type OpenClassOption = {
  id: string;
  name: string;
  schedule: string | null;
  location: string | null;
  registration_fee: number;
  min_age: number | null;
  max_age: number | null;
};

type ChildProfile = {
  id: string;
  full_name: string;
  birth_date: string;
  gender: string | null;
  photo_path: string | null;
};

type CommunityRider = {
  student_id: string;
  child_id: string | null;
  name: string;
  nickname: string | null;
  birth_date: string;
  is_active: boolean;
};

export type GuardianCommunityRegistration = {
  id: string;
  child_name: string;
  class_name: string;
  registration_type: "regular" | "trial";
  status: string;
  registration_fee: number;
  payment_proof_path: string | null;
  rejected_reason: string | null;
  created_at: string;
};

const REGISTRATION_STATUS_LABELS: Record<string, { label: string; style: string }> = {
  pending_payment: { label: "Menunggu Pembayaran", style: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]" },
  pending_verification: { label: "Menunggu Verifikasi", style: "bg-[#edf4fa] text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
  active: { label: "Aktif", style: "bg-[#edf5eb] text-[#3c6e41] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
  waitlisted: { label: "Daftar Tunggu", style: "bg-[#f2eef8] text-[#6d4c8a] dark:bg-[#282032] dark:text-[#c5a7df]" },
  rejected: { label: "Ditolak", style: "bg-[#faedf0] text-[#9e384b] dark:bg-[#2d161b] dark:text-[#f5a3b3]" },
  cancelled: { label: "Dibatalkan", style: "bg-[#f1f2f0] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]" },
};

const CONSENT_ITEMS = [
  {
    consent_type: "activity",
    accepted: true,
    terms_version: "v1",
    terms_text: "Saya menyetujui anak saya mengikuti kegiatan latihan pushbike di akademi ini.",
  },
  {
    consent_type: "injury_risk",
    accepted: true,
    terms_version: "v1",
    terms_text: "Saya memahami risiko cedera dalam olahraga dan telah mengisi kontak darurat serta catatan medis dengan benar.",
  },
  {
    consent_type: "media",
    accepted: true,
    terms_version: "v1",
    terms_text: "Saya mengizinkan dokumentasi foto/video latihan untuk keperluan evaluasi dan publikasi komunitas.",
  },
] as const;

export function GuardianRiderRegistration({
  communityId,
  communityName,
  canSelfRegister,
  childProfiles,
  openClasses,
  paymentInfo = null,
  registrations = [],
  riders,
  userId,
}: {
  communityId: string;
  communityName: string;
  canSelfRegister: boolean;
  childProfiles: ChildProfile[];
  openClasses: OpenClassOption[];
  paymentInfo?: string | null;
  registrations?: GuardianCommunityRegistration[];
  riders: CommunityRider[];
  userId: string;
}) {
  const [open, setOpen] = useState(
    () => canSelfRegister && riders.length === 0 && registrations.length === 0 && openClasses.length > 0
  );
  const [isTrial, setIsTrial] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState(openClasses[0]?.id ?? "");
  const [selectedChildId, setSelectedChildId] = useState("");
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [gender, setGender] = useState("");
  const [nickname, setNickname] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const photoPreviewRef = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyRegId, setBusyRegId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    registrationId: string;
    childName: string;
    birthDate: string;
    nickname: string | null;
    className: string;
    isTrial: boolean;
    registrationFee: number;
    needsPaymentProof: boolean;
    needsVerification: boolean;
    proofUploaded?: boolean;
  } | null>(null);
  const router = useRouter();

  const availableChildren = useMemo(() => {
    const linkedChildIds = new Set(riders.map((rider) => rider.child_id).filter((childId): childId is string => Boolean(childId)));
    return childProfiles.filter((child) => !linkedChildIds.has(child.id));
  }, [childProfiles, riders]);
  const selectedChild = availableChildren.find((child) => child.id === selectedChildId);
  const selectedClass = openClasses.find((c) => c.id === selectedClassId);
  const selectedClassGuide = selectedClass ? getClassLevelGuide(selectedClass.name) : null;

  useEffect(() => () => {
    if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
  }, []);

  function updatePhoto(file: File | null) {
    if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
    const preview = file ? URL.createObjectURL(file) : null;
    photoPreviewRef.current = preview;
    setPhoto(file);
    setPhotoPreview(preview);
  }

  function resetForm() {
    setIsTrial(false);
    setSelectedClassId(openClasses[0]?.id ?? "");
    setSelectedChildId("");
    setFullName("");
    setBirthDate("");
    setGender("");
    setNickname("");
    setMedicalNotes("");
    setAccepted(false);
    updatePhoto(null);
    setError(null);
    setConfirmation(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSelfRegister) return;
    if (!selectedClassId || !selectedClass) {
      setError("Pilih kelas yang ingin didaftarkan.");
      return;
    }
    if (!selectedChildId && (!fullName.trim() || !birthDate)) {
      setError("Isi nama dan tanggal lahir Rider.");
      return;
    }
    if (!selectedChildId && gender !== "male" && gender !== "female") {
      setError("Pilih jenis kelamin Rider.");
      return;
    }
    if (!accepted) {
      setError("Harap setujui pernyataan persetujuan wali terlebih dahulu.");
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();

    try {
      let childId = selectedChildId;
      let childName = selectedChild?.full_name ?? fullName.trim();
      let childBirthDate = selectedChild?.birth_date ?? birthDate;

      if (!childId) {
        const { data: createdChild, error: childError } = await supabase
          .from("children")
          .insert({
            owner_user_id: userId,
            full_name: fullName.trim(),
            nickname: nickname.trim() || null,
            birth_date: birthDate,
            gender,
          })
          .select("id, full_name, birth_date")
          .single();

        if (childError || !createdChild) {
          throw new Error(childError?.message ?? "Profil anak belum berhasil disimpan.");
        }
        childId = createdChild.id;
        childName = createdChild.full_name;
        childBirthDate = createdChild.birth_date;

        if (medicalNotes.trim()) {
          await supabase
            .from("child_health_info")
            .upsert(
              {
                child_id: childId,
                medical_notes: medicalNotes.trim(),
                updated_at: new Date().toISOString(),
              },
              { onConflict: "child_id" }
            );
        }

        if (photo) {
          const compressedPhoto = await compressImage(photo, { maxBytes: 512 * 1024, maxDimension: 800 });
          const uploadedPath = `${userId}/${childId}/${crypto.randomUUID()}.webp`;
          const { error: uploadError } = await supabase.storage
            .from("child-photos")
            .upload(uploadedPath, compressedPhoto, { contentType: "image/webp", upsert: false });
          if (!uploadError) {
            await supabase
              .from("children")
              .update({ photo_path: uploadedPath })
              .eq("id", childId)
              .eq("owner_user_id", userId);
          }
        }
      }

      const { data: registrationId, error: submitErr } = await supabase.rpc("submit_registration", {
        p_class_id: selectedClassId,
        p_child_id: childId,
        p_consents: CONSENT_ITEMS,
        p_registration_type: isTrial ? "trial" : "regular",
      });

      if (submitErr || !registrationId) {
        throw new Error(submitErr?.message ?? "Gagal mengirim pendaftaran.");
      }

      const needsPaymentProof = !isTrial && selectedClass.registration_fee > 0;
      const needsVerification = isTrial;
      setConfirmation({
        registrationId: String(registrationId),
        childName,
        birthDate: childBirthDate,
        nickname: nickname.trim() || null,
        className: selectedClass.name,
        isTrial,
        registrationFee: selectedClass.registration_fee,
        needsPaymentProof,
        needsVerification,
      });
      notifyActionFeedback({
        kind: "success",
        message: needsPaymentProof
          ? "Pendaftaran tercatat. Silakan unggah bukti pembayaran agar Admin dapat memverifikasi."
          : needsVerification
            ? "Pendaftaran Free Trial terkirim dan menunggu persetujuan Admin."
            : "Pendaftaran berhasil dan Rider aktif di kelas.",
      });
      router.refresh();
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : "Pendaftaran Rider gagal. Coba lagi.";
      setError(message);
      notifyActionFeedback({ kind: "error", message });
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadProof(registrationId: string, existingProofPath: string | null, file: File) {
    setBusyRegId(registrationId);
    setError(null);
    let prepared: Awaited<ReturnType<typeof prepareProofFile>>;
    try {
      prepared = await prepareProofFile(file);
    } catch (prepErr) {
      const msg = prepErr instanceof Error ? prepErr.message : "File bukti belum bisa diproses.";
      setError(msg);
      notifyActionFeedback({ kind: "error", message: msg });
      setBusyRegId(null);
      return;
    }

    const supabase = createClient();
    const path = `${communityId}/${registrationId}/${crypto.randomUUID()}.${prepared.ext}`;
    const { error: uploadErr } = await supabase.storage
      .from("payment-proofs")
      .upload(path, prepared.file, { contentType: prepared.contentType, upsert: false });

    if (uploadErr) {
      setError(uploadErr.message);
      notifyActionFeedback({ kind: "error", message: "Bukti pembayaran belum berhasil diunggah." });
      setBusyRegId(null);
      return;
    }

    const { error: rpcErr } = await supabase.rpc("attach_payment_proof", {
      p_registration_id: registrationId,
      p_path: path,
    });

    if (rpcErr) {
      await supabase.storage.from("payment-proofs").remove([path]);
      setError(rpcErr.message);
      notifyActionFeedback({ kind: "error", message: "Bukti terunggah, tetapi belum berhasil ditautkan ke pendaftaran." });
      setBusyRegId(null);
      return;
    }

    if (existingProofPath && existingProofPath !== path) {
      await supabase.storage.from("payment-proofs").remove([existingProofPath]);
    }

    setConfirmation((prev) =>
      prev && prev.registrationId === registrationId
        ? { ...prev, needsPaymentProof: false, needsVerification: true, proofUploaded: true }
        : prev
    );
    notifyActionFeedback({ kind: "success", message: "Bukti pembayaran diunggah dan menunggu verifikasi Admin." });
    setBusyRegId(null);
    router.refresh();
  }

  async function handleCancelRegistration(reg: GuardianCommunityRegistration) {
    setBusyRegId(reg.id);
    setError(null);
    const supabase = createClient();
    const { error: rpcErr } = await supabase.rpc("cancel_registration", {
      p_registration_id: reg.id,
    });
    if (rpcErr) {
      setError(rpcErr.message);
      notifyActionFeedback({ kind: "error", message: "Pendaftaran belum berhasil dibatalkan." });
      setBusyRegId(null);
      return;
    }
    if (reg.payment_proof_path) {
      await supabase.storage.from("payment-proofs").remove([reg.payment_proof_path]);
    }
    notifyActionFeedback({ kind: "success", message: "Pendaftaran dibatalkan." });
    setBusyRegId(null);
    router.refresh();
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Pendaftaran ke {communityName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pilih pendaftaran Member (Reguler) atau Free Trial, lalu pilih kelas yang tersedia.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {riders.some((r) => r.is_active) && (
            <form action={selectWorkspace}>
              <input name="mode" type="hidden" value="parent" />
              <input name="communityId" type="hidden" value={communityId} />
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#21452f] px-4 text-xs font-extrabold text-white transition hover:bg-[#2b5a3d] dark:bg-[#e76245] dark:hover:bg-[#d65337]"
                type="submit"
              >
                Masuk ke dashboard wali
              </button>
            </form>
          )}
          {canSelfRegister && openClasses.length > 0 && (
            <button
              className="pba-uiverse-btn pba-uiverse-btn-sm"
              onClick={() => {
                resetForm();
                setOpen(true);
              }}
              type="button"
            >
              {riders.length ? "Tambah Pendaftaran" : "Daftarkan Rider"}
            </button>
          )}
        </div>
      </div>

      {canSelfRegister && openClasses.length === 0 && (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Saat ini belum ada kelas yang membuka pendaftaran mandiri. Hubungi admin komunitas untuk membuka pendaftaran kelas.
        </p>
      )}

      {riders.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {riders.map((rider) => (
            <li className="rounded-xl border border-border p-3" key={rider.student_id}>
              <p className="font-semibold">{rider.nickname || rider.name}</p>
              {rider.nickname && <p className="text-xs text-muted-foreground">{rider.name}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {rider.is_active ? "Terdaftar di komunitas" : "Rider nonaktif · hubungi admin komunitas"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Belum ada Rider yang aktif di komunitas ini.
        </p>
      )}

      {registrations.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-sm font-bold">Riwayat Pendaftaran di Komunitas Ini</h3>
          <ul className="space-y-2.5">
            {registrations.map((reg) => {
              const badge = REGISTRATION_STATUS_LABELS[reg.status] ?? {
                label: reg.status,
                style: "bg-[#f1f2f0] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]",
              };
              const canUploadProof = reg.status === "pending_payment";
              const canCancel = ["pending_payment", "pending_verification", "waitlisted"].includes(reg.status);
              return (
                <li className="rounded-xl border border-border p-3" key={reg.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{reg.child_name}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            reg.registration_type === "trial"
                              ? "bg-[#fff0e7] text-[#c75832] dark:bg-[#311f18] dark:text-[#f08b5c]"
                              : "bg-[#edf4fa] text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]"
                          }`}
                        >
                          {reg.registration_type === "trial" ? "Free Trial" : "Member (Reguler)"}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.style}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Kelas: {reg.class_name}
                        {reg.registration_type === "regular" && reg.registration_fee > 0
                          ? ` • Biaya: Rp ${reg.registration_fee.toLocaleString("id-ID")}`
                          : ""}
                      </p>
                      {reg.rejected_reason && (
                        <p className="mt-1 text-xs text-[#9e384b] dark:text-[#f5a3b3]">
                          Alasan ditolak: {reg.rejected_reason}
                        </p>
                      )}
                      {canUploadProof && paymentInfo && (
                        <p className="mt-1.5 whitespace-pre-line rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-foreground">
                          <span className="font-semibold">Info transfer:</span> {paymentInfo}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canUploadProof && (
                        <label className="pba-uiverse-btn pba-uiverse-btn-sm cursor-pointer">
                          {busyRegId === reg.id ? "Mengunggah..." : "Unggah Bukti Bayar"}
                          <input
                            accept="image/png,image/jpeg,image/webp,application/pdf"
                            className="hidden"
                            disabled={busyRegId === reg.id}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) handleUploadProof(reg.id, reg.payment_proof_path, file);
                            }}
                            type="file"
                          />
                        </label>
                      )}
                      {canCancel && (
                        <button
                          className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted disabled:opacity-50"
                          disabled={busyRegId === reg.id}
                          onClick={() => handleCancelRegistration(reg)}
                          type="button"
                        >
                          Batalkan
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <FormModal
        open={open}
        onClose={() => setOpen(false)}
        title={confirmation ? "Pendaftaran berhasil dikirim" : "Formulir Pendaftaran Rider"}
        description={confirmation
          ? confirmation.needsPaymentProof
            ? "Silakan unggah bukti pembayaran agar pendaftaran dapat diverifikasi Admin komunitas."
            : confirmation.needsVerification
              ? "Data pendaftaran Anda sudah masuk ke meja persetujuan Admin komunitas."
              : "Rider sudah terdaftar dan aktif di kelas."
          : "Pilih Member (Reguler) atau Free Trial, pilih kelas, lalu lengkapi data anak."}
      >
        {confirmation ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
                {confirmation.isTrial ? "Free Trial" : "Member (Reguler)"} · {confirmation.className}
              </p>
              <p className="mt-1 text-lg font-bold">{confirmation.childName}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tanggal lahir: {new Date(`${confirmation.birthDate}T00:00:00`).toLocaleDateString("id-ID")}
              </p>
              {confirmation.needsPaymentProof && (
                <div className="mt-2 space-y-1.5">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    Biaya pendaftaran: Rp {confirmation.registrationFee.toLocaleString("id-ID")} · Menunggu unggah bukti pembayaran.
                  </p>
                  {paymentInfo && (
                    <p className="whitespace-pre-line rounded-lg bg-white/80 px-3 py-2 text-xs text-foreground dark:bg-black/20">
                      <span className="font-semibold">Rekening / Info Transfer:</span>{"\n"}{paymentInfo}
                    </p>
                  )}
                </div>
              )}
              <p className="mt-2 text-sm text-emerald-900 dark:text-emerald-100">
                {confirmation.needsPaymentProof
                  ? "Unggah bukti pembayaran sekarang agar Admin dapat memverifikasi dan menyetujui pendaftaran."
                  : confirmation.needsVerification
                    ? "Menunggu persetujuan Admin komunitas. Anda dapat memantau statusnya di halaman ini atau Profil Anak."
                    : `Rider sudah aktif di ${communityName}.`}
              </p>
            </div>
            {confirmation.needsPaymentProof && (
              <label className="pba-uiverse-btn w-full cursor-pointer text-center">
                {busyRegId === confirmation.registrationId ? "Mengunggah bukti..." : "Unggah Bukti Pembayaran"}
                <input
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="hidden"
                  disabled={busyRegId === confirmation.registrationId}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) handleUploadProof(confirmation.registrationId, null, file);
                  }}
                  type="file"
                />
              </label>
            )}
            {confirmation.needsPaymentProof || confirmation.needsVerification ? (
              <Link
                className="pba-uiverse-btn w-full"
                href="/children"
              >
                Lihat Status di Profil Anak
              </Link>
            ) : (
              <form action={selectWorkspace}>
                <input name="mode" type="hidden" value="parent" />
                <input name="communityId" type="hidden" value={communityId} />
                <button className="pba-uiverse-btn w-full" type="submit">
                  Masuk ke dashboard wali
                </button>
              </form>
            )}
          </div>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <span className="mb-1.5 block text-sm font-semibold">1. Pilih Jenis Pendaftaran *</span>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  aria-pressed={!isTrial}
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-xs font-extrabold transition ${
                    !isTrial
                      ? "bg-[#21452f] text-white shadow-sm dark:bg-[#e76245]"
                      : "border border-border bg-background text-foreground hover:bg-muted"
                  }`}
                  onClick={() => setIsTrial(false)}
                  type="button"
                >
                  Member (Reguler)
                </button>
                <button
                  aria-pressed={isTrial}
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-xs font-extrabold transition ${
                    isTrial
                      ? "bg-[#21452f] text-white shadow-sm dark:bg-[#e76245]"
                      : "border border-border bg-background text-foreground hover:bg-muted"
                  }`}
                  onClick={() => setIsTrial(true)}
                  type="button"
                >
                  Free Trial / Percobaan
                </button>
              </div>
            </div>

            <label className="block space-y-1.5 text-sm font-medium">
              <span>2. Pilih Kelas (bisa disesuaikan admin nanti) *</span>
              <select
                className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                onChange={(event) => setSelectedClassId(event.target.value)}
                required
                value={selectedClassId}
              >
                {openClasses.map((cls) => {
                  const ageText =
                    cls.min_age !== null || cls.max_age !== null
                      ? ` (${cls.min_age ?? 0}–${cls.max_age ?? "∞"} thn)`
                      : "";
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}{ageText}{cls.schedule ? ` — ${cls.schedule}` : ""}
                    </option>
                  );
                })}
              </select>
              <span className="block text-xs font-normal text-muted-foreground">
                Belum yakin kelas anak? Pilih saja yang paling sesuai usia atau jadwal — admin dan coach dapat menyesuaikan kelasnya nanti.
              </span>
              {selectedClass && (
                <div className="mt-2 space-y-1.5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                  {selectedClassGuide && (
                    <p className="rounded-lg bg-background/80 px-2.5 py-2 text-foreground">
                      <span className="font-semibold">{selectedClassGuide.title}:</span> {selectedClassGuide.description}
                    </p>
                  )}
                  <p>Lokasi: {selectedClass.location || "Belum ditentukan"}</p>
                  <p>
                    Rentang usia:{" "}
                    {selectedClass.min_age !== null || selectedClass.max_age !== null
                      ? `${selectedClass.min_age ?? 0} – ${selectedClass.max_age ?? "∞"} tahun`
                      : "Semua usia"}
                  </p>
                  <p className="font-semibold text-foreground">
                    {isTrial
                      ? "Biaya sesi Free Trial: Gratis"
                      : `Biaya pendaftaran Member: ${
                          selectedClass.registration_fee > 0
                            ? `Rp ${selectedClass.registration_fee.toLocaleString("id-ID")}`
                            : "Gratis"
                        }`}
                  </p>
                </div>
              )}
            </label>

            {availableChildren.length > 0 && (
              <label className="block space-y-1.5 text-sm font-medium">
                <span>3. Profil Anak</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                  onChange={(event) => {
                    const childId = event.target.value;
                    const child = availableChildren.find((item) => item.id === childId);
                    setSelectedChildId(childId);
                    setGender(child?.gender === "male" || child?.gender === "female" ? child.gender : "");
                  }}
                  value={selectedChildId}
                >
                  <option value="">Buat profil anak baru</option>
                  {availableChildren.map((child) => (
                    <option key={child.id} value={child.id}>{child.full_name}</option>
                  ))}
                </select>
              </label>
            )}

            {selectedChild ? (
              <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
                <p className="font-semibold">{selectedChild.full_name}</p>
                <p className="mt-1 text-muted-foreground">
                  Tanggal lahir: {new Date(`${selectedChild.birth_date}T00:00:00`).toLocaleDateString("id-ID")}
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                  <span>Nama lengkap Rider *</span>
                  <input
                    autoComplete="name"
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                    maxLength={120}
                    onChange={(event) => setFullName(event.target.value)}
                    required
                    value={fullName}
                  />
                </label>
                <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                  <span>Nama panggilan (opsional)</span>
                  <input
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                    maxLength={60}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder="Contoh: Bima"
                    value={nickname}
                  />
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>Tanggal lahir *</span>
                  <input
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(event) => setBirthDate(event.target.value)}
                    required
                    type="date"
                    value={birthDate}
                  />
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>Jenis kelamin *</span>
                  <select
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                    onChange={(event) => setGender(event.target.value)}
                    required
                    value={gender}
                  >
                    <option value="">Pilih jenis kelamin</option>
                    <option value="male">Laki-laki</option>
                    <option value="female">Perempuan</option>
                  </select>
                </label>
                <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                  <span>Catatan medis / alergi (opsional)</span>
                  <textarea
                    className="min-h-20 w-full rounded-xl border border-input bg-background p-3 text-sm"
                    maxLength={500}
                    onChange={(event) => setMedicalNotes(event.target.value)}
                    placeholder="Contoh: asma ringan, alergi obat tertentu"
                    value={medicalNotes}
                  />
                </label>
                <div className="space-y-2 sm:col-span-2">
                  <label className="block space-y-1.5 text-sm font-medium">
                    <span>Foto Rider (opsional)</span>
                    <input
                      accept="image/png,image/jpeg,image/webp"
                      className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:font-semibold"
                      onChange={(event) => updatePhoto(event.target.files?.[0] ?? null)}
                      type="file"
                    />
                  </label>
                  {photoPreview && (
                    <Image
                      alt="Pratinjau foto Rider"
                      className="size-20 rounded-xl object-cover"
                      height={80}
                      src={photoPreview}
                      unoptimized
                      width={80}
                    />
                  )}
                </div>
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-3 text-xs leading-5">
              <input
                checked={accepted}
                className="mt-0.5 size-4 rounded border-input"
                onChange={(event) => setAccepted(event.target.checked)}
                type="checkbox"
              />
              <span>
                Saya menyetujui anak saya mengikuti latihan pushbike, memahami risiko cedera olahraga, dan mengizinkan dokumentasi latihan untuk evaluasi komunitas.
              </span>
            </label>

            {error && <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

            <button
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#21452f] px-5 text-sm font-extrabold text-white transition hover:bg-[#2b5a3d] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#e76245] dark:hover:bg-[#d65337]"
              disabled={saving}
              type="submit"
            >
              {saving ? "Mengirim pendaftaran…" : "Kirim Pendaftaran"}
            </button>
          </form>
        )}
      </FormModal>
    </section>
  );
}

function getClassLevelGuide(className: string): { title: string; description: string } | null {
  const lower = className.toLowerCase();
  if (lower.includes("beginner") || lower.includes("pemula")) {
    return {
      title: "Pemula (Beginner)",
      description: "Kenalan dengan sepeda, duduk dan jalan, jaga keseimbangan, berhenti pakai kaki.",
    };
  }
  if (lower.includes("intermediate") || lower.includes("menengah")) {
    return {
      title: "Menengah (Intermediate)",
      description: "Lari sambil mendorong, meluncur dengan kaki diangkat, belok, zig-zag lewat cone.",
    };
  }
  if (lower.includes("advance") || lower.includes("lanjutan") || lower.includes("race")) {
    return {
      title: "Lanjutan (Advance/Race)",
      description: "Latihan start, teknik tikungan, simulasi lintasan, persiapan lomba.",
    };
  }
  return null;
}
