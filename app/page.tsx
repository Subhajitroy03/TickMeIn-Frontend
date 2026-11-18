"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Loader2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import * as api from "@/lib/api";
import type { ReportSummaryData } from "@/lib/types";

export default function Overview() {
  const { event, eventLoading, eventNotFound, settings, counters, counterSummary, totalAttendees, admin } =
    useApp();
  const [summary, setSummary] = useState<ReportSummaryData | null>(null);
  const isModerator = admin?.role === "moderator";

  useEffect(() => {
    let active = true;
    api
      .getReportSummary()
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        // Fallback silently to AppProvider context
      });
    return () => {
      active = false;
    };
  }, []);

  const registeredCount = summary?.attendees?.totalRegistered ?? totalAttendees;
  const totalEntriesCount =
    summary?.attempts?.accepted !== undefined
      ? summary.attempts.accepted
      : (summary?.entries?.total ?? 0);
  const uniqueCount =
    totalEntriesCount === 0
      ? 0
      : (summary?.entries?.uniqueAttendees ?? 0);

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
          {!isModerator && (
            <Link href="/settings" className="btn btn-primary px-5 py-2.5 text-base">
              Create Event Now
            </Link>
          )}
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
          {!isModerator && (
            <div className="flex gap-2">
              <Link href="/settings" className="btn px-4 py-2 text-base">
                Manage Event Settings
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat className="p-8" label="Total registered attendees" value={registeredCount} />
        <Stat
          className="p-8"
          label="Total accepted entries"
          value={totalEntriesCount}
          hint={
            summary?.attempts?.accepted !== undefined
              ? `${summary.attempts.accepted} accepted scan attempts`
              : summary
                ? `Day 1: ${summary.entries.day1} · Day 2: ${summary.entries.day2}`
                : "Accepted check-in scans"
          }
        />
        <Stat
          className="p-8"
          label="Unique attendees checked in"
          value={uniqueCount}
          hint="Distinct attendee orders admitted"
        />
        <Stat
          className="p-8"
          label="Active counters"
          value={
            summary?.counters
              ? `${summary.counters.active} / ${summary.counters.total}`
              : counterSummary
                ? `${counterSummary.active} / ${counterSummary.enabled + counterSummary.disabled}`
                : `${counters.filter((c) => c.liveStatus === "ACTIVE").length} / ${counters.length}`
          }
          hint={
            summary?.counters
              ? `${summary.counters.enabled} enabled`
              : counterSummary
                ? `${counterSummary.enabled} enabled`
                : undefined
          }
        />
      </div>
    </div>
  );
}
