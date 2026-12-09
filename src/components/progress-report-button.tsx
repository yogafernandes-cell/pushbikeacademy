"use client";

export function ProgressReportButton() {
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
      <span className="text-xs text-muted-foreground">Dialog cetak browser terbuka. Pilih “Simpan sebagai PDF” untuk mengunduh.</span>
    </div>
  );
}
