"use client";

import { useState } from "react";
import { submitCommunityTrainingCheckin } from "@/app/communities/[communityId]/training/actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

type Rider = { id: string; name: string; isCheckedIn: boolean };

export function CommunityTrainingGuardianCheckin({ code, riders }: { code: string; riders: Rider[] }) {
  const [savingRiderId, setSavingRiderId] = useState("");
  const [checkedInIds, setCheckedInIds] = useState(() => riders.filter((rider) => rider.isCheckedIn).map((rider) => rider.id));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function checkIn(rider: Rider) {
    setSavingRiderId(rider.id);
    setMessage("");
    setError("");
    const result = await submitCommunityTrainingCheckin(code, rider.id);
    if (!result.ok) {
      setError(result.error);
      notifyActionFeedback({ kind: "error", message: result.error });
    } else {
      setCheckedInIds((ids) => ids.includes(rider.id) ? ids : [...ids, rider.id]);
      const successMessage = `Kehadiran ${rider.name} berhasil dicatat.`;
      setMessage(successMessage);
      notifyActionFeedback({ kind: "success", message: successMessage });
    }
    setSavingRiderId("");
  }

  return (
    <div className="mt-6 space-y-3">
      {riders.map((rider) => {
        const isCheckedIn = checkedInIds.includes(rider.id);
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4" key={rider.id}>
            <span className="font-semibold">{rider.name}</span>
            <button
              className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60 pba-uiverse-btn"
              disabled={Boolean(savingRiderId) || isCheckedIn}
              onClick={() => void checkIn(rider)}
              type="button"
            >
              {savingRiderId === rider.id ? "Mencatat…" : isCheckedIn ? "Hadir tercatat" : "Tambah hadir"}
            </button>
          </div>
        );
      })}
      {error && <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      {message && <p aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{message}</p>}
    </div>
  );
}
