"use server";

import { revalidatePath } from "next/cache";
import { requireCommunityAdmin } from "@/lib/communities/admin";

export type PlanRequestState = { ok: boolean; message: string };

export async function requestPlanChange(
  _previousState: PlanRequestState,
  formData: FormData,
): Promise<PlanRequestState> {
  const communityId = String(formData.get("communityId") ?? "").trim();
  const planCode = String(formData.get("planCode") ?? "").trim();
  const durationMonths = Number(formData.get("durationMonths"));
  if (!isUuid(communityId) || !/^[a-z0-9_-]{1,40}$/.test(planCode) || planCode === "trial") return { ok: false, message: "Pilihan paket tidak valid." };
  if (![1, 3, 6, 12].includes(durationMonths)) return { ok: false, message: "Pilih durasi paket yang tersedia." };

  const { supabase, userId } = await requireCommunityAdmin(communityId);
  const [{ data: plan }, { data: pending }] = await Promise.all([
    supabase.from("subscription_plans").select("code").eq("code", planCode).eq("active", true).maybeSingle(),
    supabase.from("subscription_plan_requests").select("id").eq("community_id", communityId).eq("status", "pending").maybeSingle(),
  ]);
  if (!plan) return { ok: false, message: "Paket tidak tersedia." };
  if (pending) return { ok: false, message: "Masih ada permintaan paket yang menunggu konfirmasi." };

  const { error } = await supabase.from("subscription_plan_requests").insert({
    community_id: communityId,
    requested_plan: planCode,
    requested_by: userId,
    duration_months: durationMonths,
  });
  if (error) return { ok: false, message: "Permintaan belum berhasil dikirim. Coba lagi." };

  revalidatePath(`/communities/${communityId}/subscription`);
  revalidatePath("/platform/communities");
  return { ok: true, message: `Permintaan paket ${durationMonths} bulan terkirim. Super Admin akan menghubungi Anda untuk konfirmasi pembayaran.` };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
