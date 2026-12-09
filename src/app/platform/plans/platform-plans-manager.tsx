"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RupiahInput } from "@/components/rupiah-input";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type PlatformPlanRecord = {
  code: string;
  name: string;
  description: string;
  maxRiders: number | null;
  maxCoaches: number | null;
  monthlyPriceIdr: number | null;
  regularMonthlyPriceIdr: number | null;
};

export function PlatformPlansManager({ plans }: { plans: PlatformPlanRecord[] }) {
  return (
    <div className="mt-6 grid gap-4 2xl:grid-cols-2">
      {plans.map((plan) => (
        <PlanEditorCard key={plan.code} plan={plan} />
      ))}
    </div>
  );
}

function PlanEditorCard({ plan }: { plan: PlatformPlanRecord }) {
  const router = useRouter();
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description);
  const [maxRiders, setMaxRiders] = useState(plan.maxRiders === null ? "" : String(plan.maxRiders));
  const [maxCoaches, setMaxCoaches] = useState(plan.maxCoaches === null ? "" : String(plan.maxCoaches));
  const [promoPrice, setPromoPrice] = useState(plan.monthlyPriceIdr === null ? "" : String(plan.monthlyPriceIdr));
  const [regularPrice, setRegularPrice] = useState(plan.regularMonthlyPriceIdr === null ? "" : String(plan.regularMonthlyPriceIdr));
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setIsSaving(true);
    try {
      const { error: updateError } = await createClient()
        .from("subscription_plans")
        .update({
          name: name.trim(),
          description: description.trim(),
          max_riders: maxRiders.trim() === "" ? null : Number(maxRiders),
          max_coaches: maxCoaches.trim() === "" ? null : Number(maxCoaches),
          monthly_price_idr: promoPrice.trim() === "" ? null : Number(promoPrice),
          regular_monthly_price_idr: regularPrice.trim() === "" ? null : Number(regularPrice),
        })
        .eq("code", plan.code);

      if (updateError) {
        setError("Paket belum berhasil disimpan.");
        notifyActionFeedback({ kind: "error", message: "Paket belum berhasil disimpan." });
        return;
      }
      setMessage("Pengaturan paket disimpan.");
      notifyActionFeedback({ kind: "success", message: "Pengaturan paket berhasil disimpan." });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="rounded-2xl border border-border bg-card p-4 sm:p-6" onSubmit={handleSave}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{plan.name}</h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{plan.code}</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Nama paket
          <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={80} onChange={(e) => setName(e.target.value)} required value={name} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Harga promo / bulan (Rp)
          <RupiahInput className="h-11 rounded-xl border border-input bg-background px-3" onValueChange={setPromoPrice} value={promoPrice} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Harga normal / bulan (Rp)
          <RupiahInput className="h-11 rounded-xl border border-input bg-background px-3" onValueChange={setRegularPrice} value={regularPrice} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Maks. Rider <span className="font-normal text-muted-foreground">(kosong = tanpa batas)</span>
          <input className="h-11 rounded-xl border border-input bg-background px-3" min={1} onChange={(e) => setMaxRiders(e.target.value)} type="number" value={maxRiders} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Maks. Coach <span className="font-normal text-muted-foreground">(kosong = tanpa batas)</span>
          <input className="h-11 rounded-xl border border-input bg-background px-3" min={1} onChange={(e) => setMaxCoaches(e.target.value)} type="number" value={maxCoaches} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 lg:col-span-1">
          Deskripsi
          <input className="h-11 rounded-xl border border-input bg-background px-3" maxLength={240} onChange={(e) => setDescription(e.target.value)} required value={description} />
        </label>
      </div>
      {error && <p className="mt-3 rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
      {message && <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{message}</p>}
      <button className="mt-4 min-h-11 w-full rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:w-auto pba-uiverse-btn" disabled={isSaving} type="submit">
        {isSaving ? "Menyimpan…" : "Simpan paket"}
      </button>
    </form>
  );
}
