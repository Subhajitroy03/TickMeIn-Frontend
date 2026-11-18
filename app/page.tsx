"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Stat, Table } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import * as api from "@/lib/api";
import type { ReportSummaryData } from "@/lib/types";

export default function Overview() {
  const { event, eventLoading, eventNotFound, settings, counters, counterSummary, totalAttendees, admin } =
    useApp();
  const [summary, setSummary] = useState<ReportSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const isModerator = admin?.role === "moderator";

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const data = await api.getReportSummary();
      setSummary(data);
    } catch {
      // Fallback silently to AppProvider context
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const eventName = summary?.event?.eventName || event?.eventName || settings.name;
  const day1Date = summary?.event?.day1Date || event?.day1Date;
  const day2Date = summary?.event?.day2Date || event?.day2Date;
  const eventStatus = summary?.event?.status || event?.status || settings.status;
  const eventTimezone = summary?.event?.timezone || event?.timezone || settings.timezone;

  const totalRegistered = summary?.attendees?.totalRegistered ?? totalAttendees;
  const totalEntries = summary?.entries?.total ?? 0;
  const day1Entries = summary?.entries?.day1 ?? 0;
  const day2Entries = summary?.entries?.day2 ?? 0;
  const uniqueAttendees = summary?.entries?.uniqueAttendees ?? 0;

  const acceptedAttempts = summary?.attempts?.accepted ?? 0;
  const rejectedAttempts = summary?.attempts?.rejected ?? 0;
  const totalAttempts = summary?.attempts?.total ?? 0;

  const activeCounters = summary?.counters?.active ?? 0;
  const inactiveCounters = summary?.counters?.inactive ?? 0;
  const totalCounters = summary?.counters?.total ?? counters.length;
  const enabledCounters = summary?.counters?.enabled ?? 0;

  return (
    <div className="space-y-8 pb-10">
      {/* Event Header Card */}
      {eventLoading && !event && !eventNotFound ? (
        <div className="card flex items-center justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          <span className="ml-3 text-sm text-slate-500">Loading event details...</span>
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
              <h2 className="text-3xl font-semibold text-slate-900">{eventName}</h2>
              <Badge value={eventStatus} />
            </div>
            <p className="mt-3 text-base text-slate-500">
              {day1Date ? fmtDate(day1Date) : "—"} – {day2Date ? fmtDate(day2Date) : "—"} ·{" "}
              {eventTimezone} · Barcode format: Code 128
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchSummary}
              className="btn px-3 py-2 text-sm inline-flex items-center gap-1.5"
              title="Refresh overview metrics"
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {!isModerator && (
              <Link href="/settings" className="btn px-4 py-2 text-base">
                Manage Event Settings
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Primary Stat Metrics Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Stat
          className="p-6"
          label="Total Registered"
          value={totalRegistered}
          hint="Registered attendee roster"
        />

        <Stat
          className="p-6"
          label="Total Entries"
          value={totalEntries}
          hint={`Day 1: ${day1Entries} · Day 2: ${day2Entries}`}
        />

        <Stat
          className="p-6"
          label="Unique Attendees"
          value={uniqueAttendees}
          hint="Distinct attendees checked in"
        />

        <Stat
          className="p-6"
          label="Scan Outcome"
          value={
            <span className="flex items-baseline gap-2">
              <span className="text-emerald-600">{acceptedAttempts}</span>
              <span className="text-2xl text-slate-400">/</span>
              <span className="text-red-600">{rejectedAttempts}</span>
            </span>
          }
          hint={`${acceptedAttempts} accepted · ${rejectedAttempts} rejected`}
        />

        <Stat
          className="p-6"
          label="Counters"
          value={
            <span className="flex items-baseline gap-2">
              <span className="text-emerald-600">{activeCounters}</span>
              <span className="text-2xl text-slate-400">/</span>
              <span className="text-slate-600">{inactiveCounters}</span>
            </span>
          }
          hint={`${activeCounters} active · ${inactiveCounters} inactive (${totalCounters} total)`}
        />
      </div>

      {/* Counter-wise Overview Table */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" />
              Counter-wise Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live operational status, admitted entries, and rejected scans per counter
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {summary?.counterWise?.length || 0} counters active / configured
          </span>
        </div>
        <Table
          loading={loading}
          rows={summary?.counterWise || []}
          rowKey={(r) => r.id || r.counterId}
          empty="No counter activity recorded yet."
          cols={[
            {
              header: "Counter ID",
              cell: (r) => (
                <div>
                  <div className="font-semibold text-slate-900 text-sm">{r.counterId}</div>
                  <div className="font-mono text-xs text-slate-400">{r.deviceId}</div>
                </div>
              ),
            },
            {
              header: "Operator",
              cell: (r) => <span className="text-xs font-medium text-slate-700">{r.operator}</span>,
            },
            {
              header: "Status",
              cell: (r) => (
                <div className="flex items-center gap-1.5">
                  <Badge value={r.liveStatus} />
                  <Badge value={r.isEnabled ? "Enabled" : "Disabled"} />
                </div>
              ),
            },
            {
              header: "Accepted Entries",
              cell: (r) => (
                <span className="font-semibold text-emerald-700 text-sm">{r.entries}</span>
              ),
            },
            {
              header: "Day 1 / Day 2",
              cell: (r) => (
                <span className="text-xs text-slate-600 font-medium">
                  {r.day1Entries} / {r.day2Entries}
                </span>
              ),
            },
            {
              header: "Unique Attendees",
              cell: (r) => <span className="text-xs text-slate-700 font-medium">{r.uniqueAttendees}</span>,
            },
            {
              header: "Rejected Scans",
              cell: (r) => (
                <span
                  className={`text-xs font-semibold ${
                    r.rejectedAttempts > 0 ? "text-red-600" : "text-slate-400"
                  }`}
                >
                  {r.rejectedAttempts}
                </span>
              ),
            },
            {
              header: "Last Entry",
              cell: (r) => (
                <span className="text-xs font-mono text-slate-500">
                  {fmtTime(r.lastEntryAt ?? null)}
                </span>
              ),
            },
          ]}
        />
      </div>

      {/* Grid: Recent Activity & Recent Invalid Attempts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Check-in Activity */}
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                Recent Check-in Activity
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest successful entries admitted across counters
              </p>
            </div>
            <Link
              href="/scans"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              View all scans →
            </Link>
          </div>
          <Table
            loading={loading}
            rows={summary?.recentActivity || []}
            rowKey={(r) => r.id}
            empty="No recent check-in activities recorded."
            cols={[
              {
                header: "Time",
                cell: (r) => (
                  <span className="text-xs font-mono text-slate-600">{fmtTime(r.scannedAt)}</span>
                ),
              },
              {
                header: "Order ID",
                cell: (r) => (
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                    {r.orderId}
                  </code>
                ),
              },
              {
                header: "Attendee",
                cell: (r) => (
                  <span className="text-xs font-semibold text-slate-900">{r.attendeeName}</span>
                ),
              },
              {
                header: "Day",
                cell: (r) => (
                  <span className="text-xs text-slate-600">
                    {r.eventDay === "DAY_1" ? "Day 1" : r.eventDay === "DAY_2" ? "Day 2" : r.eventDay || "—"}
                  </span>
                ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div className="text-xs">
                    <span className="font-medium text-slate-800">{r.counterId}</span>
                    <span className="text-slate-400 ml-1">({r.operator})</span>
                  </div>
                ),
              },
            ]}
          />
        </div>

        {/* Recent Invalid Attempts */}
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-red-600" />
                Recent Invalid Scan Attempts
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest failed, duplicate, or rejected scans
              </p>
            </div>
            <Link
              href="/scans"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              View scan records →
            </Link>
          </div>
          <Table
            loading={loading}
            rows={summary?.recentInvalidAttempts || []}
            rowKey={(r) => r.id}
            empty="No invalid scan attempts recorded."
            cols={[
              {
                header: "Time",
                cell: (r) => (
                  <span className="text-xs font-mono text-slate-600">{fmtTime(r.attemptedAt)}</span>
                ),
              },
              {
                header: "Submitted Order ID",
                cell: (r) => (
                  <code className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-red-800">
                    {r.submittedOrderId}
                  </code>
                ),
              },
              {
                header: "Reason / Status",
                cell: (r) => (
                  <div className="text-xs">
                    <div className="font-semibold text-red-700">{r.status}</div>
                    {r.rejectionReason && (
                      <div className="text-slate-400 text-xs">{r.rejectionReason}</div>
                    )}
                  </div>
                ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div className="text-xs">
                    <span className="font-medium text-slate-800">{r.counterId}</span>
                    <span className="text-slate-400 ml-1">({r.operator})</span>
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
