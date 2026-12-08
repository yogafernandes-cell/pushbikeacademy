import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireCommunityAdmin } from "@/lib/communities/admin";
import { isCommunityOwner } from "@/lib/communities/owner";
import {
  RegistrationAdminManager,
  type AdminRegistrationItem,
} from "@/components/registration-admin-manager";

export const metadata: Metadata = {
  title: "Pendaftaran Masuk | Pushbike Academy Indonesia",
};

export default function CommunityRegistrationsPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat pendaftaran masuk…" />}
    >
      <CommunityRegistrationsContent params={params} />
    </Suspense>
  );
}

async function CommunityRegistrationsContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, userId, canWrite } = await requireCommunityAdmin(communityId);
  const isOwner = await isCommunityOwner(supabase, communityId, userId);

  const { data: regRows } = await supabase
    .from("registrations")
    .select(
      "id, registration_type, status, payment_proof_path, rejected_reason, created_at, classes(name), children(full_name), profiles!registrations_registered_by_fkey(full_name, phone)"
    )
    .eq("community_id", communityId)
    .order("created_at", { ascending: false });

  const registrations: AdminRegistrationItem[] = (regRows ?? []).map((row) => {
    const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
    const ch = Array.isArray(row.children) ? row.children[0] : row.children;
    const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      child_name: ch?.full_name ?? "Anak",
      parent_name: prof?.full_name ?? "Wali",
      parent_phone: prof?.phone ?? "",
      class_name: cls?.name ?? "Kelas",
      registration_type: (row.registration_type as "regular" | "trial") ?? "regular",
      status: row.status,
      payment_proof_path: row.payment_proof_path,
      rejected_reason: row.rejected_reason,
      created_at: row.created_at,
    };
  });

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke {community.name}</BackLink>
            <h1 className="mt-1 text-2xl font-bold text-[#17211e] dark:text-[#edf2ee]">
              Pendaftaran Masuk
            </h1>
            <p className="text-sm text-[#748078] dark:text-[#9aa89e]">
              Verifikasi pendaftaran reguler dan Free Trial dari orang tua.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/communities/${communityId}/register`}
              className="rounded-xl border border-[#dcd8cf] bg-white px-4 py-2 text-xs font-medium text-[#17211e] hover:bg-[#f4f2ec] dark:border-[#28352e] dark:bg-[#161f1b] dark:text-[#edf2ee] dark:hover:bg-[#1e2a23]"
            >
              Lihat Halaman Daftar
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <RegistrationAdminManager
          canWrite={canWrite}
          communityId={communityId}
          communityName={community.name}
          isOwner={isOwner}
          publicRegistrationApprovedAt={community.approved_at}
          publicRegistrationEnabled={Boolean(community.public_registration_enabled)}
          publicRegistrationRejectedAt={community.public_registration_rejected_at}
          publicRegistrationRequestedAt={community.public_registration_requested_at}
          registrations={registrations}
        />
      </div>
    </main>
  );
}
