/**
 * Mengunduh data tabel sebagai file CSV UTF-8 (dengan BOM agar rapi di Excel).
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
  preambleRows: Array<Array<string | number | boolean | null | undefined>> = [],
) {
  const escapeCell = (value: string | number | boolean | null | undefined) => {
    const raw = value === null || value === undefined ? "" : String(value);
    const str = typeof value === "string" && /^[\t\r\n ]*[=+\-@]/.test(raw)
      ? `'${raw}`
      : raw;
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    ...preambleRows.map((row) => row.map(escapeCell).join(",")),
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];

  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
