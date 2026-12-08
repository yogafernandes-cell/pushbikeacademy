"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export type ActionFeedback = {
  kind: "success" | "error" | "info";
  message: string;
  title?: string;
};

const EVENT_NAME = "pushbike:action-feedback";

export function notifyActionFeedback(feedback: ActionFeedback) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ActionFeedback>(EVENT_NAME, { detail: feedback }));
}

export function ActionFeedbackProvider({ children }: { children: React.ReactNode }) {
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleFeedback(event: Event) {
      const customEvent = event as CustomEvent<ActionFeedback>;
      setFeedback(customEvent.detail);
    }
    window.addEventListener(EVENT_NAME, handleFeedback);
    return () => window.removeEventListener(EVENT_NAME, handleFeedback);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (feedback && !dialog.open) dialog.showModal();
    if (!feedback && dialog.open) dialog.close();
    if (feedback) closeButtonRef.current?.focus();
  }, [feedback]);

  const Icon = feedback?.kind === "error"
    ? AlertCircle
    : feedback?.kind === "info" ? Info : CheckCircle2;
  const iconClass = feedback?.kind === "error"
    ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
    : feedback?.kind === "info"
      ? "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";

  return (
    <>
      {children}
      <dialog
        aria-describedby="action-feedback-message"
        aria-labelledby="action-feedback-title"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border-0 bg-transparent p-0 text-card-foreground backdrop:bg-black/50"
        onCancel={(event) => {
          event.preventDefault();
          setFeedback(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setFeedback(null);
        }}
        onClose={() => setFeedback(null)}
        ref={dialogRef}
        role={feedback?.kind === "error" ? "alertdialog" : "dialog"}
      >
        {feedback && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className={`grid size-12 place-items-center rounded-full ${iconClass}`}>
              <Icon aria-hidden="true" size={24} />
            </div>
            <h2 className="mt-4 text-lg font-black" id="action-feedback-title">
              {feedback.title ?? (feedback.kind === "success" ? "Berhasil" : feedback.kind === "error" ? "Belum berhasil" : "Informasi")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground" id="action-feedback-message">{feedback.message}</p>
            <button
              className="mt-5 min-h-11 w-full rounded-xl bg-[#204b35] px-4 text-sm font-bold text-white transition hover:bg-[#173a29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c46d] focus-visible:ring-offset-2"
              onClick={() => setFeedback(null)}
              ref={closeButtonRef}
              type="button"
            >
              Mengerti
            </button>
          </section>
        )}
      </dialog>
    </>
  );
}
