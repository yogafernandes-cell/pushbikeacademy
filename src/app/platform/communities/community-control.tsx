"use client";

import { useActionState, useEffect } from "react";
import { Bike, Check, ChevronDown, X } from "lucide-react";
import { DeleteCommunityDialog } from "./delete-community-dialog";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import {
  archivePlatformCommunity,
  restoreArchivedCommunity,
  togglePublicRegistrationApproval,
  transferCommunityOwner,
  updatePlatformCommunity,
  type CommunityControlState,
} from "./actions";

const initialState: CommunityControlState = { ok: false, message: "" };

export function CommunityApprovalQuickAction({ communityId }: { communityId: string }) {
  const [state, action, pending] = useActionState(togglePublicRegistrationApproval, initialState);
  useEffect(() => {
    if (state.message) notifyActionFeedback({ kind: state.ok ? "success" : "error", message: state.message });
  }, [state]);

  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <div className="flex gap-1.5">
        <form action={action}>
          <input name="communityId" type="hidden" value={communityId} />
          <button
            aria-label="Setujui pengajuan pendaftaran wali"
            className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#f1c66c] px-2 text-[9px] font-bold text-[#211b10] transition hover:brightness-95 disabled:opacity-60 lg:min-h-9 lg:px-3 lg:text-xs pba-uiverse-btn pba-uiverse-btn-sm"
            disabled={pending}
            name="decision"
            type="submit"
            value="approve"
          >
            <Check className="size-3" /> {pending ? "Memproses..." : "Setujui"}
          </button>
        </form>
        <form action={action}>
          <input name="communityId" type="hidden" value={communityId} />
          <button
            aria-label="Tolak pengajuan pendaftaran wali"
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border px-2 text-[9px] font-bold text-foreground transition hover:bg-muted disabled:opacity-60 lg:min-h-9 lg:px-3 lg:text-xs pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
            disabled={pending}
            name="decision"
            type="submit"
            value="reject"
          >
            <X className="size-3" /> Tolak
          </button>
        </form>
      </div>
      {state.message && <p aria-live="polite" className={state.ok ? "mt-1 max-w-40 text-right text-[8px] text-[#267440]" : "mt-1 max-w-40 text-right text-[8px] text-destructive"}>{state.message}</p>}
    </div>
  );
}

export type PlatformCommunity = {
  id: string;
  name: string;
  slug: string;
  status: "trial" | "active" | "expired" | "suspended";
  plan: string;
  trial_ends_at: string;
  subscription_ends_at: string | null;
  created_at: string;
  archived_at: string | null;
  approved_at: string | null;
  public_registration_requested_at: string | null;
  public_registration_rejected_at: string | null;
  public_registration_enabled: boolean;
  count: number;
  activeRiders: number;
  coachCount: number;
  maxRiders: number | null;
  maxCoaches: number | null;
  adminNames: string[];
  adminOptions?: Array<{ userId: string; name: string }>;
  adminPhones: string[];
  contactPhone: string | null;
  trainingLocation: string | null;
};

function buildWhatsAppLink(rawPhone: string | null, communityName: string) {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const phone = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62") || trimmed.startsWith("+")
      ? digits
      : digits.startsWith("8")
        ? `62${digits}`
        : digits;
  const text = `Halo admin ${communityName}, saya dari tim Pushbike Academy Indonesia.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function CommunityControl({
  community,
  plans,
}: {
  community: PlatformCommunity;
  plans: Array<{ code: string; name: string }>;
}) {
  const [state, formAction, pending] = useActionState(updatePlatformCommunity, initialState);
  const [restoreState, restoreAction, isRestoring] = useActionState(restoreArchivedCommunity, initialState);
  const [archiveState, archiveAction, isArchiving] = useActionState(archivePlatformCommunity, initialState);
  const [approvalState, approvalAction, isUpdatingApproval] = useActionState(togglePublicRegistrationApproval, initialState);
  const [transferState, transferAction, isTransferring] = useActionState(transferCommunityOwner, initialState);
  useEffect(() => {
    for (const actionState of [state, restoreState, archiveState, approvalState, transferState]) {
      if (actionState.message) notifyActionFeedback({ kind: actionState.ok ? "success" : "error", message: actionState.message });
    }
  }, [approvalState, archiveState, restoreState, state, transferState]);

  const trialEndDate = new Date(community.trial_ends_at).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const subscriptionEndDate = community.subscription_ends_at
    ? new Date(community.subscription_ends_at).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })
    : null;
  const statusLabel = community.archived_at
    ? "Arsip"
    : {
        trial: "Trial",
        active: "Aktif",
        expired: "Berakhir",
        suspended: "Ditangguhkan",
      }[community.status];
  const statusTone = community.archived_at
    ? "bg-muted text-muted-foreground"
    : community.status === "trial"
      ? "bg-[#fff1dc] text-[#92540b]"
      : community.status === "active"
        ? "bg-[#e2f5e8] text-[#267440]"
        : "bg-[#ffebe6] text-[#ae3924]";
  const iconTone = community.status === "active"
    ? "bg-[#e4f4e8] text-[#498260]"
    : community.status === "expired" || community.status === "suspended"
      ? "bg-[#ffebe6] text-[#d56d59]"
      : "bg-[#fff5d6] text-[#a48232]";

  const primaryPhone = community.contactPhone || community.adminPhones[0] || null;
  const whatsAppUrl = buildWhatsAppLink(primaryPhone, community.name);

  return (
    <article className="scroll-mt-5 rounded-xl border border-[#eee7db] bg-card p-2.5 shadow-sm lg:p-4" id={`community-${community.id}`}>
      <div className="flex items-center gap-2.5">
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg lg:size-11 ${iconTone}`} aria-hidden="true">
          <Bike className="size-4 lg:size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 break-words text-[11px] font-extrabold leading-4 lg:text-sm">{community.name}</h2>
            <span className={`inline-flex shrink-0 rounded-full px-2 py-1 text-[8px] font-bold lg:text-[10px] ${statusTone}`}>
              {statusLabel}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[9px] text-muted-foreground lg:text-xs">
            {community.trainingLocation || community.adminNames[0] || `/${community.slug}`} · {community.activeRiders.toLocaleString("id-ID")} rider
          </p>
        </div>
      </div>

      <details className="group mt-2 border-t border-[#eee7db] pt-2" open={Boolean(state.message || restoreState.message || archiveState.message || approvalState.message || transferState.message) || undefined}>
        <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-[9px] font-bold lg:min-h-10 lg:text-xs [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block">Kelola komunitas</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1 text-[8px] font-semibold text-primary lg:px-3 lg:text-[10px]">
            <span className="group-open:hidden">Buka</span>
            <span className="hidden group-open:inline">Tutup</span>
            <ChevronDown className="size-3 transition group-open:rotate-180" />
          </span>
        </summary>
        <div className="mt-4 space-y-3">
      {(community.status === "trial" || community.status === "active") && (
        <p className="text-[9px] text-muted-foreground lg:text-xs">
          {community.status === "trial"
            ? `Akhir trial: ${new Date(community.trial_ends_at).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })}`
            : subscriptionEndDate ? `Langganan sampai: ${subscriptionEndDate}` : "Langganan lama tanpa tanggal akhir"}
        </p>
      )}
      {community.archived_at ? (
        <form action={restoreAction}>
          <input name="communityId" type="hidden" value={community.id} />
          <button
            className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:w-auto pba-uiverse-btn"
            disabled={isRestoring}
            type="submit"
          >
            {isRestoring ? "Memulihkan…" : "Pulihkan komunitas"}
          </button>
          {restoreState.message && (
            <p aria-live="polite" className={`mt-3 rounded-xl px-4 py-3 text-sm ${restoreState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>
              {restoreState.message}
            </p>
          )}
        </form>
      ) : (
        <>
          <form
            action={formAction}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(event) => {
              const formData = new FormData(event.currentTarget);
              const nextStatus = String(formData.get("status") ?? "");
              if ((nextStatus === "suspended" || nextStatus === "expired") && nextStatus !== community.status) {
                const label = nextStatus === "suspended" ? "Ditangguhkan (akses diblokir)" : "Baca saja";
                if (!window.confirm(`Ubah status ${community.name} menjadi "${label}"?`)) {
                  event.preventDefault();
                }
              }
            }}
          >
            <input name="communityId" type="hidden" value={community.id} />
            <input name="operation" type="hidden" value="save" />
            <label className="space-y-1.5 text-sm font-medium">
              <span>Status</span>
              <select className="h-11 w-full rounded-xl border border-input bg-background px-3" defaultValue={community.status} name="status">
                <option value="trial">Trial</option>
                <option value="active">Aktif</option>
                <option value="expired">Baca saja</option>
                <option value="suspended">Ditangguhkan</option>
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>Paket</span>
              <select className="h-11 w-full rounded-xl border border-input bg-background px-3" defaultValue={community.plan} name="plan" required>
                {!plans.some((plan) => plan.code === community.plan) && <option value={community.plan}>{community.plan}</option>}
                {plans.map((plan) => <option key={plan.code} value={plan.code}>{plan.name}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>Akhir trial (untuk status trial)</span>
              <input className="h-11 w-full rounded-xl border border-input bg-background px-3" defaultValue={trialEndDate} name="trialEndDate" required type="date" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>Durasi paket berbayar</span>
              <select className="h-11 w-full rounded-xl border border-input bg-background px-3" defaultValue="1" name="subscriptionDurationMonths">
                <option value="1">1 bulan</option>
                <option value="3">3 bulan</option>
                <option value="6">6 bulan</option>
                <option value="12">12 bulan (tahunan)</option>
              </select>
            </label>
            <div className="flex flex-col justify-end gap-2.5">
              <label className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground">
                <input className="size-4 accent-primary" name="paymentConfirmed" type="checkbox" />
                Pembayaran dikonfirmasi
              </label>
              <button className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60 pba-uiverse-btn" disabled={pending} type="submit">
                {pending ? "Menyimpan…" : "Simpan pengaturan"}
              </button>
            </div>
          </form>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <form action={formAction} className="w-full sm:w-auto">
              <input name="communityId" type="hidden" value={community.id} />
              <input name="operation" type="hidden" value="extend_trial" />
              <button
                className="min-h-11 w-full rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-muted disabled:opacity-60 sm:w-auto pba-uiverse-btn"
                disabled={pending || community.status === "suspended" || community.status === "active"}
                type="submit"
              >
                Perpanjang trial 30 hari
              </button>
            </form>
            {community.public_registration_requested_at && !community.approved_at ? (
              <div className="flex w-full flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30 sm:w-auto">
                <p className="text-xs font-semibold text-amber-950 dark:text-amber-100">Permintaan pendaftaran wali menunggu peninjauan.</p>
                <form action={approvalAction} className="flex flex-wrap gap-2">
                  <input name="communityId" type="hidden" value={community.id} />
                  <button className="min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm" disabled={isUpdatingApproval} name="decision" type="submit" value="approve">
                    {isUpdatingApproval ? "Memproses..." : "Setujui"}
                  </button>
                  <button className="min-h-10 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={isUpdatingApproval} name="decision" type="submit" value="reject">Tolak</button>
                </form>
              </div>
            ) : community.approved_at ? (
              <form
                action={approvalAction}
                className="w-full sm:w-auto"
                onSubmit={(event) => {
                  if (!window.confirm(`Cabut persetujuan pendaftaran wali ${community.name}? Pendaftaran mandiri akan dinonaktifkan.`)) event.preventDefault();
                }}
              >
                <input name="communityId" type="hidden" value={community.id} />
                <input name="decision" type="hidden" value="revoke" />
                <button className="min-h-11 w-full rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-muted disabled:opacity-60 sm:w-auto pba-uiverse-btn pba-uiverse-btn-danger" disabled={isUpdatingApproval} type="submit">
                  {isUpdatingApproval ? "Memproses..." : "Cabut persetujuan pendaftaran wali"}
                </button>
              </form>
            ) : (
              <p className="text-xs text-muted-foreground">Belum ada pengajuan pendaftaran wali.</p>
            )}
            <form
              action={archiveAction}
              className="w-full sm:w-auto"
              onSubmit={(event) => {
                if (!window.confirm(`Arsipkan ${community.name}? Semua anggota kehilangan akses, tetapi data tetap tersimpan.`)) event.preventDefault();
              }}
            >
              <input name="communityId" type="hidden" value={community.id} />
              <button
                className="min-h-11 w-full rounded-xl border border-destructive/40 px-4 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-60 sm:w-auto pba-uiverse-btn pba-uiverse-btn-danger"
                disabled={isArchiving}
                type="submit"
              >
                {isArchiving ? "Mengarsipkan…" : "Arsipkan komunitas"}
              </button>
            </form>
          </div>

          {approvalState.message && (
            <p aria-live="polite" className={`mt-3 rounded-xl px-4 py-3 text-sm ${approvalState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>
              {approvalState.message}
            </p>
          )}
          {archiveState.message && (
            <p aria-live="polite" className={`mt-3 rounded-xl px-4 py-3 text-sm ${archiveState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>
              {archiveState.message}
            </p>
          )}
          {community.adminOptions && community.adminOptions.length > 1 && (
            <form
              action={transferAction}
              className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-end"
              onSubmit={(event) => {
                if (!window.confirm(`Pindahkan hak Owner ${community.name} ke admin yang dipilih?`)) {
                  event.preventDefault();
                }
              }}
            >
              <input name="communityId" type="hidden" value={community.id} />
              <label className="grid flex-1 gap-1 text-xs font-medium text-muted-foreground">
                Transfer Owner ke admin lain
                <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground" name="newOwnerUserId" required>
                  {community.adminOptions.map((opt) => (
                    <option key={opt.userId} value={opt.userId}>{opt.name}</option>
                  ))}
                </select>
              </label>
              <button
                className="min-h-10 rounded-xl border border-border px-4 text-xs font-semibold transition hover:bg-muted disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm"
                disabled={isTransferring}
                type="submit"
              >
                {isTransferring ? "Memproses…" : "Transfer Owner"}
              </button>
            </form>
          )}
          {transferState.message && (
            <p aria-live="polite" className={`mt-3 rounded-xl px-4 py-3 text-sm ${transferState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>
              {transferState.message}
            </p>
          )}
        </>
      )}
      <div className="border-t border-border pt-3">
        <DeleteCommunityDialog communityId={community.id} communityName={community.name} />
      </div>
      {whatsAppUrl && (
        <a
          className="inline-flex min-h-8 items-center rounded-lg border border-emerald-600/30 px-2.5 text-[9px] font-semibold text-emerald-800 transition hover:bg-emerald-50 dark:text-emerald-200 dark:hover:bg-emerald-950/40"
          href={whatsAppUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Chat WhatsApp Admin
        </a>
      )}

      {state.message && (
        <p aria-live="polite" className={`mt-4 rounded-xl px-4 py-3 text-sm ${state.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>
          {state.message}
        </p>
      )}
      {!community.archived_at && (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          Harga dibahas langsung. Pembayaran dan aktivasi masih dikonfirmasi manual.
        </p>
      )}
        </div>
      </details>
    </article>
  );
}
