import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  GuardianRiderRegistration,
  type GuardianCommunityRegistration,
  type OpenClassOption,
} from "@/components/guardian-rider-registration";

export const metadata: Metadata = {
  title: "Daftar Rider | Pushbike Academy Indonesia",
};

type PublicRegistrationCommunity = {
  id: string;
  name: string;
  classes?: OpenClassOption[];
};

export default function CommunityRegisterPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat halaman pendaftaran…" />}
    >
      <CommunityRegisterContent params={params} />
    </Suspense>
  );
}

async function CommunityRegisterContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  await connection();
  const { communityId } = await params;
  const registrationPath = "/communities/" + encodeURIComponent(communityId) + "/register";
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) {
    redirect("/register?next=" + encodeURIComponent(registrationPath));
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(communityId);
  const [
    { data: publicCommunityRows, error: publicCommunityError },
    { data: memberCommunity },
    { data: profile },
    { data: childrenRows, error: childrenError },
  ] =
    await Promise.all([
      supabase.rpc("get_public_community", { p_slug: communityId }),
      supabase
        .from("communities")
        .select("id, name, public_registration_enabled")
        .eq(isUuid ? "id" : "slug", communityId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("phone")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("children")
        .select("id, full_name, birth_date, gender, photo_path")
        .eq("owner_user_id", userId)
        .is("archived_at", null)
        .order("full_name"),
    ]);

  if (publicCommunityError) {
    return (
      <main className="community-theme flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
        <p role="alert" className="max-w-lg rounded-2xl border border-border bg-card p-6 text-sm">
          Informasi pendaftaran belum dapat dimuat. Coba muat ulang halaman atau hubungi admin komunitas.
        </p>
      </main>
    );
  }

  const publicCommunity = publicCommunityRows?.[0] as PublicRegistrationCommunity | undefined;
  const community = memberCommunity ?? (publicCommunity
    ? { id: publicCommunity.id, name: publicCommunity.name, public_registration_enabled: true }
    : null);
  if (!community) notFound();

  if (childrenError) {
    return (
      <main className="community-theme flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
        <p role="alert" className="max-w-lg rounded-2xl border border-border bg-card p-6 text-sm">
          Profil anak belum dapat dimuat. Coba muat ulang halaman.
        </p>
      </main>
    );
  }

  const [
    { data: riderRows, error: ridersError },
    { data: openClassRows },
    { data: registrationRows },
    { data: paymentInfo },
  ] = await Promise.all([
    supabase.rpc("get_public_registration_riders", {
      p_community_id: community.id,
    }),
    supabase.rpc("get_public_registration_classes", {
      p_community_id: community.id,
    }),
    supabase
      .from("registrations")
      .select("id, class_id, child_id, registration_type, status, payment_proof_path, rejected_reason, created_at")
      .eq("community_id", community.id)
      .eq("registered_by", userId)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_public_community_payment_info", {
      p_community_id: community.id,
    }),
  ]);
  if (ridersError) {
    return (
      <main className="community-theme flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
        <p role="alert" className="max-w-lg rounded-2xl border border-border bg-card p-6 text-sm">
          Data Rider komunitas belum dapat dimuat. Coba muat ulang halaman.
        </p>
      </main>
    );
  }

  const childProfiles = (childrenRows ?? []).map((child) => ({
    id: child.id,
    full_name: child.full_name,
    birth_date: child.birth_date,
    gender: child.gender,
    photo_path: child.photo_path,
  }));
  const hasWhatsapp = Boolean(profile?.phone && profile.phone.trim().length > 0);
  if (!hasWhatsapp) {
    redirect(`/complete-profile?next=${encodeURIComponent(`/communities/${communityId}/register`)}`);
  }

  const rawOpenClasses = (openClassRows && openClassRows.length > 0
    ? openClassRows
    : (publicCommunity?.classes ?? [])) as OpenClassOption[];
  const openClasses: OpenClassOption[] = rawOpenClasses.map((c) => ({
    id: c.id,
    name: c.name,
    schedule: c.schedule,
    location: c.location,
    registration_fee: Number(c.registration_fee ?? 0),
    min_age: c.min_age,
    max_age: c.max_age,
  }));

  const classById = new Map(openClasses.map((c) => [c.id, c]));
  const childById = new Map(childProfiles.map((ch) => [ch.id, ch]));
  const registrations: GuardianCommunityRegistration[] = (registrationRows ?? []).map((row) => {
    const cls = classById.get(row.class_id);
    const child = childById.get(row.child_id);
    return {
      id: row.id,
      child_name: child?.full_name ?? "Anak",
      class_name: cls?.name ?? "Kelas",
      registration_type: (row.registration_type as "regular" | "trial") ?? "regular",
      status: row.status,
      registration_fee: cls?.registration_fee ?? 0,
      payment_proof_path: row.payment_proof_path,
      rejected_reason: row.rejected_reason,
      created_at: row.created_at,
    };
  });

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <BackLink href={`/children?next=${encodeURIComponent(registrationPath)}`}>
              Kelola profil anak
            </BackLink>
            <h1 className="mt-1 text-2xl font-bold text-[#17211e] dark:text-[#edf2ee]">
              Pendaftaran Rider — {community.name}
            </h1>
            <p className="text-sm text-[#748078] dark:text-[#9aa89e]">
              Pilih jenis pendaftaran (Member / Free Trial), kelas, dan lengkapi data Rider.
            </p>
          </div>
          <ThemeToggle />
        </div>

        <GuardianRiderRegistration
          canSelfRegister={community.public_registration_enabled}
          childProfiles={childProfiles}
          communityId={community.id}
          communityName={community.name}
          openClasses={openClasses}
          paymentInfo={typeof paymentInfo === "string" ? paymentInfo : null}
          registrations={registrations}
          riders={riderRows ?? []}
          userId={userId}
        />

        {!community.public_registration_enabled && (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Pendaftaran Rider mandiri untuk komunitas ini sedang ditutup oleh admin.
          </p>
        )}
      </div>
    </main>
  );
}
