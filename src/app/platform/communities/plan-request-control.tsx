"use client";

import { useActionState, useEffect } from "react";
import { formatIdr } from "@/lib/pricing";
import { reviewCommunityPlanRequest, type CommunityControlState } from "./actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

const initialState: CommunityControlState = { ok: false, message: "" };

export function PlanRequestControl({ requestId, communityName, planName, createdAt, durationMonths, totalPrice }: {
  requestId: string;
  communityName: string;
  planName: string;
  createdAt: string;
  durationMonths: number;
  totalPrice: number;
}) {
  const [state, action, pending] = useActionState(reviewCommunityPlanRequest, initialState);
  useEffect(() => {
    if (state.message) notifyActionFeedback({ kind: state.ok ? "success" : "error", message: state.message });
  }, [state]);
  return (
    <article className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{communityName} · {planName}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{durationMonths} bulan · total {formatIdr(totalPrice)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Diminta {new Date(createdAt).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })}</p>
        </div>
      </div>
        <form
          action={action}
          className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center"
          onSubmit={(event) => {
            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            const decision = submitter?.value;
            const label = decision === "approve" ? "Setujui dan aktifkan paket" : "Tolak permintaan paket";
            if (!window.confirm(`${label} untuk ${communityName} (${planName})?`)) {
              event.preventDefault();
            }
          }}
        >
          <input name="requestId" type="hidden" value={requestId} />
          <label className="flex items-center gap-2 text-sm text-muted-foreground"><input className="size-4 accent-primary" name="paymentConfirmed" type="checkbox" />Pembayaran sudah dikonfirmasi</label>
          <button className="min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={pending} name="decision" type="submit" value="approve">Setujui dan aktifkan</button>
          <button className="min-h-10 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={pending} name="decision" type="submit" value="reject">Tolak</button>
        </form>
        {state.message && <p aria-live="polite" className={`mt-3 rounded-xl px-4 py-3 text-sm ${state.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>{state.message}</p>}
    </article>
  );
}
