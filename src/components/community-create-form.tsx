"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
}

export function CommunityCreateForm({ canCreateTrial = true }: { canCreateTrial?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  function handleNameChange(value: string) {
    setName(value);
    if (!slugEdited) setSlug(slugify(value));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("create_community", {
        p_name: name.trim(),
        p_slug: slug.trim(),
      });

      if (error || !data) {
        setErrorMessage(error?.code === "23514" && error.message.includes("satu kali trial")
          ? "Akun ini sudah menggunakan satu kali trial komunitas. Hubungi Super Admin untuk opsi membuat komunitas berbayar."
          : error?.code === "23505"
            ? "Alamat komunitas sudah dipakai. Coba alamat lain."
            : "Komunitas belum berhasil dibuat. Periksa nama dan alamat komunitas.");
        return;
      }

      router.push(`/communities/${data}`);
      router.refresh();
    } catch {
      setErrorMessage("Koneksi belum siap. Periksa pengaturan Supabase, lalu coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!canCreateTrial) {
    return (
      <div className="mt-7 rounded-2xl border border-[#e9ede6] bg-[#f6f7f1] p-5 text-sm leading-6 text-[#34413b] dark:border-[#28352e] dark:bg-[#1b2420] dark:text-[#d3dfd6]">
        <h2 className="font-bold">Trial gratis sudah digunakan</h2>
        <p className="mt-2">Satu akun mendapat satu trial gratis untuk satu komunitas. Hubungi Super Admin untuk opsi membuat komunitas berbayar.</p>
      </div>
    );
  }

  return (
    <form className="mt-7 space-y-4 sm:mt-8 sm:space-y-5" onSubmit={handleSubmit}>
      <label className="block space-y-2 text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]">
        Nama komunitas
        <input
          className="h-12 w-full rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-4 text-base font-normal text-[#17211e] outline-none transition placeholder:text-[#9aa39b] focus-visible:border-[#e76245] focus-visible:ring-2 focus-visible:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] dark:text-[#edf2ee] dark:placeholder:text-[#66776c]"
          maxLength={100}
          minLength={1}
          onChange={(event) => handleNameChange(event.target.value)}
          placeholder="Contoh: Pushbike Bandung"
          required
          value={name}
        />
      </label>

      <label className="block space-y-2 text-sm font-semibold text-[#34413b] dark:text-[#d3dfd6]">
        Alamat komunitas
        <div className="flex h-12 items-center rounded-xl border border-[#d9ded8] bg-[#fbfaf7] px-3 transition focus-within:border-[#e76245] focus-within:ring-2 focus-within:ring-[#e76245]/25 dark:border-[#2e3d35] dark:bg-[#0f1512] sm:px-4">
          <span className="shrink-0 text-sm font-normal text-[#89928b] dark:text-[#9aa89e]">/komunitas/</span>
          <input
            autoCapitalize="none"
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent pl-1 text-base font-normal text-[#17211e] outline-none placeholder:text-[#9aa39b] dark:text-[#edf2ee] dark:placeholder:text-[#66776c]"
            maxLength={50}
            minLength={3}
            onChange={(event) => {
              setSlugEdited(true);
              setSlug(slugify(event.target.value));
            }}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="pushbike-bandung"
            required
            value={slug}
          />
        </div>
        <span className="block text-xs font-normal text-[#89928b] dark:text-[#9aa89e]">
          Gunakan huruf kecil, angka, atau tanda hubung.
        </span>
      </label>

      <p className="rounded-xl border border-[#e9ede6] bg-[#f6f7f1] px-4 py-3 text-sm leading-6 text-[#64716b] dark:border-[#28352e] dark:bg-[#1b2420] dark:text-[#9aa89e]">
        Akun Anda mendapat satu trial gratis 30 hari untuk satu komunitas dan menjadi admin komunitas tersebut.
      </p>

      {errorMessage && (
        <p aria-live="polite" className="rounded-xl border border-[#f2c7bb] bg-[#fff0e7] px-4 py-3 text-sm text-[#a74330] dark:border-[#5a2b20] dark:bg-[#2d1814] dark:text-[#f8a998]">
          {errorMessage}
        </p>
      )}

      <button
        className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#e76245] px-5 font-bold text-white shadow-[0_10px_24px_-14px_#bd4934] transition hover:bg-[#d65337] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Membuat komunitas…" : "Buat komunitas"}
      </button>
    </form>
  );
}
