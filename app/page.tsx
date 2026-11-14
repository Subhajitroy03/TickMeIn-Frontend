"use client";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "@/components/AppProvider";
import { Badge, Notice, Stat, Table, useDelay } from "@/components/ui";
import { entries, overviewSummary as s, TOTAL_REGISTERED } from "@/lib/data";
import { fmtDate, fmtTime } from "@/lib/format";

export default function Overview() {
  const { settings, counters } = useApp();
  const loading = useDelay();
  const recent = entries.slice(0, 8);
  return (
    <>
      <Notice>Demonstration data. Figures are sample values for the presentation, not live event data.</Notice>
      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="flex items-center gap-2"><h2 className="font-semibold text-slate-900">{settings.name}</h2><Badge value={settings.status} /></div>
          <p className="mt-1 text-sm text-slate-500">{fmtDate(settings.start)} – {fmtDate(settings.end)} · {settings.timezone} · Barcode format: Code 128</p>
        </div>
        <Link href="/settings" className="btn">Change event status</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total registered attendees" value={TOTAL_REGISTERED} />
        <Stat label="Total entries today" value={s.entriesToday} hint="Day 2, accepted scans" />
        <Stat label="Unique attendees checked in" value={s.uniqueToday} hint="Distinct attendee IDs today" />
        <Stat label="Active counters" value={`${counters.filter((c) => c.status === "Active").length} / ${counters.length}`} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Entries by hour, Day 2</h3>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.hourlyToday}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="hour" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="entries" fill="#4f46e5" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-4">
          <h3 className="text-sm font-semibold text-slate-900">Entry summary by day</h3>
          <div className="mt-3 divide-y divide-slate-100">
            {s.days.map((d) => (
              <div key={d.day} className="flex items-center justify-between py-3">
                <div><div className="text-sm font-medium text-slate-800">Day {d.day} <span className="font-normal text-slate-500">· {fmtDate(d.date)}</span></div><div className="text-xs text-slate-500">{d.note}</div></div>
                <div className="text-right"><div className="text-sm font-semibold">{d.entries} entries</div><div className="text-xs text-slate-500">{d.unique} unique</div></div>
              </div>))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Unique attendees across the event: <b className="text-slate-700">{s.uniqueAcrossEvent}</b>, counted by distinct attendee ID rather than adding daily totals.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between px-4 pt-4"><h3 className="text-sm font-semibold text-slate-900">Recent scan activity</h3><Link href="/scans" className="text-sm text-indigo-600 hover:underline">View all</Link></div>
          <Table loading={loading} rows={recent} rowKey={(e) => e.id} cols={[
            { header: "Time", cell: (e) => fmtTime(e.timestamp) }, { header: "Attendee", cell: (e) => e.attendeeName ?? "Unknown" },
            { header: "Counter", cell: (e) => e.counterId }, { header: "Status", cell: (e) => <Badge value={e.status} /> }]} />
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-900">Counter activity</h3><Link href="/counters" className="text-sm text-indigo-600 hover:underline">Manage</Link></div>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {counters.map((c) => (
              <div key={c.id} title={`${c.id}: ${c.status}`} className={`rounded border py-1.5 text-center text-xs font-medium ${c.status === "Active" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-500"}`}>{c.id.slice(-2)}</div>))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Green: active · Grey: inactive</p>
        </div>
      </div>
    </>
  );
}
