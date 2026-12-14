"use client";

import { useActionState, useEffect, useState } from "react";
import { FormModal } from "@/components/form-modal";
import { notifyActionFeedback } from "@/components/action-feedback-provider";
import { deleteGuardianAccount, resetGuardianData, type GuardianActionState } from "./actions";

export type PlatformGuardianItem = {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  childrenCount: number;
  studentsCount: number;
  registrationsCount: number;
  isProtectedStaff: boolean;
  roles: string[];
};

const initialState: GuardianActionState = { ok: false, message: "" };

export function GuardianAdminManager({ guardians }: { guardians: PlatformGuardianItem[] }) {
  const [query, setQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PlatformGuardianItem | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [resetState, resetAction, isResetting] = useActionState(resetGuardianData, initialState);
  const [deleteState, deleteAction, isDeleting] = useActionState(
    async (prev: GuardianActionState, formData: FormData) => {
      const res = await deleteGuardianAccount(prev, formData);
      if (res.ok) {
        setDeleteTarget(null);
        setConfirmEmail("");
      }
      return res;
    },
    initialState,
  );

  useEffect(() => {
    if (resetState.message) {
      notifyActionFeedback({ kind: resetState.ok ? "success" : "error", message: resetState.message });
    }
  }, [resetState]);

  useEffect(() => {
    if (deleteState.message) {
      notifyActionFeedback({ kind: deleteState.ok ? "success" : "error", message: deleteState.message });
    }
  }, [deleteState]);

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? guardians.filter(
        (g) =>
          g.email.toLowerCase().includes(trimmed) ||
          g.fullName.toLowerCase().includes(trimmed) ||
          g.phone.toLowerCase().includes(trimmed),
      )
    : guardians;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          className="h-11 w-full max-w-md rounded-xl border border-input bg-background px-4 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama, email, atau nomor WA wali…"
          type="search"
          value={query}
        />
        <span className="text-xs font-semibold text-muted-foreground">
          {filtered.length} akun ditampilkan
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Tidak ada akun yang cocok dengan pencarian.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((g) => (
            <article
              className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"
              key={g.id}
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-foreground">{g.fullName || "Tanpa nama"}</h2>
                    {g.roles.map((role) => (
                      <span
                        className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground"
                        key={role}
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {g.email} · WA: {g.phone || "-"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Profil anak: <span className="font-semibold text-foreground">{g.childrenCount}</span> ·
                    Rider di klub: <span className="font-semibold text-foreground">{g.studentsCount}</span> ·
                    Pendaftaran: <span className="font-semibold text-foreground">{g.registrationsCount}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form action={resetAction} className="flex items-center gap-2">
                    <input name="userId" type="hidden" value={g.id} />
                    <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <input className="size-3.5 rounded border-input" name="clearPhone" type="checkbox" value="1" />
                      Reset WA
                    </label>
                    <button
                      className="inline-flex min-h-9 items-center rounded-xl border border-border bg-background px-3 text-xs font-bold hover:bg-muted disabled:opacity-50"
                      disabled={isResetting || isDeleting}
                      type="submit"
                    >
                      Reset Data
                    </button>
                  </form>

                  {!g.isProtectedStaff && (
                    <button
                      className="inline-flex min-h-9 items-center rounded-xl border border-destructive/30 bg-destructive/10 px-3 text-xs font-bold text-destructive hover:bg-destructive/20 disabled:opacity-50"
                      disabled={isResetting || isDeleting}
                      onClick={() => {
                        setDeleteTarget(g);
                        setConfirmEmail("");
                      }}
                      type="button"
                    >
                      Hapus Akun
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <FormModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Total Akun Wali"
        description="Seluruh profil anak, Rider, pendaftaran, dan akun login akan dihapus permanen."
      >
        {deleteTarget && (
          <form action={deleteAction} className="space-y-4">
            <input name="userId" type="hidden" value={deleteTarget.id} />
            <input name="expectedEmail" type="hidden" value={deleteTarget.email} />
            <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
              Ketik ulang email <strong>{deleteTarget.email}</strong> untuk mengonfirmasi penghapusan permanen.
            </p>
            <input
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={deleteTarget.email}
              required
              type="email"
              value={confirmEmail}
            />
            <button
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-destructive px-4 text-sm font-bold text-white hover:bg-destructive/90 disabled:opacity-50"
              disabled={isDeleting || confirmEmail.trim().toLowerCase() !== deleteTarget.email.toLowerCase()}
              type="submit"
            >
              {isDeleting ? "Menghapus…" : "Hapus Permanen"}
            </button>
          </form>
        )}
      </FormModal>
    </div>
  );
}
