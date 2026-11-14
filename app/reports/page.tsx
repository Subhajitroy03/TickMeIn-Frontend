"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Notice, Pagination, Stat, Table } from "@/components/ui";
import { entries } from "@/lib/data";
import { fmtTime } from "@/lib/format";
import { downloadCSV, downloadXLSX, type Row } from "@/lib/export";

const CATS = ["Overview", "Day 1 Entries", "Day 2 Entries", "Consolidated Entries", "Counter Summary", "Attendee Summary", "Rejected Attempts"] as const;
type Cat = (typeof CATS)[number];
const entryRow = (e: (typeof entries)[number]): Row => ({ "Entry ID": e.id, "Attendee ID": e.attendeeId ?? "", "Attendee Name": e.attendeeName ?? "", Barcode: e.barcode, "Event Day": `Day ${e.day}`, Counter: e.counterId, Operator: e.operator, Timestamp: fmtTime(e.timestamp), Status: e.status, Reason: e.reason ?? "" });

export default function Reports() {
  const { toast, counters } = useApp();
  const [cat, setCat] = useState<Cat>("Consolidated Entries");
  const [day, setDay] = useState("all"), [counter, setCounter] = useState("all"), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [page, setPage] = useState(1), [busy, setBusy] = useState(false);
  const forcedDay = cat === "Day 1 Entries" ? 1 : cat === "Day 2 Entries" ? 2 : null;
  const effDay = forcedDay ?? (day === "all" ? null : +day);

  const { base, accepted, rows } = useMemo(() => {
    const base = entries.filter((e) => (effDay === null || e.day === effDay) && (counter === "all" || e.counterId === counter)
      && (!from || e.timestamp.slice(0, 16) >= from) && (!to || e.timestamp.slice(0, 16) <= to));
    const accepted = base.filter((e) => e.status === "Accepted");
    const uniq = (a: typeof entries) => new Set(a.map((e) => e.attendeeId)).size;
    let rows: Row[] = [];
    if (cat === "Overview") rows = [
      { Metric: "Accepted entries", Value: accepted.length }, { Metric: "Rejected attempts", Value: base.length - accepted.length },
      { Metric: "Unique attendees (distinct IDs)", Value: uniq(accepted) }, { Metric: "Counters used", Value: new Set(base.map((e) => e.counterId)).size },
      { Metric: "Day 1 accepted entries", Value: accepted.filter((e) => e.day === 1).length }, { Metric: "Day 2 accepted entries", Value: accepted.filter((e) => e.day === 2).length }];
    else if (cat === "Rejected Attempts") rows = base.filter((e) => e.status === "Invalid").map(entryRow);
    else if (cat === "Counter Summary") rows = counters.filter((c) => counter === "all" || (c.counterId || c.id) === counter).map((c) => {
      const b = base.filter((e) => e.counterId === (c.counterId || c.id)), a = b.filter((e) => e.status === "Accepted");
      return { Counter: c.counterId || c.id, Device: c.deviceId, Operator: c.assignedOperator || "—", "Accepted Entries": a.length, "Rejected Attempts": b.length - a.length, "Unique Attendees": uniq(a), "Last Scan": fmtTime(b[0]?.timestamp ?? null) };
    });
    else if (cat === "Attendee Summary") {
      const m = new Map<string, typeof entries>();
      accepted.forEach((e) => m.set(e.attendeeId!, [...(m.get(e.attendeeId!) ?? []), e]));
      rows = [...m.entries()].sort().map(([id, a]) => ({ "Attendee ID": id, "Attendee Name": a[0].attendeeName ?? "", Entries: a.length, "Days Attended": [...new Set(a.map((e) => e.day))].sort().map((d) => `Day ${d}`).join(" + "), "Counters Used": new Set(a.map((e) => e.counterId)).size, "First Entry": fmtTime(a[a.length - 1].timestamp), "Last Entry": fmtTime(a[0].timestamp) }));
    } else rows = accepted.map(entryRow);
    return { base, accepted, rows };
  }, [cat, effDay, counter, from, to]);

  const cols = Object.keys(rows[0] ?? {});
  const file = `kratu-${cat.toLowerCase().replace(/\s+/g, "-")}`;
  const uniqueIds = new Set(accepted.map((e) => e.attendeeId)).size;
  const exportAs = async (kind: "csv" | "xlsx") => {
    if (!rows.length) return toast("Nothing to export for the current filters.", "error");
    setBusy(true);
    try { kind === "csv" ? downloadCSV(rows, `${file}.csv`) : await downloadXLSX(rows, `${file}.xlsx`, cat); toast(`${kind.toUpperCase()} exported (${rows.length} rows).`); }
    catch { toast("Export failed. Please try again.", "error"); } finally { setBusy(false); }
  };
  const reset = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(1); };

  return (
    <>
      <Notice>Demonstration data. Reports and exports use the sample scan records shown in this prototype.</Notice>
      <div role="tablist" aria-label="Report category" className="mb-4 flex flex-wrap gap-2">
        {CATS.map((c) => <button key={c} role="tab" aria-selected={c === cat} onClick={() => { setCat(c); setPage(1); }} className={`btn ${c === cat ? "!border-indigo-600 !bg-indigo-50 !text-indigo-700" : ""}`}>{c}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Accepted entries" value={accepted.length} /><Stat label="Rejected attempts" value={base.length - accepted.length} />
        <Stat label="Unique attendees" value={uniqueIds} hint="Distinct attendee IDs in the selection" /><Stat label="Rows in report" value={rows.length} />
      </div>
      <div className="card mt-4">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <div><label className="label" htmlFor="r-day">Event day</label>
            <select id="r-day" className="input" disabled={forcedDay !== null} title={forcedDay ? "Set by the selected report" : undefined} value={effDay ?? "all"} onChange={(e) => reset(setDay)(e.target.value)}><option value="all">All days</option><option value="1">Day 1</option><option value="2">Day 2</option></select></div>
          <div><label className="label" htmlFor="r-ctr">Counter</label>
            <select id="r-ctr" className="input" value={counter} onChange={(e) => reset(setCounter)(e.target.value)}>
              <option value="all">All counters</option>
              {counters.map((c) => (
                <option key={c.id} value={c.counterId || c.id}>
                  {c.counterId || c.id}
                </option>
              ))}
            </select></div>
          <div><label className="label" htmlFor="r-from">From</label><input id="r-from" type="datetime-local" className="input" min="2026-11-20T00:00" max="2026-11-21T23:59" value={from} onChange={(e) => reset(setFrom)(e.target.value)} /></div>
          <div><label className="label" htmlFor="r-to">To</label><input id="r-to" type="datetime-local" className="input" min="2026-11-20T00:00" max="2026-11-21T23:59" value={to} onChange={(e) => reset(setTo)(e.target.value)} /></div>
          <div className="ml-auto flex gap-2">
            <button className="btn" disabled={busy} onClick={() => exportAs("csv")}><Download className="h-4 w-4" />Export CSV</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => exportAs("xlsx")}><Download className="h-4 w-4" />Export Excel</button>
          </div>
        </div>
        <Table rows={rows.slice((page - 1) * 10, page * 10)} rowKey={(r) => JSON.stringify(r)} empty="No data for the current filters. Widen the date range or choose another counter."
          cols={cols.map((c) => ({ header: c, cell: (r: Row) => r[c] }))} />
        <Pagination total={rows.length} page={page} size={10} onPage={setPage} />
      </div>
    </>
  );
}
