export type Row = Record<string, string | number>;

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function downloadText(text: string, filename: string) {
  download(new Blob([text], { type: "text/csv;charset=utf-8" }), filename);
}
export function downloadCSV(rows: Row[], filename: string, defaultCols?: string[]) {
  const cols = rows.length > 0 ? Object.keys(rows[0] ?? {}) : defaultCols ?? [];
  downloadText([cols.map(esc).join(","), ...rows.map((r) => cols.map((c) => esc(r[c] ?? "")).join(","))].join("\r\n"), filename);
}
export async function downloadXLSX(rows: Row[], filename: string, sheet = "Report", defaultCols?: string[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet.slice(0, 31));
  const cols = rows.length > 0 ? Object.keys(rows[0] ?? {}) : defaultCols ?? [];
  ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.max(14, c.length + 4) }));
  ws.getRow(1).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}

export async function downloadAttendeeImportTemplate() {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Attendees");
  ws.columns = [
    { header: "Order ID", key: "orderId", width: 18 },
    { header: "First Name", key: "firstName", width: 18 },
    { header: "Last Name", key: "lastName", width: 18 },
    { header: "Company", key: "company", width: 20 },
    { header: "Contact No.", key: "contactNo", width: 16 },
    { header: "Registration Type", key: "registrationType", width: 18 },
    { header: "Email Id", key: "email", width: 25 },
    { header: "Meal Preference", key: "mealPreference", width: 16 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.addRow({
    orderId: "KRATU-00001",
    firstName: "Asha",
    lastName: "Sharma",
    company: "Example Co",
    contactNo: "9876543210",
    registrationType: "Volunteer",
    email: "asha@example.com",
    mealPreference: "Veg",
  });
  ws.addRow({
    orderId: "KRATU-00002",
    firstName: "Rahul",
    lastName: "Das",
    company: "Example Co",
    contactNo: "9876543211",
    registrationType: "Delegate",
    email: "rahul@example.com",
    mealPreference: "Non-Veg",
  });
  const buf = await wb.xlsx.writeBuffer();
  download(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "kratu-attendee-template.xlsx"
  );
}

/** Minimal CSV parser (quotes, escaped quotes, CRLF). */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}
export async function parseXLSX(buf: ArrayBuffer): Promise<string[][]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const out: string[][] = [];
  ws?.eachRow({ includeEmpty: false }, (row) => {
    const vals = (row.values as unknown[]).slice(1).map((v) => {
      if (v == null) return "";
      if (typeof v === "object") { const o = v as { text?: string; result?: unknown }; return String(o.text ?? o.result ?? ""); }
      return String(v);
    });
    out.push(vals);
  });
  return out;
}
