import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { CommunityTrainingGuardianCheckin } from "@/components/community-training-guardian-checkin";
import { PageLoader } from "@/components/page-loader";
import { createClient } from "@/lib/supabase/server";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Check-in Latihan | Pushbike Academy Indonesia" };

type PageProps = {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ code?: string }>;
};

export default function CommunityTrainingCheckinPage(props: PageProps) {
  return (
    <Suspense fallback={<PageLoader label="Membuka absensi latihan…" />}>
      <CommunityTrainingCheckinContent {...props} />
    </Suspense>
  );
}

async function CommunityTrainingCheckinContent({ params, searchParams }: PageProps) {
  await connection();
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
  const code = query.code?.trim() ?? "";
  const safeCode = /^[a-f0-9]{64}$/i.test(code) ? code : "";
  if (!safeCode) {
    return <CheckinMessage message="QR latihan tidak valid. Minta Coach menampilkan QR yang baru." />;
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (!authData?.claims.sub) {
    const next = `/communities/${communityId}/training/check-in?code=${encodeURIComponent(safeCode)}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const { data, error } = await supabase.rpc("get_community_training_checkin_students", {
    p_checkin_code: safeCode,
  });
  const rows = (data ?? []) as {
    community_name: string;
    training_id: string;
    training_title: string;
    starts_at: string;
    student_id: string;
    student_name: string;
    expires_at: string;
    attendance_status: string | null;
  }[];
  const first = rows[0];

  if (error || !first) {
    return <CheckinMessage message="QR sudah berakhir atau tidak ada Rider tertaut yang mengonfirmasi Ikut untuk latihan ini." />;
  }

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-xl">
        <p className="community-section-label">Check-in latihan</p>
        <h1 className="mt-2 text-2xl font-black tracking-tight">Konfirmasi kehadiran Rider</h1>
        <section className="mt-5 rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">{first.community_name}</p>
          <h2 className="mt-1 text-lg font-bold">{first.training_title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "full",
              timeStyle: "short",
            }).format(new Date(first.starts_at))} WIB
          </p>
        </section>
        <p className="mt-5 text-sm leading-6 text-muted-foreground">
          Pilih Rider yang hadir. Check-in ini langsung tercatat ke daftar latihan.
        </p>
        <CommunityTrainingGuardianCheckin code={safeCode} riders={rows.map((row) => ({
          id: row.student_id,
          name: row.student_name,
          isCheckedIn: row.attendance_status === "present",
        }))} />
      </div>
    </main>
  );
}

function CheckinMessage({ message }: { message: string }) {
  return (
    <main className="community-theme flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <p className="max-w-md rounded-2xl border border-border bg-card p-5 text-center text-sm leading-6">{message}</p>
    </main>
  );
}
