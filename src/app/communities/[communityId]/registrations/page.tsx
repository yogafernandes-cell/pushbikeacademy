import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Suspense } from "react";
import { CommunityPageHeader } from "@/components/community-page-header";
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

  const [{ data: regRows, error: regError }, { data: applicantRows }] = await Promise.all([
    supabase
      .from("registrations")
      .select(
        "id, registered_by, registration_type, status, payment_proof_path, rejected_reason, created_at, classes(name), children(full_name)"
      )
      .eq("community_id", communityId)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_registration_applicant_profiles", {
      p_community_id: communityId,
    }),
  ]);

  const applicantById = new Map<string, { full_name: string | null; phone: string | null }>();
  for (const row of (applicantRows ?? []) as { user_id: string; full_name: string | null; phone: string | null }[]) {
    applicantById.set(row.user_id, { full_name: row.full_name, phone: row.phone });
  }

  const proofPaths = (regRows ?? [])
    .map((row) => row.payment_proof_path)
    .filter((p): p is string => Boolean(p));
  const signedProofUrlByPath = new Map<string, string>();
  if (proofPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("payment-proofs")
      .createSignedUrls(proofPaths, 60 * 30);
    for (const entry of signedUrls ?? []) {
      if (entry.path && entry.signedUrl) {
        signedProofUrlByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  const registrations: AdminRegistrationItem[] = (regRows ?? []).map((row) => {
    const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
    const ch = Array.isArray(row.children) ? row.children[0] : row.children;
    const applicant = row.registered_by ? applicantById.get(row.registered_by) : undefined;
    return {
      id: row.id,
      child_name: ch?.full_name ?? "Anak",
      parent_name: applicant?.full_name?.trim() || "Wali",
      parent_phone: applicant?.phone?.trim() || "",
      class_name: cls?.name ?? "Kelas",
      registration_type: (row.registration_type as "regular" | "trial") ?? "regular",
      status: row.status,
      payment_proof_path: row.payment_proof_path,
      payment_proof_url: row.payment_proof_path
        ? (signedProofUrlByPath.get(row.payment_proof_path) ?? null)
        : null,
      rejected_reason: row.rejected_reason,
      created_at: row.created_at,
    };
  });

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl space-y-4 pb-4">
        <CommunityPageHeader
          communityId={communityId}
          communityName={community.name}
          section="Anggota komunitas"
          title="Pendaftaran Masuk"
          description="Verifikasi pendaftaran reguler dan Free Trial dari orang tua."
          action={<Link className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#f4c66d] px-3 text-xs font-extrabold text-[#352711] transition hover:bg-[#ffda8c]" href={`/communities/${communityId}/register`}><ExternalLink aria-hidden="true" size={14} />Lihat Halaman Daftar</Link>}
          stickyBrand
        />

        {regError && (
          <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data pendaftaran masuk belum dapat dimuat. Coba muat ulang halaman.
          </p>
        )}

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
