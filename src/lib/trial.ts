export type CommunityStatus = "trial" | "active" | "expired" | "suspended";

export function getTrialState(status: CommunityStatus, trialEndsAt: string, subscriptionEndsAt: string | null = null) {
  const now = Date.now();
  const endTime = status === "active" && subscriptionEndsAt
    ? Date.parse(subscriptionEndsAt)
    : Date.parse(trialEndsAt);
  const trialEnded = status === "trial" && endTime <= now;
  const subscriptionEnded = status === "active" && subscriptionEndsAt !== null && endTime <= now;
  const remainingDays = Math.max(0, Math.ceil((endTime - now) / 86_400_000));

  const label = status === "trial"
    ? trialEnded ? "Trial berakhir" : `Trial · ${remainingDays} hari tersisa`
    : {
      active: subscriptionEnded ? "Langganan berakhir" : subscriptionEndsAt ? `Aktif · ${remainingDays} hari tersisa` : "Aktif",
      expired: "Baca saja",
      suspended: "Ditangguhkan",
    }[status];

  return {
    label,
    remainingDays,
    trialEnded,
    isReadOnly: status === "expired" || status === "suspended" || trialEnded || subscriptionEnded,
  };
}
