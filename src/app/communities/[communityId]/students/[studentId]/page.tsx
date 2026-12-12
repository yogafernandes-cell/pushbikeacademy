import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageLoader } from "@/components/page-loader";
import { StudentProfileTabs } from "@/components/student-profile-tabs";
import { CommunityPageHeader } from "@/components/community-page-header";
import { requireCommunityAdmin } from "@/lib/communities/admin";

export const metadata = { title: "Profil Rider | Pushbike Academy Indonesia" };

export default function StudentProfilePage({
  params,
}: {
  params: Promise<{ communityId: string; studentId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat profil Rider…" />}>
      <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <StudentProfileContent params={params} />
        </div>
      </main>
    </Suspense>
  );
}

async function StudentProfileContent({
  params,
}: {
  params: Promise<{ communityId: string; studentId: string }>;
}) {
  const { communityId, studentId } = await params;
  const { supabase, community } = await requireCommunityAdmin(communityId);
  const { data: student } = await supabase
    .from("students")
    .select("id, name, nickname, birth_date, gender, plate_number, current_level_id, parent_user_id, is_active")
    .eq("community_id", communityId)
    .eq("id", studentId)
    .maybeSingle();

  if (!student) notFound();

  const [{ data: level }, guardianLinksResult] = await Promise.all([
    student.current_level_id
      ? supabase.from("levels").select("name").eq("community_id", communityId).eq("id", student.current_level_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("student_guardians").select("parent_user_id").eq("community_id", communityId).eq("student_id", student.id),
  ]);
  const linkedGuardianIds = guardianLinksResult.error
    ? student.parent_user_id ? [student.parent_user_id] : []
    : [...new Set((guardianLinksResult.data ?? []).map((link) => link.parent_user_id))];
  const { data: guardianProfiles } = linkedGuardianIds.length > 0
    ? await supabase.from("profiles").select("id, full_name").in("id", linkedGuardianIds)
    : { data: [] };
  const guardianNames = (guardianProfiles ?? []).map((profile) => profile.full_name).filter((name): name is string => Boolean(name));
  const birthDate = student.birth_date
    ? new Date(`${student.birth_date}T12:00:00`).toLocaleDateString("id-ID", { dateStyle: "long" })
    : "Belum diisi";
  const genderLabel = student.gender === "male"
    ? "Laki-laki"
    : student.gender === "female"
      ? "Perempuan"
      : student.gender === "other"
        ? "Lainnya"
        : "Belum diisi";

  return (
    <>
      <CommunityPageHeader
        communityId={communityId}
        communityName={community.name}
        section="Profil Rider"
        title={student.nickname ? `${student.name} (${student.nickname})` : student.name}
        description={student.is_active ? "Rider aktif" : "Rider nonaktif"}
        backHref={`/communities/${communityId}/students`}
        backLabel="Kembali ke daftar Rider"
      />

      <StudentProfileTabs activeTab="profile" communityId={communityId} studentId={student.id} />

      <section aria-label="Informasi Rider" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-bold">Informasi Rider</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <ProfileField label="Panggilan Rider" value={student.nickname || "Belum diisi"} />
          <ProfileField label="Tanggal lahir" value={birthDate} />
          <ProfileField label="Jenis kelamin" value={genderLabel} />
          <ProfileField label="Nomor plat" value={student.plate_number || "Belum diisi"} />
          <ProfileField label="Level saat ini" value={level?.name || "Belum ditentukan"} />
          <ProfileField label="Wali tertaut" value={guardianNames.length > 0 ? guardianNames.join(", ") : linkedGuardianIds.length > 0 ? "Akun tertaut" : "Belum ditautkan"} />
        </dl>
      </section>
    </>
  );
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/60 p-4">
      <dt className="text-xs font-bold text-foreground/75">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>
  );
}
