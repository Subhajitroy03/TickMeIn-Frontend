import type { AttendeeFieldDefinition } from "./types";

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

function sampleValueForField(field: AttendeeFieldDefinition, rowIdx: number): string | number | boolean {
  if (field.defaultValue !== undefined && field.defaultValue !== null) {
    if (Array.isArray(field.defaultValue)) return field.defaultValue.join("; ");
    return field.defaultValue;
  }
  switch (field.dataType) {
    case "NUMBER":
      return rowIdx === 0 ? 1 : 2;
    case "EMAIL":
      return rowIdx === 0 ? "asha@example.com" : "rahul@example.com";
    case "DATE":
      return rowIdx === 0 ? "1994-06-15" : "1996-11-20";
    case "BOOLEAN":
      return rowIdx === 0 ? "true" : "false";
    case "SELECT":
      return field.options?.[rowIdx % (field.options?.length || 1)] ?? "";
    case "MULTI_SELECT":
      return (field.options ?? []).slice(0, 2).join("; ");
    case "STRING":
    default:
      return rowIdx === 0 ? `Sample ${field.fieldName} 1` : `Sample ${field.fieldName} 2`;
  }
}

export interface DynamicTemplateOptions {
  eventName?: string;
  fields?: AttendeeFieldDefinition[];
  orderIdHeader?: string;
  nameHeader?: string;
  includeOrderIdColumn?: boolean;
}

export async function downloadAttendeeImportTemplate(options?: DynamicTemplateOptions) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Attendees");

  const orderIdHeader = options?.orderIdHeader?.trim() || "Order ID";
  const nameHeader = options?.nameHeader?.trim() || "Name";
  const includeOrderId = options?.includeOrderIdColumn === true;
  const activeFields = (options?.fields || []).filter((f) => f.isActive);

  if (options?.fields) {
    const cols = [
      ...(includeOrderId
        ? [{ header: orderIdHeader, key: "__order_id", width: Math.max(18, orderIdHeader.length + 4) }]
        : []),
      { header: nameHeader, key: "__name", width: Math.max(22, nameHeader.length + 4) },
      ...activeFields.map((f) => ({
        header: f.fieldName,
        key: f.fieldKey,
        width: Math.max(18, f.fieldName.length + 6),
      })),
    ];
    ws.columns = cols;
    ws.getRow(1).font = { bold: true };

    const sampleNames = ["Asha Sharma", "Rahul Das"];
    const sampleIds = ["EVT-00001", "EVT-00002"];
    for (let i = 0; i < 2; i++) {
      const row: Record<string, string | number | boolean> = {
        __name: sampleNames[i],
      };
      if (includeOrderId) {
        row.__order_id = sampleIds[i];
      }
      for (const f of activeFields) {
        row[f.fieldKey] = sampleValueForField(f, i);
      }
      ws.addRow(row);
    }
  } else {
    ws.columns = [
      ...(includeOrderId ? [{ header: orderIdHeader, key: "orderId", width: 18 }] : []),
      { header: nameHeader, key: "name", width: 24 },
    ];
    ws.getRow(1).font = { bold: true };
    ws.addRow(
      includeOrderId
        ? { orderId: "EVT-00001", name: "Asha Sharma" }
        : { name: "Asha Sharma" }
    );
    ws.addRow(
      includeOrderId
        ? { orderId: "EVT-00002", name: "Rahul Das" }
        : { name: "Rahul Das" }
    );
  }

  const slug = options?.eventName
    ? options.eventName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 50)
    : "";
  const filename = slug ? `${slug}-attendee-template.xlsx` : "tickmein-attendee-template.xlsx";

  const buf = await wb.xlsx.writeBuffer();
  download(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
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
