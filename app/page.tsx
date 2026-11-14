"use client";

import Link from "next/link";
import { CalendarPlus, Loader2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Stat } from "@/components/ui";
import { overviewSummary as s } from "@/lib/data";
import { fmtDate } from "@/lib/format";

export default function Overview() {
  const { event, eventLoading, eventNotFound, settings, counters, counterSummary, totalAttendees } = useApp();

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col justify-center gap-8">
      {eventLoading && !event && !eventNotFound ? (
        <div className="card flex items-center justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          <span className="ml-3 text-sm text-slate-500">Loading....</span>
        </div>
      ) : eventNotFound ? (
        <div className="card flex flex-wrap items-center justify-between gap-6 border-indigo-200 bg-indigo-50/50 p-8">
          <div>
            <div className="flex items-center gap-2.5">
              <CalendarPlus className="h-6 w-6 text-indigo-600" />
              <h2 className="text-2xl font-semibold text-slate-900">No Event Configured</h2>
            </div>
            <p className="mt-2 text-base text-slate-600">
              There is currently no event created in the system. Create an event to begin check-in operations.
            </p>
          </div>
          <Link href="/settings" className="btn btn-primary px-5 py-2.5 text-base">
            Create Event Now
          </Link>
        </div>
      ) : (
        <div className="card flex flex-wrap items-center justify-between gap-6 p-8">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-semibold text-slate-900">{event?.eventName || settings.name}</h2>
              <Badge value={event?.status || settings.status} />
            </div>
            <p className="mt-3 text-base text-slate-500">
              {event?.day1Date ? fmtDate(event.day1Date) : "—"} –{" "}
              {event?.day2Date ? fmtDate(event.day2Date) : "—"} ·{" "}
              {event?.timezone || settings.timezone} · Barcode format: Code 128
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/settings" className="btn px-4 py-2 text-base">
              Manage Event Settings
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat className="p-8" label="Total registered attendees" value={totalAttendees} />
        <Stat className="p-8" label="Total entries today" value={s.entriesToday} hint="Day 2, accepted scans" />
        <Stat className="p-8" label="Unique attendees checked in" value={s.uniqueToday} hint="Distinct attendee IDs today" />
        <Stat
          className="p-8"
          label="Active counters"
          value={
            counterSummary
              ? `${counterSummary.active} / ${counterSummary.enabled + counterSummary.disabled}`
              : `${counters.filter((c) => c.liveStatus === "ACTIVE").length} / ${counters.length}`
          }
          hint={counterSummary ? `${counterSummary.enabled} enabled` : undefined}
        />
      </div>
    </div>
  );
}
