import { BackLink } from "@/components/back-link";
import { PageLoader } from "@/components/page-loader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { InvoiceManager, type InvoiceRecord, type InvoiceStatus, type InvoiceStudentOption, type InvoiceClassOption } from "@/components/invoice-manager";
import { requireCommunityBillingAccess } from "@/lib/communities/billing";
import { getGuardianStudentIds } from "@/lib/communities/guardians";

export const metadata: Metadata = {
  title: "Iuran | Pushbike Academy Indonesia",
};

export default function BillingPage({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat tagihan…" />}>
      <BillingContent params={params} />
    </Suspense>
  );
}

async function BillingContent({
  params,
}: {
  params: Promise<{ communityId: string }>;
}) {
  const { communityId } = await params;
  const { supabase, community, userId, isAdmin, canWrite } = await requireCommunityBillingAccess(communityId);
  const parentStudentLinks = isAdmin
    ? { studentIds: [] as string[], error: null }
    : await getGuardianStudentIds(supabase, communityId, userId);
  const parentStudentIds = parentStudentLinks.studentIds;
  let invoiceQuery = supabase
    .from("invoices")
    .select("id, student_id, title, amount, due_date, status, paid_at, proof_path, created_at")
    .eq("community_id", communityId)
    .order("created_at", { ascending: false });
  if (!isAdmin && parentStudentIds.length > 0) {
    invoiceQuery = invoiceQuery.in("student_id", parentStudentIds);
  }
  const { data: invoiceRows, error: invoicesError } = !isAdmin && parentStudentIds.length === 0
    ? { data: [], error: parentStudentLinks.error }
    : await invoiceQuery;

  const invoiceStudentIds = [...new Set(invoiceRows?.map((invoice) => invoice.student_id) ?? [])];
  const [
    { data: invoiceStudents, error: invoiceStudentsError },
    { data: invoiceGuardianRows, error: invoiceGuardiansError },
    { data: activeStudents, error: activeStudentsError },
    { data: classRows, error: classesError },
  ] = await Promise.all([
    invoiceStudentIds.length > 0
      ? supabase
        .from("students")
        .select("id, name, is_active, parent_user_id")
        .eq("community_id", communityId)
        .in("id", invoiceStudentIds)
      : Promise.resolve({ data: [], error: null }),
    isAdmin && invoiceStudentIds.length > 0
      ? supabase
        .from("student_guardians")
        .select("student_id, parent_user_id, created_at")
        .eq("community_id", communityId)
        .in("student_id", invoiceStudentIds)
        .order("created_at")
      : Promise.resolve({ data: [], error: null }),
    isAdmin
      ? supabase
        .from("students")
        .select("id, name, is_active")
        .eq("community_id", communityId)
        .eq("is_active", true)
        .order("name")
      : Promise.resolve({ data: [], error: null }),
    isAdmin
      ? supabase
        .from("classes")
        .select("id, name")
        .eq("community_id", communityId)
        .eq("is_active", true)
        .order("name")
      : Promise.resolve({ data: [], error: null }),
  ]);

  const classIds = (classRows ?? []).map((c) => c.id);
  const { data: enrollmentRows, error: enrollmentsError } = isAdmin && classIds.length > 0
    ? await supabase
      .from("enrollments")
      .select("class_id, student_id")
      .eq("community_id", communityId)
      .in("class_id", classIds)
    : { data: [], error: null };

  const parentIds = [...new Set((invoiceGuardianRows ?? []).map((row) => row.parent_user_id))];
  const { data: parentProfiles, error: parentProfilesError } = isAdmin && parentIds.length > 0
    ? await supabase
      .from("profiles")
      .select("id, phone")
      .in("id", parentIds)
    : { data: [], error: null };

  const loadError = parentStudentLinks.error || invoicesError || invoiceStudentsError || invoiceGuardiansError || activeStudentsError || parentProfilesError || classesError || enrollmentsError;
  const studentById = new Map((invoiceStudents ?? []).map((student) => [student.id, student]));
  const parentPhoneById = new Map((parentProfiles ?? []).map((profile) => [profile.id, profile.phone]));
  const parentPhoneByStudentId = new Map<string, string | null>();
  for (const guardian of invoiceGuardianRows ?? []) {
    if (!parentPhoneByStudentId.has(guardian.student_id)) {
      parentPhoneByStudentId.set(guardian.student_id, parentPhoneById.get(guardian.parent_user_id) ?? null);
    }
  }
  const students: InvoiceStudentOption[] = (activeStudents ?? []).map((student) => ({
    id: student.id,
    name: student.name,
  }));

  // Build class → student ids map for bulk invoice target
  const activeStudentIdSet = new Set(students.map((s) => s.id));
  const studentIdsByClassId = new Map<string, string[]>();
  for (const enrollment of enrollmentRows ?? []) {
    if (!activeStudentIdSet.has(enrollment.student_id)) continue;
    const list = studentIdsByClassId.get(enrollment.class_id) ?? [];
    list.push(enrollment.student_id);
    studentIdsByClassId.set(enrollment.class_id, list);
  }
  const classes: InvoiceClassOption[] = (classRows ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    studentIds: studentIdsByClassId.get(c.id) ?? [],
  }));

  const proofPaths = (invoiceRows ?? [])
    .map((inv) => inv.proof_path)
    .filter((p): p is string => Boolean(p));
  const proofUrlByPath = new Map<string, string>();
  if (proofPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("invoice-proofs")
      .createSignedUrls(proofPaths, 60 * 60);
    for (const entry of signedUrls ?? []) {
      if (entry.path && entry.signedUrl) {
        proofUrlByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  const invoices: InvoiceRecord[] = (invoiceRows ?? []).map((invoice) => ({
    id: invoice.id,
    studentId: invoice.student_id,
    studentName: studentById.get(invoice.student_id)?.name ?? "Rider",
    studentIsActive: studentById.get(invoice.student_id)?.is_active ?? false,
    parentPhone: parentPhoneByStudentId.get(invoice.student_id)
      ?? parentPhoneById.get(studentById.get(invoice.student_id)?.parent_user_id ?? "")
      ?? null,
    title: invoice.title,
    amount: Number(invoice.amount),
    dueDate: invoice.due_date,
    status: invoice.status as InvoiceStatus,
    paidAt: invoice.paid_at,
    proofPath: invoice.proof_path ?? null,
    proofUrl: invoice.proof_path ? (proofUrlByPath.get(invoice.proof_path) ?? null) : null,
  }));
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return (
    <main className="community-theme min-h-screen bg-background px-5 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-border pb-6">
          <div className="flex items-center justify-between gap-3">
            <Link className="text-sm font-semibold uppercase tracking-[0.16em] text-primary" href={`/communities/${communityId}`}>
              {community.name}
            </Link>
            <ThemeToggle />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="community-section-label">Operasional komunitas</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Iuran</h1>
            </div>
            <BackLink href={`/communities/${communityId}`}>Kembali ke komunitas</BackLink>
          </div>
        </header>

        {!canWrite && isAdmin && (
          <p className="mt-6 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            Komunitas dalam mode baca saja. Riwayat tagihan tetap bisa dilihat.
          </p>
        )}

        {loadError ? (
          <p className="mt-8 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Data iuran belum dapat dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <InvoiceManager
            canWrite={canWrite}
            classes={classes}
            communityId={communityId}
            invoices={invoices}
            isAdmin={isAdmin}
            students={students}
            today={today}
          />
        )}
      </div>
    </main>
  );
}
