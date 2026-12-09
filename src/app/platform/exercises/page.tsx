import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoader } from "@/components/page-loader";
import { PlatformAdminShell } from "@/components/platform-admin-shell";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PlatformExercisesManager, type GlobalExerciseRecord } from "./platform-exercises-manager";

export const metadata: Metadata = {
  title: "Bank Latihan Global | Pushbike Academy Indonesia",
};

export default function PlatformExercisesPage() {
  return (
    <Suspense fallback={<PageLoader label="Memuat bank latihan…" />}>
      <PlatformExercisesContent />
    </Suspense>
  );
}

async function PlatformExercisesContent() {
  const { supabase } = await requirePlatformAdmin();
  const { data: rows, error } = await supabase
    .from("exercises")
    .select("id, name, description, dosage")
    .is("community_id", null)
    .order("name");

  const exercises: GlobalExerciseRecord[] = rows ?? [];

  return (
    <PlatformAdminShell
      active="settings"
      description="Kelola daftar latihan global yang dapat direkomendasikan coach komunitas."
      label="Super Admin — Bank Latihan"
      title="Bank Latihan Global"
    >
      {error ? (
        <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Bank latihan belum dapat dimuat.
        </p>
      ) : (
        <PlatformExercisesManager exercises={exercises} />
      )}
    </PlatformAdminShell>
  );
}
