"use client";

import { useState, type ReactNode } from "react";

export function CollapsibleGroup({
  title,
  description,
  count,
  children,
}: {
  title: string;
  description: string;
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);

  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-[#eee7db] bg-white p-3.5 shadow-sm dark:border-border dark:bg-card sm:p-4"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold">{title}</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {count > 1 && (
            <button
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
              onClick={() => setOpen((v) => !v)}
              type="button"
            >
              {open ? "Sembunyikan" : "Tampilkan"}
            </button>
          )}
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{count}</span>
        </div>
      </div>
      {open ? (
        <div className="space-y-2">{children}</div>
      ) : (
        <p className="rounded-xl border border-dashed border-border bg-[#faf9f6] px-4 py-3 text-xs text-muted-foreground dark:bg-muted/30">
          Daftar {title.toLowerCase()} disembunyikan ({count} data).
        </p>
      )}
    </section>
  );
}
