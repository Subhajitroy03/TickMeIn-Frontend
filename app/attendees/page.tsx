"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, Detail, Modal, Notice, Pagination, Table, useDelay } from "@/components/ui";
import { attendeesWithStats, entries, TOTAL_REGISTERED } from "@/lib/data";
import { fmtTime } from "@/lib/format";
import type { AttendeeWithStats } from "@/lib/types";

export default function Attendees() {
  const [q, setQ] = useState(""), [status, setStatus] = useState("all"), [page, setPage] = useState(1), [size, setSize] = useState(10);
  const [sel, setSel] = useState<AttendeeWithStats | null>(null);
  const loading = useDelay();
  const rows = useMemo(() => attendeesWithStats.filter((a) => {
    const t = q.trim().toLowerCase();
    return (!t || [a.name, a.id, a.barcode].some((v) => v.toLowerCase().includes(t))) && (status === "all" || a.status === status);
  }), [q, status]);
  const view = rows.slice((page - 1) * size, page * size);
  const history = sel ? entries.filter((e) => e.attendeeId === sel.id) : [];
  return (
    <>
      <Notice>Demonstration data. {TOTAL_REGISTERED} attendees are registered; this prototype lists a representative sample of {attendeesWithStats.length}.</Notice>
      <div className="card">
        <div className="flex flex-wrap gap-3 p-4">
          <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input !pl-9" placeholder="Search name, attendee ID or barcode" aria-label="Search attendees" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <select className="input !w-auto" aria-label="Presence status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="all">All statuses</option><option>Present</option><option>Absent</option></select>
        </div>
        <Table loading={loading} rows={view} rowKey={(a) => a.id} cols={[
          { header: "Attendee ID", cell: (a) => a.id }, { header: "Full name", cell: (a) => <span className="font-medium text-slate-900">{a.name}</span> },
          { header: "Email", cell: (a) => a.email }, { header: "Barcode value", cell: (a) => <code className="text-xs">{a.barcode}</code> },
          { header: "Presence", cell: (a) => <Badge value={a.status} /> }, { header: "Entries", cell: (a) => a.entryCount },
          { header: "Last entry", cell: (a) => fmtTime(a.lastEntry) },
          { header: "", cell: (a) => <button className="btn !py-1" onClick={() => setSel(a)}>View</button> }]} />
        <Pagination total={rows.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
      </div>
      {sel && (
        <Modal wide title={sel.name} onClose={() => setSel(null)}>
          <Detail rows={[["Attendee ID", sel.id], ["Presence", <Badge key="s" value={sel.status} />], ["Email", sel.email], ["Barcode (Code 128)", <code key="b">{sel.barcode}</code>], ["Accepted entries", sel.entryCount], ["Last entry", fmtTime(sel.lastEntry)]]} />
          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-900">Entry history</h3>
          <div className="rounded border border-slate-200">
            <Table rows={history} rowKey={(e) => e.id} empty="No scans recorded for this attendee." cols={[
              { header: "Entry", cell: (e) => e.id }, { header: "Day", cell: (e) => `Day ${e.day}` }, { header: "Counter", cell: (e) => e.counterId },
              { header: "Time", cell: (e) => fmtTime(e.timestamp) }, { header: "Status", cell: (e) => <Badge value={e.status} /> }]} />
          </div>
        </Modal>)}
    </>
  );
}
