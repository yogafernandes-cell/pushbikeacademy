import { PageLoader } from "@/components/page-loader";
import { BackLink } from "@/components/back-link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSafeNextPath } from "@/lib/auth/redirect";
import {
  ChildrenManager,
  type ChildWithHealth,
  type ParentRegistrationItem,
} from "@/components/children-manager";
import { GuardianClinicHub } from "@/components/guardian-clinic-hub";
import { GuardianRaceResults } from "@/components/guardian-race-results";

export const metadata: Metadata = {
  title: "Profil Anak & Pendaftaran | Pushbike Academy Indonesia",
};

export default function ChildrenPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader label="Memuat profil anak…" />}
    >
      <ChildrenContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ChildrenContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const supabase = await createClient();
  const [{ data: authData }, params] = await Promise.all([
    supabase.auth.getClaims(),
    searchParams,
  ]);
  const userId = authData?.claims.sub;
  const requestedNextPath = getSafeNextPath(params.next, "");
  const returnToRegistration = /^\/communities\/[^/]+\/register$/.test(requestedNextPath)
    ? requestedNextPath
    : null;
  if (!userId) {
    const nextQuery = returnToRegistration ? "?next=" + encodeURIComponent(returnToRegistration) : "";
    redirect("/login" + nextQuery);
  }

  const [{ data: childrenRows }, { data: regRows }, { data: parentCommunities }] =
    await Promise.all([
      supabase
        .from("children")
        .select("id, full_name, birth_date, gender, child_health_info(emergency_contact_name, emergency_contact_phone, medical_notes)")
        .eq("owner_user_id", userId)
        .is("archived_at", null)
        .order("created_at", { ascending: true }),
      supabase
        .from("registrations")
        .select("id, community_id, registration_type, status, payment_proof_path, rejected_reason, created_at, communities(name), classes(name, registration_fee), children(full_name)")
        .eq("registered_by", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("student_guardians")
        .select("student_id, students(community_id, communities(name))")
        .eq("parent_user_id", userId),
    ]);

  const initialChildren: ChildWithHealth[] = (childrenRows ?? []).map((row) => {
    const healthRaw = Array.isArray(row.child_health_info)
      ? row.child_health_info[0]
      : row.child_health_info;
    return {
      id: row.id,
      full_name: row.full_name,
      birth_date: row.birth_date,
      gender: row.gender,
      health: healthRaw ?? null,
    };
  });

  const registrations: ParentRegistrationItem[] = (regRows ?? []).map((row) => {
    const comm = Array.isArray(row.communities) ? row.communities[0] : row.communities;
    const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
    const ch = Array.isArray(row.children) ? row.children[0] : row.children;
    return {
      id: row.id,
      community_id: row.community_id,
      community_name: comm?.name ?? "Komunitas",
      class_name: cls?.name ?? "Kelas",
      child_name: ch?.full_name ?? "Anak",
      registration_type: (row.registration_type as "regular" | "trial") ?? "regular",
      status: row.status,
      registration_fee: Number(cls?.registration_fee ?? 0),
      payment_proof_path: row.payment_proof_path,
      rejected_reason: row.rejected_reason,
      created_at: row.created_at,
    };
  });

  const guardianChildren: { id: string; full_name: string }[] = (initialChildren ?? []).map((c) => ({
    id: c.id,
    full_name: c.full_name,
  }));

  const communityMap = new Map<string, string>();
  (parentCommunities ?? []).forEach((pc) => {
    const stu = Array.isArray(pc.students) ? pc.students[0] : pc.students;
    const comm = Array.isArray(stu?.communities) ? stu.communities[0] : stu?.communities;
    if (stu?.community_id && comm?.name) {
      communityMap.set(stu.community_id, comm.name);
    }
  });
  const guardianCommunityId = communityMap.keys().next().value ?? null;

  return (
    <main className="community-theme min-h-screen bg-background px-3 py-2 text-foreground sm:px-6 sm:py-5">
      <div className="mx-auto max-w-5xl space-y-4 pb-6">
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#eee8de] bg-white px-4 py-3.5 shadow-sm dark:border-border dark:bg-card sm:px-5">
          <div>
            <BackLink href={guardianCommunityId ? "/dashboard" : (returnToRegistration ?? "/dashboard")}>
              {guardianCommunityId || !returnToRegistration ? "Kembali ke dashboard" : "Kembali ke pendaftaran komunitas"}
            </BackLink>
            <h1 className="mt-1 text-xl font-bold text-[#17211e] dark:text-[#edf2ee] sm:text-2xl">
              Profil Anak & Pendaftaran
            </h1>
            <p className="text-xs text-[#748078] dark:text-[#9aa89e] sm:text-sm">
              Atur data anak, kontak darurat, catatan medis, dan status pendaftaran kelas atau trial.
            </p>
          </div>
          <ThemeToggle />
        </div>

        <ChildrenManager
          userId={userId}
          initialChildren={initialChildren}
          registrations={registrations}
          returnToRegistration={returnToRegistration}
        />
        <GuardianClinicHub
          childProfiles={initialChildren.map(({ id, full_name }) => ({ id, full_name }))}
        />
        {guardianCommunityId && guardianChildren.length > 0 && (
          <GuardianRaceResults
            communityId={guardianCommunityId}
            userId={userId}
            childOptions={guardianChildren}
          />
        )}
      </div>
    </main>
  );
}
