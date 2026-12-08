"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { getGoogleInvitationRedirect, sendMemberActivationLink } from "@/lib/communities/member-activation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type ProvisionCommunityResult =
  | { ok: true; communityId: string; message: string }
  | { ok: false; message: string };

export async function createPlatformCommunity(formData: FormData): Promise<ProvisionCommunityResult> {
  const name = String(formData.get("name") ?? "").trim();
  const slug = slugify(String(formData.get("slug") ?? "").trim());
  const adminEmail = String(formData.get("adminEmail") ?? "").trim().toLowerCase();

  if (name.length < 1 || name.length > 100 || !isValidSlug(slug) || !isEmail(adminEmail)) {
    return { ok: false, message: "Isi nama klub, alamat klub, dan email admin yang valid." };
  }

  const { supabase } = await requirePlatformAdmin();
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { ok: false, message: "Undangan belum aktif. Periksa konfigurasi email dan SUPABASE_SERVICE_ROLE_KEY di server." };
  }
  const redirectTo = await getGoogleInvitationRedirect("/dashboard");
  if (!redirectTo) return { ok: false, message: "Alamat aplikasi belum terbaca. Periksa NEXT_PUBLIC_SITE_URL." };

  const provision = () => supabase.rpc("create_platform_community", {
    p_name: name,
    p_slug: slug,
    p_admin_email: adminEmail,
  });

  const firstAttempt = await provision();
  if (!firstAttempt.error && firstAttempt.data) {
    const inviteSent = await sendMemberActivationLink(adminEmail, firstAttempt.data, "admin");
    revalidatePath("/platform/communities");
    return {
      ok: true,
      communityId: firstAttempt.data,
      message: inviteSent
        ? "Klub dibuat dan admin sudah ditambahkan. Email aktivasi terkirim; admin masuk dengan Google memakai alamat yang sama."
        : "Klub dibuat dan admin sudah ditambahkan, tetapi email aktivasi belum terkirim. Admin tetap dapat masuk dengan Google memakai alamat yang sama.",
    };
  }

  if (firstAttempt.error?.code !== "P0002") {
    console.error("Platform community provisioning RPC failed", { code: firstAttempt.error?.code ?? "unknown" });
    return { ok: false, message: messageForProvisionError(firstAttempt.error?.code) };
  }

  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(adminEmail, {
    redirectTo,
  });
  if (inviteError || !inviteData.user) {
    return { ok: false, message: "Undangan email admin belum terkirim. Periksa alamat email dan pengaturan email Supabase." };
  }

  const secondAttempt = await provision();
  if (secondAttempt.error || !secondAttempt.data) {
    console.error("Platform community provisioning retry failed", { code: secondAttempt.error?.code ?? "unknown" });
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return { ok: false, message: messageForProvisionError(secondAttempt.error?.code) };
  }

  revalidatePath("/platform/communities");
  return {
    ok: true,
    communityId: secondAttempt.data,
    message: "Klub dibuat. Email undangan admin sudah dikirim; setelah mengonfirmasi undangan, admin masuk dengan Google memakai alamat yang sama.",
  };
}

function messageForProvisionError(code?: string) {
  if (code === "23505") return "Alamat klub sudah dipakai. Coba alamat lain.";
  if (code === "22023") return "Data klub atau email admin tidak valid. Periksa kembali isian.";
  if (code === "42501") return "Hanya Super Admin yang dapat menambahkan klub.";
  if (code === "PGRST202" || code === "42883") {
    return "Fitur tambah klub belum tersedia di database Supabase. Terapkan migration 20261207100000_platform_admin_community_provisioning.sql, lalu coba lagi.";
  }
  return "Klub belum berhasil dibuat. Periksa data lalu coba lagi.";
}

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

function isValidSlug(value: string) {
  return value.length >= 3 && value.length <= 50 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

function isEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
