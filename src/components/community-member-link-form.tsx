"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { addCoachToCommunity } from "@/app/actions/community-members";
import { createClient } from "@/lib/supabase/client";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

type CommunityRole = "coach" | "parent";

type CommunityMemberLinkFormProps = {
  communityId: string;
  communityName: string;
  role: CommunityRole;
  canWrite: boolean;
};

export function CommunityMemberLinkForm({ communityId, communityName, role, canWrite }: CommunityMemberLinkFormProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState("");
  const [originCommunityName, setOriginCommunityName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const isCoach = role === "coach";
  const title = isCoach ? "Tambahkan coach" : "Tautkan akun orang tua";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      if (isCoach) {
        const formData = new FormData(event.currentTarget);
        formData.set("communityId", communityId);
        const result = await addCoachToCommunity(formData);
        if (!result.ok) {
          setErrorMessage(result.message);
          notifyActionFeedback({ kind: "error", message: result.message });
          return;
        }

        setEmail("");
        setFullName("");
        setGender("");
        setOriginCommunityName("");
        const message = result.status === "invited"
          ? "Undangan terkirim. Minta coach mengonfirmasi email lalu masuk dengan Google memakai alamat yang diundang."
          : result.status === "resent"
            ? "Tautan aktivasi baru terkirim. Minta coach mengonfirmasi email lalu masuk dengan Google memakai alamat yang diundang."
          : "Akun coach yang sudah terdaftar berhasil ditautkan.";
        setSuccessMessage(message);
        notifyActionFeedback({ kind: "success", message });
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase.rpc("link_community_member", {
        p_community_id: communityId,
        p_email: email.trim(),
        p_role: role,
      });

      if (error || !data) {
        setErrorMessage(error?.code === "P0002"
          ? "Akun belum ditemukan. Minta pengguna masuk dengan Google terlebih dahulu, lalu tautkan lagi."
          : "Akun orang tua belum berhasil ditautkan. Coba lagi.");
        notifyActionFeedback({ kind: "error", message: error?.code === "P0002"
          ? "Akun belum ditemukan. Minta pengguna masuk dengan Google terlebih dahulu, lalu tautkan lagi."
          : "Akun orang tua belum berhasil ditautkan. Coba lagi." });
        return;
      }

      setEmail("");
      setSuccessMessage("Akun orang tua berhasil ditautkan.");
      notifyActionFeedback({ kind: "success", message: "Akun orang tua berhasil ditautkan." });
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
    <button className="min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground pba-uiverse-btn pba-uiverse-btn-sm" onClick={() => setCreateOpen(true)} type="button">
      {isCoach ? "Tambah coach" : "Tautkan akun wali"}
    </button>
    <FormModal open={createOpen} onClose={() => setCreateOpen(false)} title={title} description={isCoach ? "Undang coach atau tautkan akun yang sudah terdaftar." : "Tautkan akun wali yang sudah terdaftar ke komunitas ini."}>
    <form className="p-1" onSubmit={handleSubmit}>
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {isCoach
            ? `Coach akan ditambahkan ke ${communityName}. Isi komunitas asal jika coach berasal dari komunitas lain. Akun yang sudah ada akan ditautkan; jika belum, kami kirim undangan. Coach masuk dengan Google memakai alamat email yang diundang.`
            : "Wali harus masuk dengan Google terlebih dahulu agar akunnya dapat ditautkan. Untuk mengundang wali baru ke Rider, gunakan formulir pada data Rider."}
        </p>
      </div>

      {isCoach && (
        <label className="mt-4 block space-y-2 text-sm font-medium">
          Nama lengkap coach
          <input
            autoComplete="name"
            className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            disabled={!canWrite || isSubmitting}
            maxLength={120}
            minLength={2}
            name="fullName"
            onChange={(event) => setFullName(event.target.value)}
            required
            value={fullName}
          />
        </label>
      )}

      {isCoach && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block space-y-2 text-sm font-medium">
            Gender coach (opsional)
            <select
              className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              disabled={!canWrite || isSubmitting}
              name="gender"
              onChange={(event) => setGender(event.target.value)}
              value={gender}
            >
              <option value="">Belum diisi</option>
              <option value="male">Laki-laki</option>
              <option value="female">Perempuan</option>
              <option value="other">Lainnya</option>
              <option value="undisclosed">Tidak ingin menyebutkan</option>
            </select>
          </label>

          <label className="block space-y-2 text-sm font-medium">
            Komunitas asal (opsional)
            <input
              className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              disabled={!canWrite || isSubmitting}
              maxLength={120}
              name="originCommunityName"
              onChange={(event) => setOriginCommunityName(event.target.value)}
              placeholder="Contoh: komunitas asal coach"
              value={originCommunityName}
            />
          </label>
        </div>
      )}

      <label className="mt-4 block space-y-2 text-sm font-medium">
        {isCoach ? "Email coach" : "Email akun orang tua"}
        <input
          autoComplete="email"
          className="h-11 w-full rounded-xl border border-input bg-background px-4 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
          disabled={!canWrite || isSubmitting}
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </label>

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

      <button
        className="mt-4 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
        disabled={!canWrite || isSubmitting}
        type="submit"
      >
        {isSubmitting ? (isCoach ? "Memproses…" : "Menautkan…") : (isCoach ? "Tambahkan coach" : "Tautkan akun")}
      </button>
    </form>
    </FormModal>
    </>
  );
}
