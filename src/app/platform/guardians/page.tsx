import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { PageLoader } from "@/components/page-loader";
import { PlatformAdminNavigation } from "@/components/platform-admin-navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { GuardianAdminManager, type PlatformGuardianItem } from "./guardian-admin-manager";

export const metadata: Metadata = {
  title: "Wali & Rider | Panel Super Admin",
};

export default function PlatformGuardiansPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat daftar wali…" />}>
      <PlatformGuardiansContent />
    </Suspense>
  );
}

async function PlatformGuardiansContent() {
  await connection();
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect("/login");

  const { data: platformAdmin } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!platformAdmin) redirect("/dashboard");

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return (
      <main className="community-theme min-h-screen bg-background px-4 py-6 text-foreground sm:px-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <PlatformAdminNavigation active="settings" />
          <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.
          </p>
        </div>
      </main>
    );
  }

  const [
    { data: usersResult },
    { data: profiles },
    { data: childrenRows },
    { data: studentRows },
    { data: registrationRows },
    { data: memberships },
    { data: adminRows },
  ] = await Promise.all([
    adminClient.auth.admin.listUsers({ page: 1, perPage: 200 }),
    adminClient.from("profiles").select("id, full_name, phone"),
    adminClient.from("children").select("id, owner_user_id"),
    adminClient.from("students").select("id, parent_user_id"),
    adminClient.from("registrations").select("id, registered_by"),
    adminClient.from("memberships").select("user_id, role"),
    adminClient.from("platform_admins").select("user_id"),
  ]);

  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const superAdminIds = new Set((adminRows ?? []).map((a) => a.user_id));

  const rolesByUser = new Map<string, Set<string>>();
  for (const m of memberships ?? []) {
    const set = rolesByUser.get(m.user_id) ?? new Set<string>();
    set.add(m.role);
    rolesByUser.set(m.user_id, set);
  }

  const childrenCount = new Map<string, number>();
  for (const c of childrenRows ?? []) {
    childrenCount.set(c.owner_user_id, (childrenCount.get(c.owner_user_id) ?? 0) + 1);
  }

  const studentsCount = new Map<string, number>();
  for (const s of studentRows ?? []) {
    if (s.parent_user_id) {
      studentsCount.set(s.parent_user_id, (studentsCount.get(s.parent_user_id) ?? 0) + 1);
    }
  }

  const registrationsCount = new Map<string, number>();
  for (const r of registrationRows ?? []) {
    registrationsCount.set(r.registered_by, (registrationsCount.get(r.registered_by) ?? 0) + 1);
  }

  const guardians: PlatformGuardianItem[] = (usersResult?.users ?? []).map((u) => {
    const profile = profileById.get(u.id);
    const roles = [...(rolesByUser.get(u.id) ?? [])];
    if (superAdminIds.has(u.id)) roles.push("super_admin");
    const isProtectedStaff = superAdminIds.has(u.id) || roles.includes("admin") || roles.includes("coach");
    return {
      id: u.id,
      email: u.email ?? "-",
      fullName: profile?.full_name ?? "",
      phone: profile?.phone ?? "",
      childrenCount: childrenCount.get(u.id) ?? 0,
      studentsCount: studentsCount.get(u.id) ?? 0,
      registrationsCount: registrationsCount.get(u.id) ?? 0,
      isProtectedStaff,
      roles,
    };
  });

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-4 text-foreground sm:px-8 sm:py-6">
      <div className="mx-auto max-w-5xl space-y-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3">
          <BrandLogo size="sm" />
          <ThemeToggle />
        </header>

        <PlatformAdminNavigation active="settings" />

        <div>
          <h1 className="text-2xl font-black tracking-tight">Wali &amp; Rider</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reset data Rider/pendaftaran atau hapus akun wali pengetesan secara aman.
          </p>
        </div>

        <GuardianAdminManager guardians={guardians} />
      </div>
    </main>
  );
}
