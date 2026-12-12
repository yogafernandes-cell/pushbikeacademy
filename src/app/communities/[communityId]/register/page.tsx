import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  ClassRegistrationForm,
  type ChildOption,
  type OpenClassOption,
} from "@/components/class-registration-form";
import { GuardianRiderRegistration } from "@/components/guardian-rider-registration";

export const metadata: Metadata = {
  title: "Daftar Kelas & Trial | Pushbike Academy Indonesia",
};

type PublicRegistrationCommunity = {
  id: string;
  name: string;
  classes: OpenClassOption[];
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
        .eq("id", communityId)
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

  const { data: riderRows, error: ridersError } = await supabase.rpc("get_public_registration_riders", {
    p_community_id: community.id,
  });
  if (ridersError) {
    return (
      <main className="community-theme flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
        <p role="alert" className="max-w-lg rounded-2xl border border-border bg-card p-6 text-sm">
          Data Rider komunitas belum dapat dimuat. Coba muat ulang halaman.
        </p>
      </main>
    );
  }

  const classes: OpenClassOption[] = (publicCommunity?.classes ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    schedule: c.schedule,
    location: c.location,
    registration_fee: Number(c.registration_fee ?? 0),
    min_age: c.min_age,
    max_age: c.max_age,
  }));

  const childrenList: ChildOption[] = (childrenRows ?? []).map((child) => ({
    id: child.id,
    full_name: child.full_name,
    birth_date: child.birth_date,
  }));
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

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <BackLink href="/children">Kembali ke Profil Anak & Pendaftaran</BackLink>
            <h1 className="mt-1 text-2xl font-bold text-[#17211e] dark:text-[#edf2ee]">
              Pendaftaran Rider — {community.name}
            </h1>
            <p className="text-sm text-[#748078] dark:text-[#9aa89e]">
              Hubungkan profil Rider ke komunitas, lalu pilih kelas atau Free Trial secara terpisah.
            </p>
          </div>
          <ThemeToggle />
        </div>

        <GuardianRiderRegistration
          canSelfRegister={community.public_registration_enabled}
          childProfiles={childProfiles}
          communityId={community.id}
          communityName={community.name}
          riders={riderRows ?? []}
          userId={userId}
        />

        {!community.public_registration_enabled ? (
          <p className="rounded-2xl border border-dashed border-[#dcd8cf] bg-white p-6 text-sm text-[#748078] dark:border-[#2e3d35] dark:bg-[#161f1b] dark:text-[#9aa89e]">
            Pendaftaran mandiri untuk komunitas ini sedang ditutup oleh admin.
          </p>
        ) : (
          <ClassRegistrationForm
            classes={classes}
            childrenList={childrenList}
            hasWhatsapp={hasWhatsapp}
            nextPath={registrationPath}
          />
        )}
      </div>
    </main>
  );
}
