"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "@/components/form-modal";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { prepareProofFile } from "@/lib/images/prepare-proof-file";

export type ChildWithHealth = {
  id: string;
  full_name: string;
  birth_date: string;
  gender: string | null;
  health: {
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    medical_notes: string | null;
  } | null;
};

export type ParentRegistrationItem = {
  id: string;
  community_id: string;
  community_name: string;
  class_name: string;
  child_name: string;
  registration_type: "regular" | "trial";
  status: string;
  registration_fee: number;
  payment_proof_path: string | null;
  rejected_reason: string | null;
  created_at: string;
};

const STATUS_LABELS: Record<string, { label: string; style: string }> = {
  pending_payment: { label: "Menunggu Pembayaran", style: "bg-[#fff4e5] text-[#9a5b13] dark:bg-[#332717] dark:text-[#f4b860]" },
  pending_verification: { label: "Menunggu Verifikasi", style: "bg-[#edf4fa] text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]" },
  active: { label: "Aktif", style: "bg-[#edf5eb] text-[#3c6e41] dark:bg-[#1c2b1e] dark:text-[#8fd18b]" },
  waitlisted: { label: "Daftar Tunggu", style: "bg-[#f2eef8] text-[#6d4c8a] dark:bg-[#282032] dark:text-[#c5a7df]" },
  rejected: { label: "Ditolak", style: "bg-[#faedf0] text-[#9e384b] dark:bg-[#2d161b] dark:text-[#f5a3b3]" },
  cancelled: { label: "Dibatalkan", style: "bg-[#f1f2f0] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]" },
};

export function ChildrenManager({
  userId,
  initialChildren,
  registrations,
  returnToRegistration,
}: {
  userId: string;
  initialChildren: ChildWithHealth[];
  registrations: ParentRegistrationItem[];
  returnToRegistration: string | null;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [gender, setGender] = useState<string>("undisclosed");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyRegId, setBusyRegId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function startEdit(child: ChildWithHealth) {
    setEditingId(child.id);
    setFullName(child.full_name);
    setBirthDate(child.birth_date);
    setGender(child.gender ?? "undisclosed");
    setEmergencyName(child.health?.emergency_contact_name ?? "");
    setEmergencyPhone(child.health?.emergency_contact_phone ?? "");
    setMedicalNotes(child.health?.medical_notes ?? "");
    setMessage(null);
    setError(null);
    setModalOpen(true);
  }

  function resetForm() {
    setEditingId(null);
    setFullName("");
    setBirthDate("");
    setGender("undisclosed");
    setEmergencyName("");
    setEmergencyPhone("");
    setMedicalNotes("");
  }

  async function handleSaveChild(e: FormEvent) {
    e.preventDefault();
    if (emergencyPhone.trim() && emergencyPhone.replace(/\D/g, "").length < 8) {
      setError("Nomor kontak darurat minimal berisi 8 digit angka.");
      notifyActionFeedback({ kind: "error", message: "Nomor kontak darurat minimal berisi 8 digit angka." });
      return;
    }
    setSaving(true);
    setMessage(null);
    setError(null);

    const supabase = createClient();
    let childId = editingId;

    if (editingId) {
      const { error: updateErr } = await supabase
        .from("children")
        .update({
          full_name: fullName.trim(),
          birth_date: birthDate,
          gender,
        })
        .eq("id", editingId)
        .eq("owner_user_id", userId);

      if (updateErr) {
        setError(updateErr.message);
        notifyActionFeedback({ kind: "error", message: "Profil anak belum berhasil diperbarui. Coba lagi." });
        setSaving(false);
        return;
      }
    } else {
      const { data: inserted, error: insertErr } = await supabase
        .from("children")
        .insert({
          owner_user_id: userId,
          full_name: fullName.trim(),
          birth_date: birthDate,
          gender,
        })
        .select("id")
        .single();

      if (insertErr || !inserted) {
        setError(insertErr?.message ?? "Gagal menyimpan profil anak.");
        notifyActionFeedback({ kind: "error", message: "Profil anak belum berhasil ditambahkan. Periksa data lalu coba lagi." });
        setSaving(false);
        return;
      }
      childId = inserted.id;
    }

    if (childId) {
      const { error: healthErr } = await supabase
        .from("child_health_info")
        .upsert(
          {
            child_id: childId,
            emergency_contact_name: emergencyName.trim() || null,
            emergency_contact_phone: emergencyPhone.trim() || null,
            medical_notes: medicalNotes.trim() || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "child_id" }
        );

      if (healthErr) {
        setError(healthErr.message);
        notifyActionFeedback({ kind: "error", message: "Kontak darurat atau catatan kesehatan belum berhasil disimpan." });
        setSaving(false);
        return;
      }
    }

    setMessage(editingId ? "Profil anak diperbarui." : "Profil anak ditambahkan.");
    notifyActionFeedback({ kind: "success", message: editingId ? "Profil anak berhasil diperbarui." : "Profil anak berhasil ditambahkan." });
    resetForm();
    setModalOpen(false);
    setSaving(false);
    if (!editingId && returnToRegistration) {
      router.replace(returnToRegistration);
      router.refresh();
      return;
    }
    router.refresh();
  }

  async function handleUploadProof(reg: ParentRegistrationItem, file: File) {
    setBusyRegId(reg.id);
    setError(null);
    setMessage(null);

    let prepared: Awaited<ReturnType<typeof prepareProofFile>>;
    try {
      prepared = await prepareProofFile(file);
    } catch (prepErr) {
      setError(prepErr instanceof Error ? prepErr.message : "File bukti belum bisa diproses.");
      notifyActionFeedback({ kind: "error", message: prepErr instanceof Error ? prepErr.message : "File bukti belum bisa diproses." });
      setBusyRegId(null);
      return;
    }

    const supabase = createClient();
    const path = `${reg.community_id}/${reg.id}/${crypto.randomUUID()}.${prepared.ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("payment-proofs")
      .upload(path, prepared.file, {
        contentType: prepared.contentType,
        upsert: false,
      });

    if (uploadErr) {
      setError(uploadErr.message);
      notifyActionFeedback({ kind: "error", message: "Bukti pembayaran belum berhasil diunggah." });
      setBusyRegId(null);
      return;
    }

    const { error: rpcErr } = await supabase.rpc("attach_payment_proof", {
      p_registration_id: reg.id,
      p_path: path,
    });

    if (rpcErr) {
      await supabase.storage.from("payment-proofs").remove([path]);
      setError(rpcErr.message);
      notifyActionFeedback({ kind: "error", message: "Bukti terunggah, tetapi belum berhasil ditautkan ke pendaftaran." });
      setBusyRegId(null);
      return;
    }

    if (reg.payment_proof_path && reg.payment_proof_path !== path) {
      await supabase.storage.from("payment-proofs").remove([reg.payment_proof_path]);
    }

    setMessage("Bukti pembayaran berhasil diunggah.");
    notifyActionFeedback({ kind: "success", message: "Bukti pembayaran berhasil diunggah." });
    setBusyRegId(null);
    router.refresh();
  }

  async function handleCancelRegistration(reg: ParentRegistrationItem) {
    setBusyRegId(reg.id);
    setError(null);
    setMessage(null);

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

    setMessage("Pendaftaran dibatalkan.");
    notifyActionFeedback({ kind: "success", message: "Pendaftaran berhasil dibatalkan." });
    setBusyRegId(null);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      {message && (
        <p className="rounded-xl border border-[#c6dec8] bg-[#edf5eb] px-4 py-3 text-sm text-[#355f39] dark:border-[#2c4430] dark:bg-[#1a291e] dark:text-[#9bd598]">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-[#f0c7cf] bg-[#faedf0] px-4 py-3 text-sm text-[#9e384b] dark:border-[#5a2b35] dark:bg-[#2d161b] dark:text-[#f5a3b3]">
          {error}
        </p>
      )}

      <FormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
        title={editingId ? "Ubah Profil Anak" : "Tambah Profil Anak"}
        description="Lengkapi data anak, kontak darurat, dan catatan medis."
      >
        <form onSubmit={handleSaveChild} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
              Nama Lengkap Anak *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Bima Pratama"
              className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
              Tanggal Lahir *
            </label>
            <input
              type="date"
              required
              max={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
              Jenis Kelamin
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full rounded-xl border border-[#dcd8cf] bg-white px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
            >
              <option value="male">Laki-laki</option>
              <option value="female">Perempuan</option>
              <option value="undisclosed">Tidak disebutkan</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
              Nama Kontak Darurat
            </label>
            <input
              type="text"
              maxLength={120}
              value={emergencyName}
              onChange={(e) => setEmergencyName(e.target.value)}
              placeholder="Contoh: Ibu Sari"
              className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
              No. HP Kontak Darurat
            </label>
            <input
              type="tel"
              maxLength={32}
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              placeholder="08123456789"
              className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#4a5550] dark:text-[#c7d4cb]">
              Catatan Medis / Alergi / Riwayat Cedera
            </label>
            <input
              type="text"
              maxLength={500}
              value={medicalNotes}
              onChange={(e) => setMedicalNotes(e.target.value)}
              placeholder="Opsional, misal: alergi debu, asma ringan"
              className="w-full rounded-xl border border-[#dcd8cf] bg-transparent px-3 py-2 text-sm text-[#17211e] outline-none focus:border-[#17211e] dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:focus:border-[#e76245]"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#21452f] px-5 text-sm font-bold text-white hover:bg-[#2b5a3d] disabled:opacity-50 dark:bg-[#e76245] dark:hover:bg-[#d65337]"
            >
              {saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Tambah Anak"}
            </button>
          </div>
        </form>
      </FormModal>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#17211e] dark:text-[#edf2ee]">Daftar Profil Anak</h2>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#21452f] px-4 text-xs font-extrabold text-white transition hover:bg-[#2b5a3d] dark:bg-[#e76245] dark:hover:bg-[#d65337]"
          >
            + Tambah Profil Anak
          </button>
        </div>
        {initialChildren.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Belum ada profil anak. Tambahkan profil anak di atas sebelum mendaftar kelas atau trial.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {initialChildren.map((child) => (
              <div
                key={child.id}
                className="rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[#17211e] dark:text-[#edf2ee]">{child.full_name}</h3>
                    <p className="text-xs text-[#748078] dark:text-[#9aa89e]">Lahir: {child.birth_date}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(child)}
                    className="rounded-lg border border-[#dcd8cf] px-2.5 py-1 text-xs font-medium text-[#17211e] hover:bg-[#f4f2ec] dark:border-[#2e3d35] dark:text-[#edf2ee] dark:hover:bg-[#1e2a23]"
                  >
                    Ubah
                  </button>
                </div>
                <div className="mt-3 space-y-1 text-xs text-[#4a5550] dark:text-[#c7d4cb]">
                  <p>
                    Kontak darurat:{" "}
                    {child.health?.emergency_contact_name
                      ? `${child.health.emergency_contact_name} (${child.health.emergency_contact_phone || "-"})`
                      : "Belum diisi"}
                  </p>
                  <p>
                    Catatan medis: {child.health?.medical_notes || "Tidak ada catatan"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#17211e] dark:text-[#edf2ee]">Status Pendaftaran Kelas & Trial</h2>
        {registrations.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Belum ada pendaftaran kelas atau trial.
          </p>
        ) : (
          <div className="space-y-3">
            {registrations.map((reg) => {
              const badge = STATUS_LABELS[reg.status] ?? {
                label: reg.status,
                style: "bg-[#f1f2f0] text-[#6a736e] dark:bg-[#1e2a23] dark:text-[#9aa89e]",
              };
              const canUploadProof = reg.status === "pending_payment";
              const canCancel = ["pending_payment", "pending_verification", "waitlisted"].includes(
                reg.status
              );

              return (
                <div
                  key={reg.id}
                  className="rounded-2xl border border-[#e5e2db] bg-white p-4 dark:border-[#28352e] dark:bg-[#161f1b]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#17211e] dark:text-[#edf2ee]">{reg.child_name}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            reg.registration_type === "trial"
                              ? "bg-[#fff0e7] text-[#c75832] dark:bg-[#311f18] dark:text-[#f08b5c]"
                              : "bg-[#edf4fa] text-[#356389] dark:bg-[#1a2834] dark:text-[#7db3dd]"
                          }`}
                        >
                          {reg.registration_type === "trial" ? "Free Trial" : "Reguler"}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.style}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#748078] dark:text-[#9aa89e]">
                        {reg.community_name} — {reg.class_name}
                        {reg.registration_type === "regular" && reg.registration_fee > 0
                          ? ` • Biaya: Rp ${reg.registration_fee.toLocaleString("id-ID")}`
                          : ""}
                      </p>
                      {reg.rejected_reason && (
                        <p className="mt-1 text-xs text-[#9e384b] dark:text-[#f5a3b3]">
                          Alasan ditolak: {reg.rejected_reason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canUploadProof && (
                        <label className="cursor-pointer rounded-xl bg-[#17211e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2b3a35] dark:bg-[#e76245] dark:hover:bg-[#d65337]">
                          {busyRegId === reg.id ? "Mengunggah..." : "Unggah Bukti Bayar"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,application/pdf"
                            className="hidden"
                            disabled={busyRegId === reg.id}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) handleUploadProof(reg, file);
                            }}
                          />
                        </label>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          disabled={busyRegId === reg.id}
                          onClick={() => handleCancelRegistration(reg)}
                          className="rounded-xl border border-[#dcd8cf] px-3 py-1.5 text-xs font-medium text-[#4a5550] hover:bg-[#f4f2ec] disabled:opacity-50 dark:border-[#2e3d35] dark:text-[#c7d4cb] dark:hover:bg-[#1e2a23]"
                        >
                          Batalkan
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
