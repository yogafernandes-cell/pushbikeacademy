import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { GuardianAttendanceCheckin, type CheckinRider } from "@/components/guardian-attendance-checkin";

export const metadata: Metadata = { title: "Absensi Rider | Pushbike Academy Indonesia" };

export default function GuardianCheckinPage(props: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  return (
    <Suspense fallback={<main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground">Membuka halaman absensi…</main>}>
      <GuardianCheckinContent {...props} />
    </Suspense>
  );
}

async function GuardianCheckinContent({
  params,
  searchParams,
}: {
  params: Promise<{ communityId: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  await connection();
  const [{ communityId }, query] = await Promise.all([params, searchParams]);
  const code = query.code?.trim() ?? "";
  const safeCode = /^[a-f0-9]{64}$/i.test(code) ? code : "";
  if (!safeCode) return <CheckinError message="QR absensi tidak valid. Scan kembali QR dari Coach." />;

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  if (!authData?.claims.sub) {
    const next = `/communities/${communityId}/check-in?code=${encodeURIComponent(safeCode)}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const { data, error } = await supabase.rpc("get_attendance_checkin_students", { p_checkin_code: safeCode });
  const checkinRows = (data ?? []) as { community_name: string; class_name: string; session_date: string; student_id: string; student_name: string }[];
  const riders: CheckinRider[] = checkinRows.map((row) => ({ id: row.student_id, name: row.student_name }));
  const session = checkinRows[0];

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-xl">
        <p className="community-section-label">Absensi latihan</p>
        <h1 className="mt-2 text-3xl font-bold">Konfirmasi kehadiran</h1>
        {error || !session ? (
          <CheckinError message="QR sudah kedaluwarsa atau tidak ada Rider tertaut yang terdaftar di kelas ini. Minta Coach memeriksa QR dan pendaftaran kelas." />
        ) : (
          <>
            <section className="mt-5 rounded-2xl border border-border bg-card p-5">
              <p className="text-sm text-muted-foreground">{session.community_name}</p>
              <h2 className="mt-1 text-xl font-semibold">{session.class_name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{formatDate(session.session_date)}</p>
            </section>
            <p className="mt-6 text-sm leading-6 text-muted-foreground">Pilih Rider yang hadir. Kehadiran hanya bisa dicatat untuk anak yang tertaut ke akun wali ini dan terdaftar di kelas tersebut.</p>
            <GuardianAttendanceCheckin code={safeCode} riders={riders} />
          </>
        )}
      </div>
    </main>
  );
}

function CheckinError({ message }: { message: string }) {
  return (
    <main className="community-theme flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center">
        <h1 className="text-xl font-bold">Absensi belum bisa dibuka</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{message}</p>
      </div>
    </main>
  );
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
  });
}
