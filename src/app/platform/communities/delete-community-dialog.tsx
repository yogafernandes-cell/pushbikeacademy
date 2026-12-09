"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { deletePlatformCommunity, type CommunityControlState } from "./actions";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

const initialState: CommunityControlState = { ok: false, message: "" };

export function DeleteCommunityDialog({ communityId, communityName }: { communityId: string; communityName: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmationName, setConfirmationName] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  async function submitDelete(previousState: CommunityControlState, formData: FormData): Promise<CommunityControlState> {
    const result = await deletePlatformCommunity(previousState, formData);
    if (result.ok) {
      setIsOpen(false);
      setConfirmationName("");
    }
    return result;
  }

  const [state, action, pending] = useActionState(submitDelete, initialState);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (state.message) notifyActionFeedback({ kind: state.ok ? "success" : "error", message: state.message });
  }, [state]);

  function closeDialog() {
    setIsOpen(false);
    setConfirmationName("");
  }

  return (
    <>
      <button
        className="min-h-10 w-full rounded-xl border border-destructive/40 px-4 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:opacity-60 sm:w-auto pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        Hapus permanen
      </button>
      {state.ok && <p aria-live="polite" className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">{state.message}</p>}

      <dialog
        aria-labelledby={`delete-community-title-${communityId}`}
        className="m-auto w-[min(100%_-_2rem,28rem)] max-w-none rounded-2xl border border-destructive/30 bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClose={closeDialog}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        ref={dialogRef}
      >
        <form action={action} className="space-y-4 p-5 sm:p-6">
          <input name="communityId" type="hidden" value={communityId} />
          <input name="expectedName" type="hidden" value={communityName} />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-destructive">Penghapusan permanen</p>
            <h2 className="mt-1 text-lg font-extrabold" id={`delete-community-title-${communityId}`}>Hapus {communityName}?</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Rider, kelas, absensi, kurikulum, pendaftaran, iuran, kas, bukti pembayaran, logo, dan catatan langganan klub ini akan dihapus dan tidak dapat dipulihkan. Akun login dan profil anak milik wali tetap ada. Arsipkan klub jika hanya ingin menghentikan akses sementara.
            </p>
          </div>

          <label className="grid gap-2 text-sm font-semibold">
            Ketik nama klub persis: <span className="break-words">{communityName}</span>
            <input
              autoComplete="off"
              autoFocus
              className="h-11 w-full rounded-xl border border-input bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
              name="confirmationName"
              onChange={(event) => setConfirmationName(event.target.value)}
              required
              value={confirmationName}
            />
          </label>

          {state.message && !state.ok && (
            <p aria-live="polite" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{state.message}</p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-muted disabled:opacity-60 pba-uiverse-btn"
              disabled={pending}
              onClick={closeDialog}
              type="button"
            >
              Batal
            </button>
            <button
              className="min-h-11 rounded-xl bg-destructive px-4 text-sm font-bold text-destructive-foreground transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-danger"
              disabled={pending || confirmationName !== communityName}
              type="submit"
            >
              {pending ? "Menghapus klub..." : "Hapus klub permanen"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
