"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Download } from "lucide-react";
import { inviteParentToStudent, resendParentStudentInvite, updateStudentGuardians } from "@/app/actions/community-members";
import { compressImage } from "@/lib/images/compress-image";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { downloadCsv } from "@/lib/csv";

export type StudentRecord = {
  id: string;
  name: string;
  nickname: string | null;
  birth_date: string | null;
  gender: string | null;
  photo_path: string | null;
  photo_url?: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  medical_notes: string | null;
  plate_number: string | null;
  current_level_id: string | null;
  parent_user_id: string | null;
  guardians: GuardianLink[];
  is_active: boolean;
};

export type ParentOption = {
  id: string;
  name: string;
  phone?: string | null;
};

export type GuardianLink = ParentOption & {
  email: string | null;
  invitationStatus: "accepted" | "sent" | "expired" | "not_sent";
  whatsappShareUrl: string | null;
};

export type LevelOption = {
  id: string;
  name: string;
};

type StudentManagerProps = {
  communityId: string;
  communityName: string;
  students: StudentRecord[];
  parents: ParentOption[];
  levels: LevelOption[];
  maxStudents: number | null;
  canWrite: boolean;
};

type StudentFormProps = {
  communityId: string;
  communityName: string;
  parents: ParentOption[];
  levels: LevelOption[];
  canWrite: boolean;
  student?: StudentRecord;
  onCancel?: () => void;
  onSaved: () => void;
};

const GENDER_OPTIONS = [
  { value: "", label: "Pilih jenis kelamin" },
  { value: "male", label: "Laki-laki" },
  { value: "female", label: "Perempuan" },
] as const;

function formatGenderLabel(gender: string | null): string | null {
  switch (gender) {
    case "male":
      return "Laki-laki";
    case "female":
      return "Perempuan";
    case "other":
      return "Lainnya";
    case "undisclosed":
      return "Tidak disebutkan";
    default:
      return null;
  }
}

function formatAgeAndBirthDate(birthDate: string | null): string | null {
  if (!birthDate) return null;
  const parsed = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return birthDate;

  const now = new Date();
  let years = now.getFullYear() - parsed.getFullYear();
  const monthDiff = now.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < parsed.getDate())) {
    years -= 1;
  }
  const formatted = parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return years >= 0 ? `${formatted} (${years} thn)` : formatted;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

async function syncStudentPhoto({
  supabase,
  communityId,
  studentId,
  newPhotoFile,
  previousPhotoPath,
  removeExistingPhoto,
}: {
  supabase: ReturnType<typeof createClient>;
  communityId: string;
  studentId: string;
  newPhotoFile: File | null;
  previousPhotoPath: string | null;
  removeExistingPhoto: boolean;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!newPhotoFile && !removeExistingPhoto) {
    return { ok: true };
  }

  let nextPhotoPath: string | null = previousPhotoPath;
  if (newPhotoFile) {
    let compressed: File;
    try {
      compressed = await compressImage(newPhotoFile, {
        maxBytes: 512 * 1024,
        maxDimension: 800,
      });
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Foto belum dapat diproses.",
      };
    }

    const uploadedPath = `${communityId}/${studentId}/avatar-${Date.now()}.webp`;
    const { error: uploadError } = await supabase.storage
      .from("student-photos")
      .upload(uploadedPath, compressed, {
        contentType: "image/webp",
        upsert: false,
      });

    if (uploadError) {
      return {
        ok: false,
        message: "Foto Rider belum berhasil diunggah. Periksa izin penyimpanan lalu coba lagi.",
      };
    }
    nextPhotoPath = uploadedPath;
  } else if (removeExistingPhoto) {
    nextPhotoPath = null;
  }

  const { error: updateError } = await supabase
    .from("students")
    .update({ photo_path: nextPhotoPath })
    .eq("community_id", communityId)
    .eq("id", studentId);

  if (updateError) {
    return {
      ok: false,
      message: "Data Rider tersimpan, tetapi path foto gagal diperbarui.",
    };
  }

  if (previousPhotoPath && previousPhotoPath !== nextPhotoPath) {
    await supabase.storage.from("student-photos").remove([previousPhotoPath]);
  }

  return { ok: true };
}

function StudentForm({
  communityId,
  communityName,
  parents,
  levels,
  canWrite,
  student,
  onCancel,
  onSaved,
}: StudentFormProps) {
  const studentGuardianIds = student?.guardians.map((guardian) => guardian.id) ?? [];
  const initialParentUserIds = student
    ? [...new Set([
      ...(student.parent_user_id && studentGuardianIds.includes(student.parent_user_id) ? [student.parent_user_id] : []),
      ...studentGuardianIds,
    ])]
    : [];
  const initialPrimaryGuardianPhone = parents.find((parent) => parent.id === initialParentUserIds[0])?.phone ?? "";
  const [name, setName] = useState(student?.name ?? "");
  const [nickname, setNickname] = useState(student?.nickname ?? "");
  const [birthDate, setBirthDate] = useState(student?.birth_date ?? "");
  const [gender, setGender] = useState(
    student?.gender === "male" || student?.gender === "female" ? student.gender : "",
  );
  const [currentLevelId, setCurrentLevelId] = useState(student?.current_level_id ?? "");
  const [plateNumber, setPlateNumber] = useState(student?.plate_number ?? "");
  const [emergencyName, setEmergencyName] = useState(student?.emergency_contact_name ?? "");
  const [emergencyPhone, setEmergencyPhone] = useState(
    student?.emergency_contact_phone || initialPrimaryGuardianPhone,
  );
  const [medicalNotes, setMedicalNotes] = useState(student?.medical_notes ?? "");
  const [parentUserIds, setParentUserIds] = useState(initialParentUserIds);
  const [inviteParent, setInviteParent] = useState(false);
  const [parentName, setParentName] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(student?.photo_url ?? null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [createdStudentId, setCreatedStudentId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [whatsappShareUrl, setWhatsappShareUrl] = useState<string | null>(null);
  const isEditing = Boolean(student);
  const todayIso = new Date().toISOString().split("T")[0];
  const primaryGuardianPhone = parents.find((parent) => parent.id === parentUserIds[0])?.phone?.trim() ?? "";

  useEffect(() => {
    return () => {
      if (photoPreviewUrl && photoPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    if (photoPreviewUrl && photoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setRemoveExistingPhoto(false);
  }

  function handleClearPhoto() {
    if (photoPreviewUrl && photoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    if (student?.photo_path) {
      setRemoveExistingPhoto(true);
    }
  }

  function resetCreateFields() {
    setName("");
    setNickname("");
    setBirthDate("");
    setGender("");
    setCurrentLevelId("");
    setPlateNumber("");
    setEmergencyName("");
    setEmergencyPhone("");
    setMedicalNotes("");
    setParentUserIds([]);
    setInviteParent(false);
    setParentName("");
    setParentEmail("");
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setRemoveExistingPhoto(false);
    setCreatedStudentId(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setWhatsappShareUrl(null);
    if (gender !== "male" && gender !== "female") {
      setErrorMessage("Pilih jenis kelamin Rider.");
      notifyActionFeedback({ kind: "error", message: "Pilih jenis kelamin Rider." });
      return;
    }
    if (emergencyPhone.trim() && emergencyPhone.replace(/\D/g, "").length < 8) {
      setErrorMessage("Nomor kontak darurat minimal berisi 8 digit angka.");
      notifyActionFeedback({ kind: "error", message: "Nomor kontak darurat minimal berisi 8 digit angka." });
      return;
    }
    setIsSubmitting(true);

    const supabase = createClient();
    const values = {
      name: name.trim(),
      nickname: nickname.trim() || null,
      birth_date: birthDate || null,
      gender,
      current_level_id: currentLevelId || null,
      plate_number: plateNumber.trim() || null,
      emergency_contact_name: emergencyName.trim() || null,
      emergency_contact_phone: student?.emergency_contact_phone
        ? emergencyPhone.trim() || null
        : primaryGuardianPhone || emergencyPhone.trim() || null,
      medical_notes: medicalNotes.trim() || null,
    };

    try {
      const studentId = student?.id ?? createdStudentId;
      const result = studentId
        ? await supabase
          .from("students")
          .update(values)
          .eq("community_id", communityId)
          .eq("id", studentId)
          .select("id")
          .single()
        : await supabase
          .from("students")
          .insert({ ...values, parent_user_id: parentUserIds[0] ?? null, community_id: communityId })
          .select("id")
          .single();

      if (result.error) {
        const message = result.error.code === "23514" && result.error.message.includes("batas Rider")
          ? "Paket komunitas sudah mencapai batas Rider. Ajukan perubahan paket sebelum menambah Rider."
          : "Data Rider belum berhasil disimpan. Periksa kembali isian Anda.";
        setErrorMessage(message);
        notifyActionFeedback({ kind: "error", message });
        return;
      }

      const savedId = result.data.id;
      const guardianData = new FormData();
      guardianData.set("communityId", communityId);
      guardianData.set("studentId", savedId);
      for (const parentUserId of parentUserIds) guardianData.append("parentUserId", parentUserId);
      const guardianResult = await updateStudentGuardians(guardianData);
      if (!guardianResult.ok) {
        setCreatedStudentId(savedId);
        setErrorMessage(`Data Rider tersimpan, tetapi daftar wali belum berhasil diperbarui: ${guardianResult.message}`);
        notifyActionFeedback({ kind: "error", title: "Data Rider tersimpan sebagian", message: `Daftar wali belum berhasil diperbarui: ${guardianResult.message}` });
        return;
      }

      const photoSync = await syncStudentPhoto({
        supabase,
        communityId,
        studentId: savedId,
        newPhotoFile: photoFile,
        previousPhotoPath: student?.photo_path ?? null,
        removeExistingPhoto,
      });

      if (!photoSync.ok) {
        setCreatedStudentId(savedId);
        setErrorMessage(photoSync.message);
        notifyActionFeedback({ kind: "error", title: "Data Rider tersimpan sebagian", message: photoSync.message });
        return;
      }

      if (inviteParent) {
        const inviteData = new FormData();
        inviteData.set("communityId", communityId);
        inviteData.set("studentId", savedId);
        inviteData.set("fullName", parentName.trim());
        inviteData.set("email", parentEmail.trim());
        const inviteResult = await inviteParentToStudent(inviteData);
        if (!inviteResult.ok) {
          setCreatedStudentId(savedId);
          setErrorMessage(`Data Rider tersimpan, tetapi undangan wali belum berhasil: ${inviteResult.message}`);
          notifyActionFeedback({ kind: "error", title: "Data Rider tersimpan sebagian", message: `Undangan wali belum berhasil: ${inviteResult.message}` });
          return;
        }
        setSuccessMessage(
          inviteResult.status === "invited"
            ? "Undangan wali terkirim. Wali perlu mengonfirmasi email lalu masuk dengan Google memakai alamat yang diundang."
            : inviteResult.status === "resent"
              ? "Tautan aktivasi baru terkirim. Wali perlu mengonfirmasi email lalu masuk dengan Google memakai alamat yang diundang."
              : "Akun wali yang sudah terdaftar berhasil ditautkan.",
        );
        notifyActionFeedback({ kind: "success", message: inviteResult.status === "invited"
          ? "Data Rider tersimpan dan undangan wali berhasil dikirim."
          : inviteResult.status === "resent"
            ? "Data Rider tersimpan dan tautan aktivasi wali berhasil dikirim ulang."
            : "Data Rider tersimpan dan akun wali berhasil ditautkan." });
        setWhatsappShareUrl(inviteResult.whatsappUrl ?? null);
      } else {
        setSuccessMessage("Data Rider berhasil disimpan.");
        notifyActionFeedback({ kind: "success", message: "Data Rider berhasil disimpan." });
      }

      if (!isEditing) {
        resetCreateFields();
      }
      onSaved();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="rounded-2xl border border-border bg-card p-4 sm:p-5" onSubmit={handleSubmit}>
      <h2 className="font-semibold">{isEditing ? "Ubah data Rider" : "Tambah Rider manual"}</h2>

      {/* Foto Rider */}
      <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-background/60 p-4">
        {photoPreviewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt="Pratinjau foto Rider"
            className="size-16 rounded-full border border-border object-cover"
            src={photoPreviewUrl}
          />
        ) : (
          <div className="flex size-16 items-center justify-center rounded-full border border-dashed border-border bg-muted text-sm font-semibold text-muted-foreground">
            {name.trim() ? getInitials(name) : "Foto"}
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-medium">
            Foto Rider <span className="font-normal text-muted-foreground">(opsional)</span>
          </p>
          <p className="text-xs text-muted-foreground">
            PNG, JPG, atau WebP. Disimpan privat untuk pelatih & admin komunitas.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-xs font-medium transition hover:bg-muted">
              <span>{photoPreviewUrl ? "Ganti foto" : "Pilih foto"}</span>
              <input
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={!canWrite || isSubmitting}
                onChange={handlePhotoChange}
                type="file"
              />
            </label>
            {photoPreviewUrl && (
              <button
                className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
                disabled={!canWrite || isSubmitting}
                onClick={handleClearPhoto}
                type="button"
              >
                Hapus foto
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Data Utama */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2 text-sm font-medium">
          Nama Rider
          <input
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={120}
            minLength={1}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Panggilan Rider <span className="font-normal text-muted-foreground">(opsional)</span>
          <input
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={80}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Contoh: Bima"
            value={nickname}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Tanggal lahir <span className="font-normal text-muted-foreground">(opsional)</span>
          <input
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            max={todayIso}
            onChange={(event) => setBirthDate(event.target.value)}
            type="date"
            value={birthDate}
          />
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Jenis kelamin
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            onChange={(event) => setGender(event.target.value)}
            required
            value={gender}
          >
            {GENDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Level saat ini <span className="font-normal text-muted-foreground">(opsional)</span>
          <select
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting || levels.length === 0}
            onChange={(event) => setCurrentLevelId(event.target.value)}
            value={currentLevelId}
          >
            <option value="">{levels.length === 0 ? "Belum ada level di kurikulum" : "Belum ditentukan"}</option>
            {levels.map((level) => (
              <option key={level.id} value={level.id}>{level.name}</option>
            ))}
          </select>
        </label>

        <label className="block space-y-2 text-sm font-medium sm:col-span-2">
          Nomor plat (number plate) <span className="font-normal text-muted-foreground">(opsional)</span>
          <input
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={24}
            onChange={(event) => setPlateNumber(event.target.value)}
            placeholder="Contoh: 07 atau 128"
            value={plateNumber}
          />
        </label>
      </div>

      {/* Keselamatan & Kesehatan */}
      <fieldset className="mt-4 space-y-3 rounded-xl border border-border p-4">
        <legend className="px-1 text-sm font-medium">
          Keselamatan & kesehatan <span className="font-normal text-muted-foreground">(opsional)</span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-2 text-sm font-medium">
            Nama kontak darurat
            <input
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              disabled={!canWrite || isSubmitting}
              maxLength={120}
              onChange={(event) => setEmergencyName(event.target.value)}
              placeholder="Contoh: Ibu Rina"
              value={emergencyName}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            No. HP / WhatsApp darurat
            <input
              autoComplete="tel"
              className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              disabled={!canWrite || isSubmitting}
              maxLength={32}
              onChange={(event) => setEmergencyPhone(event.target.value)}
              placeholder="Contoh: 081234567890"
              readOnly={Boolean(primaryGuardianPhone) && !student?.emergency_contact_phone}
              type="tel"
              value={emergencyPhone}
            />
            <span className="block text-xs font-normal text-muted-foreground">
              {student?.emergency_contact_phone
                ? "Nomor tersimpan tetap dapat diubah."
                : primaryGuardianPhone
                  ? "Diambil otomatis dari nomor wali utama."
                  : "Pilih wali yang sudah terdaftar untuk mengisi otomatis."}
            </span>
          </label>
          <label className="block space-y-2 text-sm font-medium sm:col-span-2">
            Catatan medis / alergi
            <textarea
              className="min-h-20 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              disabled={!canWrite || isSubmitting}
              maxLength={500}
              onChange={(event) => setMedicalNotes(event.target.value)}
              placeholder="Contoh: Riwayat asma ringan atau alergi tertentu (kosongkan jika tidak ada)"
              value={medicalNotes}
            />
          </label>
        </div>
      </fieldset>

      {/* Akun Wali */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2 text-sm font-medium sm:col-span-2">
          Wali yang sudah punya akun <span className="font-normal text-muted-foreground">(bisa pilih beberapa)</span>
          {parents.length > 0 ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {parents.map((parent) => (
                <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 py-2" key={parent.id}>
                  <input
                    checked={parentUserIds.includes(parent.id)}
                    className="size-4 accent-primary"
                    disabled={!canWrite || isSubmitting}
                    onChange={(event) => {
                      const nextParentUserIds = event.target.checked
                        ? [...parentUserIds, parent.id]
                        : parentUserIds.filter((id) => id !== parent.id);
                      setParentUserIds(nextParentUserIds);
                      if (!student?.emergency_contact_phone) {
                        setEmergencyPhone(parents.find((option) => option.id === nextParentUserIds[0])?.phone ?? "");
                      }
                    }}
                    type="checkbox"
                  />
                  <span>{parent.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <span className="block rounded-xl border border-dashed border-border px-3 py-3 text-sm font-normal text-muted-foreground">
              Belum ada akun wali di komunitas ini. Undang wali baru di bawah.
            </span>
          )}
          <span className="block text-xs font-normal text-muted-foreground">
            Satu Rider dapat terhubung ke beberapa wali. Satu wali juga dapat terhubung ke beberapa Rider.
          </span>
          {!isEditing && parentUserIds.length === 0 && !inviteParent && (
            <span className="block text-xs font-normal text-amber-800 dark:text-amber-300">
              Belum ada wali yang ditautkan. Rider ini belum dapat dilihat dari akun wali.
            </span>
          )}
        </label>

        <fieldset className="space-y-3 rounded-xl border border-border p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Akun wali baru</legend>
          <label className="flex items-start gap-3 text-sm">
            <input
              checked={inviteParent}
              className="mt-1 size-4 accent-primary"
              disabled={!canWrite || isSubmitting}
              onChange={(event) => setInviteParent(event.target.checked)}
              type="checkbox"
            />
            <span>Undang wali ke {communityName} agar bisa melihat progres Rider ini</span>
          </label>
          {inviteParent && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-2 text-sm font-medium">
                Nama wali
                <input
                  autoComplete="name"
                  className="h-11 w-full rounded-xl border border-input bg-background px-4"
                  disabled={!canWrite || isSubmitting}
                  maxLength={120}
                  minLength={2}
                  onChange={(event) => setParentName(event.target.value)}
                  required
                  value={parentName}
                />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                Email wali
                <input
                  autoComplete="email"
                  className="h-11 w-full rounded-xl border border-input bg-background px-4"
                  disabled={!canWrite || isSubmitting}
                  onChange={(event) => setParentEmail(event.target.value)}
                  required
                  type="email"
                  value={parentEmail}
                />
              </label>
            </div>
          )}
        </fieldset>
      </div>

      {errorMessage && (
        <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p aria-live="polite" className="mt-4 rounded-xl bg-primary/10 px-4 py-3 text-sm text-foreground">
          {successMessage}
        </p>
      )}
      {whatsappShareUrl && (
        <a
          className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-600/30 bg-emerald-50 px-4 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-100"
          href={whatsappShareUrl}
          rel="noreferrer"
          target="_blank"
        >
          Bagikan undangan via WhatsApp
        </a>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
          disabled={!canWrite || isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Menyimpan…" : inviteParent ? "Simpan Rider & undang wali" : isEditing ? "Simpan perubahan" : "Tambah Rider manual"}
        </button>
        {onCancel && (
          <button
            className="inline-flex h-10 items-center justify-center rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm"
            onClick={onCancel}
            type="button"
          >
            Batal
          </button>
        )}
      </div>
    </form>
  );
}

function ParentInvitationControls({
  communityId,
  studentId,
  guardian,
  canWrite,
}: {
  communityId: string;
  studentId: string;
  guardian: GuardianLink;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [isResending, setIsResending] = useState(false);
  const [message, setMessage] = useState("");
  const statusLabel = guardian.invitationStatus === "accepted"
    ? "Diterima"
    : guardian.invitationStatus === "expired"
      ? "Kedaluwarsa"
      : guardian.invitationStatus === "sent"
        ? "Terkirim"
        : "Belum dikirim";

  async function resendInvitation() {
    setIsResending(true);
    setMessage("");
    const formData = new FormData();
    formData.set("communityId", communityId);
    formData.set("studentId", studentId);
    formData.set("parentUserId", guardian.id);
    const result = await resendParentStudentInvite(formData);
    setMessage(result.message);
    setIsResending(false);
    if (result.ok) router.refresh();
  }

  const statusStyle = guardian.invitationStatus === "accepted"
    ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
    : guardian.invitationStatus === "expired"
      ? "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100"
      : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100";

  return (
    <div className="rounded-xl border border-border bg-background/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{guardian.name}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle}`}>{statusLabel}</span>
      </div>
      {guardian.email && <p className="mt-1 break-all text-xs text-muted-foreground">{guardian.email}</p>}
      {guardian.invitationStatus !== "accepted" && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-border px-3 text-xs font-semibold transition hover:bg-muted disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
            disabled={!canWrite || isResending}
            onClick={resendInvitation}
            type="button"
          >
            {isResending ? "Mengirim…" : guardian.invitationStatus === "not_sent" ? "Kirim undangan" : "Kirim ulang"}
          </button>
          {guardian.whatsappShareUrl && (
            <a
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-emerald-600/30 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 dark:text-emerald-100 dark:hover:bg-emerald-950/40"
              href={guardian.whatsappShareUrl}
              rel="noreferrer"
              target="_blank"
            >
              Bagikan via WhatsApp
            </a>
          )}
        </div>
      )}
      {message && <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">{message}</p>}
    </div>
  );
}

export function StudentManager({
  communityId,
  communityName,
  students,
  parents,
  levels,
  maxStudents,
  canWrite,
}: StudentManagerProps) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [isUpdatingId, setIsUpdatingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [levelFilter, setLevelFilter] = useState("all");

  useEffect(() => {
    const syncFromHash = () => setCreateOpen(window.location.hash === "#add-rider");
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  function closeCreateModal() {
    setCreateOpen(false);
    if (window.location.hash === "#add-rider") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }

  const levelNames = new Map(levels.map((level) => [level.id, level.name]));
  const activeCount = students.filter((student) => student.is_active).length;
  const isAtLimit = maxStudents !== null && activeCount >= maxStudents;

  const filteredStudents = students.filter((student) => {
    if (statusFilter === "active" && !student.is_active) return false;
    if (statusFilter === "inactive" && student.is_active) return false;
    if (levelFilter !== "all" && student.current_level_id !== levelFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const matchName = student.name.toLowerCase().includes(q)
      || (student.nickname ?? "").toLowerCase().includes(q);
    const matchPlate = (student.plate_number ?? "").toLowerCase().includes(q);
    return matchName || matchPlate;
  });

  function handleExportCsv() {
    const exportDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const invitationStatusLabels: Record<GuardianLink["invitationStatus"], string> = {
      accepted: "Diterima",
      sent: "Terkirim",
      expired: "Kedaluwarsa",
      not_sent: "Belum dikirim",
    };

    downloadCsv(
      `data-rider-${exportDate}.csv`,
      [
        "Nama Rider",
        "Panggilan Rider",
        "Status",
        "Tanggal Lahir",
        "Jenis Kelamin",
        "Nomor Plat",
        "Level",
        "Nama Wali",
        "Email Wali",
        "Status Undangan Wali",
        "Nama Kontak Darurat",
        "Telepon Kontak Darurat",
        "Catatan Medis",
      ],
      filteredStudents.map((student) => [
        student.name,
        student.nickname,
        student.is_active ? "Aktif" : "Nonaktif",
        student.birth_date,
        formatGenderLabel(student.gender),
        student.plate_number,
        student.current_level_id ? levelNames.get(student.current_level_id) ?? "" : "",
        student.guardians.map((guardian) => guardian.name).join("; "),
        student.guardians.map((guardian) => guardian.email ?? "").join("; "),
        student.guardians.map((guardian) => invitationStatusLabels[guardian.invitationStatus]).join("; "),
        student.emergency_contact_name,
        student.emergency_contact_phone,
        student.medical_notes,
      ]),
    );
  }

  async function setActive(student: StudentRecord) {
    const nextActiveState = !student.is_active;
    if (student.is_active && !window.confirm("Nonaktifkan Rider? Data dan riwayatnya tetap tersimpan.")) return;

    setErrorMessage("");
    setIsUpdatingId(student.id);
    try {
      const { error } = await createClient()
        .from("students")
        .update({ is_active: nextActiveState })
        .eq("community_id", communityId)
        .eq("id", student.id);

      if (error) {
        setErrorMessage("Status Rider belum berhasil diubah. Coba lagi.");
        return;
      }

      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setIsUpdatingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Info kuota Rider */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#21452f] px-4 py-3 text-white shadow-[0_14px_28px_-20px_rgba(20,56,36,.7)] sm:px-5 sm:py-4">
        <div className="text-sm">
          <span className="block text-[10px] font-extrabold uppercase tracking-[.14em] text-white/70">Anggota komunitas</span>
          <span className="mt-0.5 block text-2xl font-black tracking-tight">{activeCount} Rider Aktif</span>
          <span className="mt-1 block text-xs text-white/75">Kuota paket:</span>
          <span>
            {maxStudents !== null ? `${activeCount} / ${maxStudents} Rider` : `${activeCount} Rider (tanpa batas)`}
          </span>
          {isAtLimit && (
            <span className="ml-2 text-amber-700 dark:text-amber-300">
              — Batas paket tercapai.
            </span>
          )}
        </div>
        {isAtLimit && (
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#f4c66d] px-4 text-xs font-extrabold text-[#352711] underline-offset-4 hover:bg-[#ffda8c]"
            href={`/communities/${communityId}/subscription`}
          >
            Upgrade paket →
          </Link>
        )}
      </div>

      {canWrite && (
        <button
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-[#f4c66d] px-3 text-sm font-extrabold text-[#352711] transition hover:bg-[#ffda8c]"
          id="add-rider"
          onClick={() => setCreateOpen(true)}
          type="button"
        >
          <span className="text-left">
            <span className="block">Tambah Rider</span>
          </span>
          <span aria-hidden="true" className="text-lg text-[#352711]">+</span>
        </button>
      )}
      <FormModal open={createOpen} onClose={closeCreateModal} title="Tambah Rider manual" description="Gunakan untuk data lama atau membantu wali. Periksa Pendaftaran Masuk agar tidak membuat Rider ganda. Tautkan atau undang wali agar mereka dapat melihat progres anak.">
        <StudentForm
          canWrite={canWrite}
          communityName={communityName}
          communityId={communityId}
          levels={levels}
          onSaved={() => { closeCreateModal(); router.refresh(); }}
          parents={parents}
        />
      </FormModal>

      <section aria-labelledby="student-list-heading">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-sm font-black" id="student-list-heading">Rider komunitas</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Menampilkan {filteredStudents.length} dari {students.length} Rider
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="inline-flex h-11 min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white px-3 text-xs font-bold transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card pba-uiverse-btn pba-uiverse-btn-sm"
              disabled={filteredStudents.length === 0}
              onClick={handleExportCsv}
              type="button"
            >
              <Download aria-hidden="true" size={16} /> Unduh CSV
            </button>
            <input
              aria-label="Cari Rider"
              className="h-11 w-full rounded-xl border border-input bg-white px-3.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring dark:bg-background sm:w-56"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Cari nama, panggilan, atau plat…"
              type="search"
              value={searchQuery}
            />
            <select
              aria-label="Filter status Rider"
              className="h-11 rounded-xl border border-input bg-white px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring dark:bg-background"
              onChange={(event) => setStatusFilter(event.target.value as "all" | "active" | "inactive")}
              value={statusFilter}
            >
              <option value="all">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>
        </div>

        <div aria-label="Filter level Rider" className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {[{ id: "all", name: "Semua" }, ...levels].map((level) => (
            <button
              aria-pressed={levelFilter === level.id}
              className={`min-h-10 shrink-0 rounded-full px-4 text-xs font-bold transition ${levelFilter === level.id ? "bg-[#21452f] text-white" : "border border-[#eae4d9] bg-white text-[#3c493f] hover:bg-[#f0eee8] dark:border-border dark:bg-card dark:text-foreground"}`}
              key={level.id}
              onClick={() => setLevelFilter(level.id)}
              type="button"
            >
              {level.name}
            </button>
          ))}
        </div>

        {errorMessage && (
          <p aria-live="polite" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {errorMessage}
          </p>
        )}

        {filteredStudents.length > 0 ? (
          <div className="mt-4 space-y-3">
            {filteredStudents.map((student) => {
              const genderLabel = formatGenderLabel(student.gender);
              const ageLabel = formatAgeAndBirthDate(student.birth_date);
              const shortAgeLabel = ageLabel?.match(/\((\d+ thn)\)$/)?.[1] ?? null;
              const levelLabel = student.current_level_id ? levelNames.get(student.current_level_id) : null;

              return (
                <article className="rounded-2xl border border-[#eae4d9] bg-white p-3 shadow-[0_2px_8px_rgba(47,39,26,.04)] dark:border-border dark:bg-card sm:p-4" key={student.id}>
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="flex items-start gap-4">
                      {student.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt={`Foto ${student.name}`}
                          className="size-11 shrink-0 rounded-full border border-border object-cover"
                          src={student.photo_url}
                        />
                      ) : (
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-[#e4f3e9] text-sm font-extrabold text-[#3e7753] dark:bg-muted dark:text-foreground">
                          {getInitials(student.name)}
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold">{student.nickname || student.name}{shortAgeLabel ? ` (${shortAgeLabel})` : ""}</h3>
                          {student.nickname && <p className="text-xs text-muted-foreground">{student.name}</p>}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              student.is_active
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {student.is_active ? "Aktif" : "Nonaktif"}
                          </span>
                          {student.plate_number && (
                            <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-semibold text-foreground">
                              Plat #{student.plate_number}
                            </span>
                          )}
                          {levelLabel && (
                            <span className="rounded-full bg-[#f1eee5] px-2.5 py-0.5 text-[10px] font-semibold text-[#655d4e] dark:bg-muted dark:text-muted-foreground">
                              {levelLabel}
                            </span>
                          )}
                        </div>

                        <details className="mt-2 rounded-xl bg-[#f7f5f0] px-3 py-2 dark:bg-muted">
                          <summary className="cursor-pointer list-none text-xs font-bold text-foreground/80">
                            Detail Rider dan wali{student.guardians.length ? ` · ${student.guardians.length} wali` : ""}
                          </summary>
                          <div className="mt-3 space-y-2">
                          <p className="text-xs font-semibold text-foreground/75">Wali</p>
                          {student.guardians.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {student.guardians.map((guardian) => (
                                <ParentInvitationControls
                                  canWrite={canWrite}
                                  communityId={communityId}
                                  guardian={guardian}
                                  key={guardian.id}
                                  studentId={student.id}
                                />
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">Belum ada wali yang ditautkan.</p>
                          )}
                          </div>
                        </details>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                          {ageLabel && <span>Lahir: {ageLabel}</span>}
                          {genderLabel && <span>{genderLabel}</span>}
                        </div>

                        {(student.emergency_contact_name || student.emergency_contact_phone || student.medical_notes) && (
                          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                            {(student.emergency_contact_name || student.emergency_contact_phone) && (
                              <p>
                                Kontak darurat: {student.emergency_contact_name ?? "-"}
                                {student.emergency_contact_phone ? ` (${student.emergency_contact_phone})` : ""}
                              </p>
                            )}
                            {student.medical_notes && (
                              <p className="text-amber-700 dark:text-amber-300">
                                Catatan medis: {student.medical_notes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {editingId !== student.id && (
                      <div className="flex flex-wrap gap-2">
                        <Link
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-xs font-bold transition hover:bg-muted"
                          href={`/communities/${communityId}/students/${student.id}`}
                        >
                          Profil Rider
                        </Link>
                        {canWrite && <>
                          <button
                            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-xs font-bold transition hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm"
                            onClick={() => setEditingId(student.id)}
                            type="button"
                          >
                            Ubah
                          </button>
                          <button
                            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-xs font-bold transition hover:bg-muted disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
                            disabled={isUpdatingId === student.id}
                            onClick={() => setActive(student)}
                            type="button"
                          >
                            {isUpdatingId === student.id ? "Menyimpan…" : student.is_active ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </>}
                      </div>
                    )}
                  </div>

                  {editingId === student.id && canWrite && (
                    <div className="mt-5 border-t border-border pt-5">
                      <StudentForm
                        canWrite={canWrite}
                        communityName={communityName}
                        communityId={communityId}
                        key={student.id}
                        levels={levels}
                        onCancel={() => setEditingId(null)}
                        onSaved={() => {
                          setEditingId(null);
                          router.refresh();
                        }}
                        parents={parents}
                        student={student}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">
              {students.length === 0 ? "Belum ada Rider" : "Tidak ada Rider yang cocok"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {students.length === 0
                ? "Tambahkan Rider pertama melalui formulir di atas."
                : "Coba ubah kata kunci pencarian atau filter status."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
