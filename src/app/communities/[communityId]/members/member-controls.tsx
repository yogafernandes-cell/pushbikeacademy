"use client";

import { useActionState, useEffect } from "react";
import { resendCommunityInvite, revokeCommunityMember, type MemberActionState } from "./actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

const initialState: MemberActionState = { ok: false, message: "" };

export type CommunityMemberView = {
  userId: string;
  role: "admin" | "coach" | "parent";
  fullName: string;
  gender: string | null;
  originCommunityName: string | null;
  email: string | null;
  emailConfirmed: boolean | null;
  joinedAt: string;
};

type Props = {
  communityId: string;
  member: CommunityMemberView;
  canWrite: boolean;
  canRevoke: boolean;
  serviceKeyAvailable: boolean;
};

const roleLabels = { admin: "Admin", coach: "Coach", parent: "Orang tua" };
const genderLabels: Record<string, string> = {
  male: "Laki-laki",
  female: "Perempuan",
  other: "Lainnya",
  undisclosed: "Tidak ingin menyebutkan",
};

export function MemberControls({ communityId, member, canWrite, canRevoke, serviceKeyAvailable }: Props) {
  const [revokeState, revokeAction, isRevoking] = useActionState(revokeCommunityMember, initialState);
  const [resendState, resendAction, isResending] = useActionState(resendCommunityInvite, initialState);
  useEffect(() => {
    if (revokeState.message) notifyActionFeedback({ kind: revokeState.ok ? "success" : "error", message: revokeState.message });
    if (resendState.message) notifyActionFeedback({ kind: resendState.ok ? "success" : "error", message: resendState.message });
  }, [resendState, revokeState]);
  const roleIsInvitable = member.role === "coach" || member.role === "parent";
  const invitationPending = roleIsInvitable && member.emailConfirmed === false;

  return (
    <article className="rounded-xl border border-[#eee7db] bg-[#faf9f6] p-3 shadow-sm dark:border-border dark:bg-background sm:p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words font-semibold">{member.fullName || "Nama belum diisi"}</h2>
            <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold dark:bg-card">{roleLabels[member.role]}</span>
            {invitationPending && <span className="rounded-full bg-[#fff1dc] px-2.5 py-1 text-[10px] font-bold text-[#92540b] dark:bg-amber-950 dark:text-amber-100">Menunggu verifikasi</span>}
            {member.emailConfirmed === true && <span className="rounded-full bg-[#e4f3e9] px-2.5 py-1 text-[10px] font-bold text-[#35694a] dark:bg-emerald-950 dark:text-emerald-100">Akun aktif</span>}
          </div>
          <p className="mt-2 break-all text-sm text-muted-foreground">{member.email ?? "Email/status akun tidak tersedia"}</p>
          {member.role === "coach" && (member.gender || member.originCommunityName) && (
            <p className="mt-1 text-sm text-muted-foreground">
              {[member.gender ? genderLabels[member.gender] ?? "Gender tercatat" : null, member.originCommunityName ? `Asal: ${member.originCommunityName}` : null].filter(Boolean).join(" · ")}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">Ditambahkan {new Date(member.joinedAt).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })}</p>
        </div>

        <div className="flex flex-col gap-2 sm:w-52 sm:shrink-0">
          {invitationPending && serviceKeyAvailable && (
            <form action={resendAction}>
              <input name="communityId" type="hidden" value={communityId} />
              <input name="userId" type="hidden" value={member.userId} />
              <input name="role" type="hidden" value={member.role} />
              <button className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted disabled:opacity-60 pba-uiverse-btn pba-uiverse-btn-sm" disabled={!canWrite || isResending} type="submit">
                {isResending ? "Mengirim…" : "Kirim tautan baru"}
              </button>
            </form>
          )}
          {invitationPending && !serviceKeyAvailable && <p className="text-xs leading-5 text-muted-foreground">Tautan baru perlu konfigurasi Auth server.</p>}
          <form action={revokeAction} onSubmit={(event) => {
            const relationChange = member.role === "parent"
              ? "Tautan ke Rider akan dilepas."
              : member.role === "coach"
                ? "Penugasan kelas akan dilepas."
                : "";
            if (!window.confirm(`Cabut peran ${roleLabels[member.role]} dari ${member.fullName || "anggota ini"}? ${relationChange} Akun dan riwayat tetap tersimpan.`)) event.preventDefault();
          }}>
            <input name="communityId" type="hidden" value={communityId} />
            <input name="userId" type="hidden" value={member.userId} />
            <input name="role" type="hidden" value={member.role} />
            <button className="inline-flex min-h-10 w-full items-center justify-center rounded-xl px-3 py-2 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger" disabled={!canWrite || !canRevoke || isRevoking} title={!canRevoke ? "Tidak dapat mencabut akses sendiri atau admin terakhir." : undefined} type="submit">
              {isRevoking ? "Memproses…" : canRevoke ? "Cabut akses" : "Akses dipertahankan"}
            </button>
          </form>
        </div>
      </div>
      {revokeState.message && <p aria-live="polite" className={`mt-4 rounded-xl px-4 py-3 text-sm ${revokeState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>{revokeState.message}</p>}
      {resendState.message && <p aria-live="polite" className={`mt-4 rounded-xl px-4 py-3 text-sm ${resendState.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-destructive/10 text-destructive"}`}>{resendState.message}</p>}
    </article>
  );
}
