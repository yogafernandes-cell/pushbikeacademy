"use client";

import { useActionState, useEffect, useState } from "react";
import { formatIdr } from "@/lib/pricing";
import { requestPlanChange, type PlanRequestState } from "./actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

const initialState: PlanRequestState = { ok: false, message: "" };

type SubscriptionPlanOption = {
  code: string;
  name: string;
  description: string;
  max_riders: number | null;
  max_coaches: number | null;
  monthly_price_idr: number | null;
  regular_monthly_price_idr: number | null;
};

export function PlanRequestForm({
  communityId,
  currentPlan,
  plans,
  hasPending,
  initialPlanCode,
}: {
  communityId: string;
  currentPlan: string;
  plans: SubscriptionPlanOption[];
  hasPending: boolean;
  initialPlanCode?: string;
}) {
  const [selectedPlan, setSelectedPlan] = useState(
    plans.find((plan) => plan.code === initialPlanCode)?.code
      ?? plans.find((plan) => plan.code === currentPlan)?.code
      ?? plans[0]?.code
      ?? "",
  );
  const [durationMonths, setDurationMonths] = useState(1);
  const [state, action, pending] = useActionState(requestPlanChange, initialState);
  useEffect(() => {
    if (state.message) notifyActionFeedback({ kind: state.ok ? "success" : "error", message: state.message });
  }, [state]);
  const selectedPlanDetails = plans.find((plan) => plan.code === selectedPlan);
  const totalPrice = selectedPlanDetails?.monthly_price_idr === null || selectedPlanDetails?.monthly_price_idr === undefined
    ? null
    : selectedPlanDetails.monthly_price_idr * durationMonths;

  return (
    <form action={action} className="mt-6 space-y-4">
      <input name="communityId" type="hidden" value={communityId} />
      {plans.map((plan) => (
        <label
          className={`block cursor-pointer rounded-2xl border p-4 transition ${
            selectedPlan === plan.code ? "border-primary bg-primary/5" : "border-border bg-card"
          }`}
          key={plan.code}
        >
          <span className="flex items-start gap-3">
            <input
              checked={selectedPlan === plan.code}
              className="mt-1 size-4 accent-primary"
              disabled={pending || hasPending}
              name="planCode"
              onChange={() => setSelectedPlan(plan.code)}
              type="radio"
              value={plan.code}
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {plan.name}
                  {plan.code === currentPlan && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Paket saat ini</span>
                  )}
                </span>
                {plan.monthly_price_idr !== null && (
                  <span className="flex items-baseline gap-2 text-sm">
                    {plan.regular_monthly_price_idr && plan.regular_monthly_price_idr > plan.monthly_price_idr && (
                      <span className="text-xs text-muted-foreground line-through">
                        {formatIdr(plan.regular_monthly_price_idr)}
                      </span>
                    )}
                    <span className="font-extrabold text-primary">
                      {formatIdr(plan.monthly_price_idr)}
                      <span className="text-xs font-medium text-muted-foreground"> / bulan</span>
                    </span>
                  </span>
                )}
              </span>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground">{plan.description}</span>
              <span className="mt-2 block text-xs text-muted-foreground">
                Batas: {plan.max_riders === null ? "tanpa batas Rider" : `${plan.max_riders} Rider`} ·{" "}
                {plan.max_coaches === null ? "tanpa batas coach" : `${plan.max_coaches} coach`} · Harga flat per komunitas
              </span>
            </span>
          </span>
        </label>
      ))}
      <label className="block space-y-2 text-sm font-medium">
        <span>Durasi langganan</span>
        <select
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 sm:max-w-xs"
          disabled={pending || hasPending}
          name="durationMonths"
          onChange={(event) => setDurationMonths(Number(event.target.value))}
          value={durationMonths}
        >
          <option value={1}>1 bulan</option>
          <option value={3}>3 bulan</option>
          <option value={6}>6 bulan</option>
          <option value={12}>12 bulan (tahunan)</option>
        </select>
      </label>
      {totalPrice !== null && (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          Total untuk {selectedPlanDetails?.name} selama {durationMonths} bulan: <strong className="text-primary">{formatIdr(totalPrice)}</strong>
        </p>
      )}
      <div className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm leading-6 text-muted-foreground">
        Total dihitung dari harga bulanan dikali durasi, tanpa diskon tambahan. Paket yang sama dapat dipilih untuk memperpanjang langganan. Setelah permintaan dikirim, Super Admin akan menghubungi Anda untuk konfirmasi pembayaran manual sebelum paket diaktifkan.
      </div>
      <button
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60 pba-uiverse-btn"
        disabled={!selectedPlan || pending || hasPending}
        type="submit"
      >
        {pending ? "Mengirim…" : hasPending ? "Permintaan menunggu" : "Minta perubahan paket"}
      </button>
      {state.message && (
        <p
          aria-live="polite"
          className={`rounded-xl px-4 py-3 text-sm ${
            state.ok
              ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100"
              : "bg-destructive/10 text-destructive"
          }`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
