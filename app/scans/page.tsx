"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Detail, Modal, Notice, Pagination, Table, useDelay } from "@/components/ui";
import { entries } from "@/lib/data";
import { fmtTime } from "@/lib/format";
import type { Entry } from "@/lib/types";

export default function Scans() {
  const { counters } = useApp();
  const [q, setQ] = useState(""), [day, setDay] = useState("all"), [counter, setCounter] = useState("all"), [status, setStatus] = useState("all");
  const [page, setPage] = useState(1), [size, setSize] = useState(10), [sel, setSel] = useState<Entry | null>(null);
  const loading = useDelay();
  const rows = useMemo(() => entries.filter((e) => {
    const t = q.trim().toLowerCase();
    return (!t || [e.attendeeId ?? "", e.barcode, e.attendeeName ?? ""].some((v) => v.toLowerCase().includes(t)))
      && (day === "all" || e.day === +day) && (counter === "all" || e.counterId === counter) && (status === "all" || e.status === status);
  }), [q, day, counter, status]);
  const set = (f: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { f(e.target.value); setPage(1); };
  return (
    <>
      <Notice>Demonstration data. A barcode identifies an attendee and is not a one-time ticket: every accepted scan is its own entry. Try searching <b>ATT-1003</b>. The backend is the source of truth in production.</Notice>
      <div className="card">
        <div className="flex flex-wrap gap-3 p-4">
          <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input !pl-9" placeholder="Search attendee ID, name or barcode" aria-label="Search scan records" value={q} onChange={set(setQ)} /></div>
          <select className="input !w-auto" aria-label="Event day" value={day} onChange={set(setDay)}><option value="all">All days</option><option value="1">Day 1</option><option value="2">Day 2</option></select>
          <select className="input !w-auto" aria-label="Counter" value={counter} onChange={set(setCounter)}><option value="all">All counters</option>{counters.map((c) => <option key={c.id}>{c.id}</option>)}</select>
          <select className="input !w-auto" aria-label="Status" value={status} onChange={set(setStatus)}><option value="all">All statuses</option><option>Accepted</option><option>Invalid</option></select>
        </div>
        <Table loading={loading} rows={rows.slice((page - 1) * size, page * size)} rowKey={(e) => e.id} cols={[
          { header: "Entry ID", cell: (e) => e.id }, { header: "Attendee ID", cell: (e) => e.attendeeId ?? "—" }, { header: "Attendee", cell: (e) => e.attendeeName ?? "Unknown" },
          { header: "Barcode", cell: (e) => <code className="text-xs">{e.barcode}</code> }, { header: "Day", cell: (e) => `Day ${e.day}` }, { header: "Counter", cell: (e) => e.counterId },
          { header: "Operator", cell: (e) => e.operator }, { header: "Timestamp", cell: (e) => fmtTime(e.timestamp) }, { header: "Status", cell: (e) => <Badge value={e.status} /> },
          { header: "", cell: (e) => <button className="btn !py-1" onClick={() => setSel(e)}>Details</button> }]} />
        <Pagination total={rows.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
      </div>
      {sel && (
        <Modal title={`Entry ${sel.id}`} onClose={() => setSel(null)}>
          <Detail rows={[["Status", <Badge key="s" value={sel.status} />], ["Timestamp (Asia/Kolkata)", fmtTime(sel.timestamp)], ["Attendee", sel.attendeeName ?? "Unknown"], ["Attendee ID", sel.attendeeId ?? "—"], ["Barcode (Code 128)", <code key="b">{sel.barcode}</code>], ["Event day", `Day ${sel.day}`], ["Counter", sel.counterId], ["Operator", sel.operator], ["Reason", sel.reason ?? "Not applicable"]]} />
        </Modal>)}
    </>
  );
}
