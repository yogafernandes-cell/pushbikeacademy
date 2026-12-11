"use client";

import { Download } from "lucide-react";

export function ProgressReportButton({ onExportCsv }: { onExportCsv: () => void }) {
  function printReport() {
    const details = [...document.querySelectorAll("details")];
    const closedDetails = details.filter((item) => !item.open);
    details.forEach((item) => {
      item.open = true;
    });

    window.addEventListener("afterprint", () => {
      closedDetails.forEach((item) => {
        item.open = false;
      });
    }, { once: true });
    window.requestAnimationFrame(() => window.print());
  }

  return (
    <div className="print-hidden flex flex-wrap items-center gap-3">
      <button className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={printReport} type="button">
        Cetak / Simpan PDF
      </button>
      <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted pba-uiverse-btn pba-uiverse-btn-sm" onClick={onExportCsv} type="button">
        <Download aria-hidden="true" size={16} /> Unduh CSV
      </button>
      <span className="text-xs text-muted-foreground">Tombol cetak membuka dialog browser. Pilih “Simpan sebagai PDF” untuk mengunduh.</span>
    </div>
  );
}
