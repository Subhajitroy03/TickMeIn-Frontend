"use client";
import { useMemo, useRef, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Notice, Table } from "@/components/ui";
import { attendees } from "@/lib/data";
import { downloadText, parseCSV, parseXLSX } from "@/lib/export";

const FIELDS = [["id", "Attendee ID"], ["name", "Full Name"], ["email", "Email"], ["barcode", "Barcode Value"]] as const;
type Key = (typeof FIELDS)[number][0];
const HEADER = "attendee_id,full_name,email,barcode_value";
const TEMPLATE = `${HEADER}\nATT-2001,Sample Person,sample.person@example.com,KR26200001\n`;
const SAMPLE = `${HEADER}
ATT-2001,Neha Verma,neha.verma@example.com,KR26200001
ATT-2002,Tarun Bhat,tarun.bhat@example.com,KR26200002
ATT-2003,Zoya Ali,,KR26200003
ATT-2002,Pooja Rao,pooja.rao@example.com,KR26200004
ATT-2005,Dev Malhotra,dev.malhotra@example.com,${attendees[0].barcode}
ATT-2006,Rhea Thomas,rhea.thomas@example.com,KR26200006
`;

export default function ImportPage() {
  const { toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState("");
  const [data, setData] = useState<string[][] | null>(null);
  const [map, setMap] = useState<Record<Key, number>>({ id: -1, name: -1, email: -1, barcode: -1 });
  const [done, setDone] = useState<number | null>(null);

  const load = (rows: string[][], name: string) => {
    if (rows.length < 2) return toast("The file needs a header row and at least one data row.", "error");
    const h = rows[0].map((x) => x.toLowerCase());
    const find = (...w: string[]) => h.findIndex((x) => w.some((k) => x.includes(k)));
    setMap({ id: find("id"), name: find("name"), email: find("mail"), barcode: find("barcode", "code") });
    setData(rows); setFile(name); setDone(null);
  };
  const handleFile = async (f?: File) => {
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase();
    try {
      if (ext === "csv") load(parseCSV(await f.text()), f.name);
      else if (ext === "xlsx") load(await parseXLSX(await f.arrayBuffer()), f.name);
      else toast("Unsupported file type. Use a .csv or .xlsx file.", "error");
    } catch { toast("This file could not be read. Check the format and try again.", "error"); }
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const get = (r: string[], k: Key) => (map[k] >= 0 ? (r[map[k]] ?? "").trim() : "");
    const ids = new Set(attendees.map((a) => a.id)), codes = new Set(attendees.map((a) => a.barcode));
    const seenId = new Set<string>(), seenCode = new Set<string>();
    return data.slice(1).map((r, i) => {
      const v = { id: get(r, "id"), name: get(r, "name"), email: get(r, "email"), barcode: get(r, "barcode") };
      const errs: string[] = [];
      FIELDS.forEach(([k, l]) => { if (!v[k]) errs.push(`Missing ${l}`); });
      if (v.id && (seenId.has(v.id) || ids.has(v.id))) errs.push("Duplicate attendee ID");
      if (v.barcode && (seenCode.has(v.barcode) || codes.has(v.barcode))) errs.push("Duplicate barcode");
      seenId.add(v.id); seenCode.add(v.barcode);
      return { n: i + 1, ...v, errs };
    });
  }, [data, map]);
  const valid = rows.filter((r) => r.errs.length === 0).length;
  const reset = () => { setData(null); setFile(""); setDone(null); if (input.current) input.current.value = ""; };

  return (
    <>
      <Notice tone="warn">Proposed feature for discussion. Attendee import is not part of the confirmed specification. Files are read in your browser only and nothing is saved.</Notice>
      {done !== null ? (
        <div className="card p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">{done} records imported</h2>
          <p className="mt-1 text-sm text-slate-500">Demo only: no data was sent to a server or saved.{rows.length - done > 0 && ` ${rows.length - done} rows with errors were skipped.`}</p>
          <button className="btn btn-primary mt-5" onClick={reset}>Import another file</button>
        </div>
      ) : !data ? (
        <div className="card p-5">
          <div role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]); }}
            className={`cursor-pointer rounded-lg border-2 border-dashed px-6 py-12 text-center ${drag ? "border-indigo-500 bg-indigo-50" : "border-slate-300 hover:bg-slate-50"}`}>
            <Upload className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-800">Drop a file here, or click to choose one</p>
            <p className="mt-1 text-xs text-slate-500">Supported formats: CSV and XLSX. First row must be column headers.</p>
          </div>
          <input ref={input} type="file" accept=".csv,.xlsx" className="hidden" aria-label="Choose attendee file" onChange={(e) => handleFile(e.target.files?.[0])} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn" onClick={() => { downloadText(TEMPLATE, "kratu-attendee-template.csv"); toast("Template downloaded."); }}><Download className="h-4 w-4" />Download CSV template</button>
            <button className="btn" onClick={() => load(parseCSV(SAMPLE), "sample-attendees.csv")}><FileSpreadsheet className="h-4 w-4" />Try a sample file</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Map columns · {file}</h2><button className="btn !py-1" onClick={reset}>Choose a different file</button></div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FIELDS.map(([k, l]) => (
                <div key={k}><label className="label" htmlFor={`m-${k}`}>{l}</label>
                  <select id={`m-${k}`} className="input" value={map[k]} onChange={(e) => setMap({ ...map, [k]: +e.target.value })}>
                    <option value={-1}>Not mapped</option>{data[0].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select></div>))}
            </div>
          </div>
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm"><b className="text-slate-900">Preview</b> <span className="text-slate-500">· {rows.length} rows · </span><span className="text-emerald-700">{valid} valid</span><span className="text-slate-500"> · </span><span className="text-red-700">{rows.length - valid} with errors</span></div>
              <button className="btn btn-primary" disabled={valid === 0} title={valid === 0 ? "No valid rows to import" : undefined} onClick={() => { setDone(valid); toast(`${valid} records imported (demo only).`); }}>Import {valid} valid records</button>
            </div>
            <div className="max-h-96 overflow-y-auto"><Table rows={rows} rowKey={(r) => String(r.n)} cols={[
              { header: "Row", cell: (r) => r.n }, { header: "Attendee ID", cell: (r) => r.id || "—" }, { header: "Full name", cell: (r) => r.name || "—" },
              { header: "Email", cell: (r) => r.email || "—" }, { header: "Barcode value", cell: (r) => r.barcode || "—" },
              { header: "Validation", cell: (r) => r.errs.length ? <span className="text-red-700">{r.errs.join(", ")}</span> : <span className="text-emerald-700">Ready</span> }]} /></div>
          </div>
        </div>)}
    </>
  );
}
