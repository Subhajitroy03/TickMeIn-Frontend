"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

const tones: Record<string, string> = {
  Accepted: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ACCEPTED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  REJECTED: "bg-red-50 text-red-700 ring-red-200",
  NOT_PERMITTED: "bg-red-50 text-red-700 ring-red-200",
  "Not Permitted": "bg-red-50 text-red-700 ring-red-200",
  Enabled: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Invalid: "bg-red-50 text-red-700 ring-red-200",
  Inactive: "bg-slate-100 text-slate-600 ring-slate-200",
  INACTIVE: "bg-slate-100 text-slate-600 ring-slate-200",
  Disabled: "bg-amber-50 text-amber-700 ring-amber-200",
  VEG: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  NON_VEG: "bg-amber-50 text-amber-700 ring-amber-200",
  Present: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Absent: "bg-slate-100 text-slate-600 ring-slate-200",
  Upcoming: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Completed: "bg-slate-100 text-slate-600 ring-slate-200",
  moderator: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Moderator: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  admin: "bg-purple-50 text-purple-700 ring-purple-200",
  Admin: "bg-purple-50 text-purple-700 ring-purple-200",
};
export function Badge({ value }: { value: string }) {
  return <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[value] ?? tones.Inactive}`}>{value}</span>;
}

export function PageIntro({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-sm text-slate-500">{children}</p><div className="flex gap-2">{actions}</div></div>;
}
export const Notice = ({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) => (
  <div className={`mb-4 rounded-md border px-3 py-2 text-sm ${tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-indigo-100 bg-indigo-50 text-indigo-900"}`}>{children}</div>
);

export function useDelay(ms = 350) {
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), ms); return () => clearTimeout(t); }, [ms]);
  return loading;
}

export interface Col<T> { header: string; cell: (r: T) => ReactNode; className?: string; }
export function Table<T>({ cols, rows, rowKey, loading, empty = "No records match your filters.", className = "", containerClassName = "" }:
  { cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string; loading?: boolean; empty?: string; className?: string; containerClassName?: string }) {
  return (
    <div className={`overflow-x-auto table-container ${containerClassName}`}>
      <table className={`w-full min-w-full border-collapse ${className}`}>
        <thead><tr>{cols.map((c) => <th key={c.header} className={`th ${c.className ?? ""}`} scope="col">{c.header}</th>)}</tr></thead>
        <tbody>
          {loading ? Array.from({ length: 6 }, (_, i) => (
            <tr key={i}>{cols.map((c) => <td key={c.header} className={`td ${c.className ?? ""}`}><div className="h-3 w-full max-w-24 animate-pulse rounded bg-slate-100" /></td>)}</tr>
          )) : rows.length === 0 ? (
            <tr><td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={cols.length}>{empty}</td></tr>
          ) : rows.map((r) => <tr key={rowKey(r)} className="hover:bg-slate-50/60">{cols.map((c) => <td key={c.header} className={`td ${c.className ?? ""}`}>{c.cell(r)}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ total, page, size, onPage, onSize }: { total: number; page: number; size: number; onPage: (p: number) => void; onSize?: (s: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1, to = Math.min(total, page * size);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-2.5 text-sm text-slate-500">
      <span>{from}–{to} of {total}</span>
      <div className="flex items-center gap-2">
        {onSize && <label className="flex items-center gap-2">Rows <select className="input !w-auto !py-1" value={size} onChange={(e) => onSize(+e.target.value)}>{[10, 20, 50].map((n) => <option key={n}>{n}</option>)}</select></label>}
        <button className="btn !px-2" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <span>Page {page} of {pages}</span>
        <button className="btn !px-2" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className={`max-h-[90vh] w-full overflow-y-auto rounded-lg bg-white shadow-xl ${wide ? "max-w-2xl" : "max-w-lg"}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
export const Detail = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-0.5 break-words text-sm text-slate-800">{v}</dd></div>)}</dl>
);
export const Stat = ({ label, value, hint, className = "" }: { label: string; value: ReactNode; hint?: string; className?: string }) => (
  <div className={`card ${className || "p-4"}`}><div className="text-base font-medium text-slate-500">{label}</div><div className="mt-2 text-5xl font-semibold text-slate-900">{value}</div>{hint && <div className="mt-2 text-sm text-slate-500">{hint}</div>}</div>
);
