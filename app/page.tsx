"use client";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Badge, Stat } from "@/components/ui";
import { overviewSummary as s, TOTAL_REGISTERED } from "@/lib/data";
import { fmtDate } from "@/lib/format";

export default function Overview() {
  const { settings, counters } = useApp();
  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col justify-center gap-8">
      <div className="card flex flex-wrap items-center justify-between gap-6 p-8">
        <div>
          <div className="flex items-center gap-3"><h2 className="text-3xl font-semibold text-slate-900">{settings.name}</h2><Badge value={settings.status} /></div>
          <p className="mt-3 text-base text-slate-500">{fmtDate(settings.start)} – {fmtDate(settings.end)} · {settings.timezone} · Barcode format: Code 128</p>
        </div>
        <Link href="/settings" className="btn px-4 py-2 text-base">Change event status</Link>
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat className="p-8" label="Total registered attendees" value={TOTAL_REGISTERED} />
        <Stat className="p-8" label="Total entries today" value={s.entriesToday} hint="Day 2, accepted scans" />
        <Stat className="p-8" label="Unique attendees checked in" value={s.uniqueToday} hint="Distinct attendee IDs today" />
        <Stat className="p-8" label="Active counters" value={`${counters.filter((c) => c.status === "Active").length} / ${counters.length}`} />
      </div>
    </div>
  );
}
