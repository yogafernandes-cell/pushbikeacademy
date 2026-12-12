"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "@/components/form-modal";
import { selectWorkspace } from "@/app/actions/workspace";
import { compressImage } from "@/lib/images/compress-image";
import { createClient } from "@/lib/supabase/client";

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

export function GuardianRiderRegistration({
  communityId,
  communityName,
  canSelfRegister,
  childProfiles,
  guardianPhone,
  riders,
  userId,
}: {
  communityId: string;
  communityName: string;
  canSelfRegister: boolean;
  childProfiles: ChildProfile[];
  guardianPhone: string;
  riders: CommunityRider[];
  userId: string;
}) {
  const [open, setOpen] = useState(canSelfRegister && riders.length === 0);
  const [selectedChildId, setSelectedChildId] = useState("");
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [gender, setGender] = useState("");
  const [nickname, setNickname] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const photoPreviewRef = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ childName: string; birthDate: string; nickname: string | null } | null>(null);
  const [photoCleanupWarning, setPhotoCleanupWarning] = useState<string | null>(null);
  const router = useRouter();

  const availableChildren = useMemo(() => {
    const linkedChildIds = new Set(riders.map((rider) => rider.child_id).filter((childId): childId is string => Boolean(childId)));
    return childProfiles.filter((child) => !linkedChildIds.has(child.id));
  }, [childProfiles, riders]);
  const selectedChild = availableChildren.find((child) => child.id === selectedChildId);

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
    setSelectedChildId("");
    setFullName("");
    setBirthDate("");
    setGender("");
    setNickname("");
    setMedicalNotes("");
    setRequestId(null);
    updatePhoto(null);
    setError(null);
    setConfirmation(null);
    setPhotoCleanupWarning(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSelfRegister) return;
    if (!selectedChildId && (!fullName.trim() || !birthDate)) {
      setError("Isi nama dan tanggal lahir Rider.");
      return;
    }
    if (gender !== "male" && gender !== "female") {
      setError("Pilih jenis kelamin Rider.");
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();
    const currentRequestId = selectedChildId ? null : requestId ?? crypto.randomUUID();
    if (!selectedChildId) setRequestId(currentRequestId);
    let uploadedPath: string | null = null;
    try {
      const { data: result, error: registrationError } = await supabase.rpc("register_guardian_rider_with_details", {
        p_community_id: communityId,
        p_child_id: selectedChildId || null,
        p_request_id: currentRequestId,
        p_full_name: selectedChildId ? null : fullName.trim(),
        p_birth_date: selectedChildId ? null : birthDate,
        p_gender: gender,
        p_nickname: nickname.trim() || null,
        p_medical_notes: medicalNotes.trim() || null,
      });
      if (registrationError) throw registrationError;
      const registration = Array.isArray(result) ? result[0] : result;
      if (!registration?.student_id || !registration.child_id || !registration.child_name) {
        throw new Error("Data Rider belum berhasil disimpan. Coba lagi.");
      }
      if (!selectedChildId) setSelectedChildId(registration.child_id);
      router.refresh();

      if (photo) {
        const compressedPhoto = await compressImage(photo, { maxBytes: 512 * 1024, maxDimension: 800 });
        uploadedPath = `${userId}/${registration.child_id}/${crypto.randomUUID()}.webp`;
        const { error: uploadError } = await supabase.storage
          .from("child-photos")
          .upload(uploadedPath, compressedPhoto, { contentType: "image/webp", upsert: false });
        if (uploadError) throw uploadError;

        const { data: updatedChild, error: updateError } = await supabase
          .from("children")
          .update({ photo_path: uploadedPath })
          .eq("id", registration.child_id)
          .eq("owner_user_id", userId)
          .select("id")
          .maybeSingle();
        if (updateError || !updatedChild) {
          const { error: cleanupError } = await supabase.storage.from("child-photos").remove([uploadedPath]);
          if (cleanupError) {
            throw new Error(`${updateError?.message ?? "Foto belum tertaut ke profil Rider."} Foto baru juga belum dapat dibersihkan: ${cleanupError.message}`);
          }
          if (updateError) throw updateError;
          throw new Error("Foto belum tertaut ke profil Rider. Coba simpan lagi.");
        }
        if (selectedChild?.photo_path && selectedChild.photo_path !== uploadedPath) {
          const { error: removeOldPhotoError } = await supabase.storage
            .from("child-photos")
            .remove([selectedChild.photo_path]);
          if (removeOldPhotoError) {
            setPhotoCleanupWarning("Foto baru tersimpan, tetapi foto lama belum dapat dihapus. Hubungi admin jika ingin dibersihkan.");
          }
        }
      }

      setConfirmation({
        childName: registration.child_name,
        birthDate: selectedChild?.birth_date ?? birthDate,
        nickname: nickname.trim() || null,
      });
      router.refresh();
    } catch (caughtError) {
      const isErrorObject = typeof caughtError === "object" && caughtError !== null;
      const errorCode = isErrorObject && "code" in caughtError && typeof caughtError.code === "string"
        ? caughtError.code
        : null;
      const errorMessage = caughtError instanceof Error
        ? caughtError.message
        : isErrorObject && "message" in caughtError && typeof caughtError.message === "string"
          ? caughtError.message
          : "Pendaftaran Rider gagal. Coba lagi.";
      setError(errorCode === "PGRST202"
        && (errorMessage.includes("register_guardian_rider_with_details")
          || errorMessage.includes("register_guardian_rider_with_nickname"))
        ? "Migrasi pendaftaran Rider terbaru belum tersedia di Supabase. Terapkan migrasi terbaru, lalu coba lagi."
        : errorMessage);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Profil Rider di {communityName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Daftarkan Rider ke komunitas. Admin akan menentukan kelas setelahnya.
          </p>
        </div>
        {canSelfRegister && (
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
            onClick={() => {
              resetForm();
              setOpen(true);
            }}
            type="button"
          >
            {riders.length ? "Tambah Rider" : "Daftarkan Rider"}
          </button>
        )}
      </div>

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
          Belum ada Rider yang terhubung ke akun Anda di komunitas ini.
        </p>
      )}

      <FormModal
        open={open}
        onClose={() => setOpen(false)}
        title={confirmation ? "Rider berhasil didaftarkan" : "Daftarkan Rider"}
        description={confirmation
          ? "Profil Rider sudah terhubung ke komunitas. Admin akan menentukan kelas; progres terlihat setelah Coach memberi penilaian."
          : "Pilih profil anak yang sudah ada atau buat profil baru. Kelas akan ditentukan admin."}
      >
        {confirmation ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">Data tersimpan</p>
              <p className="mt-1 text-lg font-bold">{confirmation.childName}</p>
              {confirmation.nickname && <p className="mt-1 text-sm text-muted-foreground">Panggilan: {confirmation.nickname}</p>}
              <p className="mt-1 text-sm text-muted-foreground">
                Tanggal lahir: {new Date(`${confirmation.birthDate}T00:00:00`).toLocaleDateString("id-ID")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">Rider terhubung ke {communityName}.</p>
              {photoCleanupWarning && <p className="mt-2 text-sm text-amber-800 dark:text-amber-200" role="status">{photoCleanupWarning}</p>}
            </div>
            <form action={selectWorkspace}>
              <input name="mode" type="hidden" value="parent" />
              <input name="communityId" type="hidden" value={communityId} />
              <button className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground" type="submit">
                Masuk ke dashboard wali
              </button>
            </form>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit}>
            {availableChildren.length > 0 && (
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Profil anak</span>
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
                  <span>Nama lengkap Rider</span>
                  <input
                    autoComplete="name"
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                    maxLength={120}
                    onChange={(event) => setFullName(event.target.value)}
                    required
                    value={fullName}
                  />
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>Tanggal lahir</span>
                  <input
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(event) => setBirthDate(event.target.value)}
                    required
                    type="date"
                    value={birthDate}
                  />
                </label>
              </div>
            )}

            <label className="block space-y-1.5 text-sm font-medium">
              <span>Jenis kelamin</span>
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

            <label className="block space-y-1.5 text-sm font-medium">
              <span>Panggilan Rider <span className="font-normal text-muted-foreground">(opsional)</span></span>
              <input
                autoComplete="off"
                className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
                maxLength={80}
                onChange={(event) => setNickname(event.target.value)}
                placeholder="Contoh: Bima"
                value={nickname}
              />
            </label>

            <label className="block space-y-1.5 text-sm font-medium">
              <span>Catatan medis / alergi <span className="font-normal text-muted-foreground">(opsional)</span></span>
              <textarea
                className="min-h-20 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
                maxLength={500}
                onChange={(event) => setMedicalNotes(event.target.value)}
                placeholder="Contoh: alergi atau kondisi yang perlu diketahui"
                value={medicalNotes}
              />
            </label>

            <label className="block space-y-1.5 text-sm font-medium">
              <span>Kontak darurat (nomor wali)</span>
              <input
                autoComplete="tel"
                className="min-h-11 w-full rounded-xl border border-input bg-muted px-3"
                readOnly
                type="tel"
                value={guardianPhone}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Otomatis memakai nomor WhatsApp akun wali.
              </span>
            </label>

            <label className="block space-y-1.5 text-sm font-medium">
              <span>Foto Rider (opsional)</span>
              <input
                accept="image/png,image/jpeg,image/webp"
                className="block min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                onChange={(event) => updatePhoto(event.target.files?.[0] ?? null)}
                type="file"
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Foto otomatis dikompres ke WebP sebelum diunggah.
              </span>
            </label>
            {photoPreview && (
              <Image alt="Pratinjau foto Rider" className="size-24 rounded-xl object-cover" height={96} src={photoPreview} unoptimized width={96} />
            )}
            {error && <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</p>}
            <button
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? "Menyimpan..." : "Simpan dan daftarkan Rider"}
            </button>
          </form>
        )}
      </FormModal>
    </section>
  );
}
