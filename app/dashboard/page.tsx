"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Layers,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, BrandLoader, Stat, Table } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import * as api from "@/lib/api";
import type { ReportSummaryData } from "@/lib/types";

export default function DashboardPage() {
  const { event, events, eventLoading, counters, totalAttendees, admin } =
    useApp();
  const [selectedEventId, setSelectedEventId] = useState<string>("all");
  const [summary, setSummary] = useState<ReportSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);

  const canViewReports = hasPermission(admin, "reports:view");
  const canCreateEvent = hasPermission(admin, "events:create");
  const canAccessEventsSection = hasAnyPermission(admin, [
    "events:view",
    "events:create",
    "events:update",
    "events:manage",
  ]);
  const eventNameById = new Map(events.map((ev) => [ev.id, ev.eventName]));

  const fetchSummary = async (targetEventId = selectedEventId) => {
    if (!canViewReports) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setForbiddenError(null);
    try {
      const data = await api.getReportSummary(
        targetEventId !== "all" ? targetEventId : undefined
      );
      setSummary(data);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary(selectedEventId);
  }, [selectedEventId, canViewReports]);

  if (!canViewReports || forbiddenError) {
    return (
      <AccessDenied
        sectionName="Overview"
        message={forbiddenError || undefined}
      />
    );
  }

  const selectedEventObj =
    selectedEventId !== "all"
      ? events.find((ev) => ev.id === selectedEventId)
      : undefined;
  const activeOrSelectedEvent = selectedEventObj || summary?.event || event;
  const eventName = activeOrSelectedEvent?.eventName || "No Active Event";
  const eventDate = activeOrSelectedEvent?.eventDate || activeOrSelectedEvent?.day1Date || "";
  const eventStatus = activeOrSelectedEvent?.status || "INACTIVE";
  const eventTimezone = activeOrSelectedEvent?.timezone || "Asia/Kolkata";

  const totalRegistered = summary?.attendees?.totalRegistered ?? totalAttendees;
  const totalEntries = summary?.entries?.total ?? 0;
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
      {eventLoading && !event && !summary?.event && events.length === 0 ? (
        <div className="card flex items-center justify-center p-4">
          <BrandLoader compact label="Loading event details..." />
        </div>
      ) : events.length === 0 && !activeOrSelectedEvent ? (
        <div className="card flex flex-wrap items-center justify-between gap-6 border-[#9ef587]/25 bg-[#9ef587]/10 p-8">
          <div className="flex items-center gap-3">
            <CalendarPlus className="h-6 w-6 text-[#9ef587]" />
            <h2 className="text-2xl font-semibold text-white">No Event Configured</h2>
          </div>
          {(canCreateEvent || canAccessEventsSection) && (
            <Link href="/settings" className="btn btn-primary px-5 py-2.5 text-sm">
              Create Event Now
            </Link>
          )}
        </div>
      ) : (
        <div className="card flex flex-wrap items-center justify-between gap-6 p-7" data-tour="overview-header">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-bold tracking-tight text-white">{eventName}</h2>
              <Badge value={eventStatus} />
            </div>
            <p className="mt-2.5 text-sm font-medium text-zinc-400">
              {eventDate ? fmtDate(eventDate) : "—"} · {eventTimezone}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {events.length > 0 && (
              <select
                className="input !w-auto text-xs"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                aria-label="Filter Overview by Event"
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => fetchSummary(selectedEventId)}
              className="btn px-3.5 py-2 text-sm"
              title="Refresh overview metrics"
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canAccessEventsSection && (
              <Link href="/settings" className="btn px-4 py-2 text-sm">
                Manage Events
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Primary Stat Metrics Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" data-tour="overview-stats">
        <Stat
          className="p-6"
          label="Total Registered"
          value={totalRegistered}
        />

        <Stat
          className="p-6"
          label="Total Entries"
          value={totalEntries}
        />

        <Stat
          className="p-6"
          label="Unique Attendees"
          value={uniqueAttendees}
        />

        <Stat
          className="p-6"
          label="Scan Outcome"
          value={
            <span className="flex items-baseline gap-2">
              <span className="text-[#9ef587]">{acceptedAttempts}</span>
              <span className="text-2xl text-zinc-600">/</span>
              <span className="text-rose-400">{rejectedAttempts}</span>
            </span>
          }
          hint={`${acceptedAttempts} accepted · ${rejectedAttempts} rejected`}
        />

        <Stat
          className="p-6"
          label="Counters"
          value={
            <span className="flex items-baseline gap-2">
              <span className="text-[#9ef587]">{activeCounters}</span>
              <span className="text-2xl text-zinc-600">/</span>
              <span className="text-zinc-400">{inactiveCounters}</span>
            </span>
          }
          hint={`${activeCounters} active · ${totalCounters} total`}
        />
      </div>

      {/* Counter-wise Overview Table */}
      <div className="card overflow-hidden">
        <Table
          loading={loading}
          rows={summary?.counterWise || []}
          rowKey={(r) => r.id || r.counterId}
          collapsibleToolbar
          showCount={false}
          headerTitle={
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#9ef587]" />
              Counter-wise Breakdown
            </h3>
          }
          headerAction={
            <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300">
              {summary?.counterWise?.length || 0} counters
            </span>
          }
          empty="No counter activity recorded yet."
          cols={[
            {
              header: "Counter ID",
              cell: (r) => (
                <div>
                  <div className="font-semibold text-zinc-100 text-sm">{r.counterId}</div>
                  <div className="font-mono text-xs text-zinc-400">{r.deviceId}</div>
                </div>
              ),
            },
            {
              header: "Operator",
              cell: (r) => <span className="text-xs font-medium text-zinc-300">{r.operator}</span>,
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
                <span className="font-semibold text-[#9ef587] text-sm">{r.entries}</span>
              ),
            },
            {
              header: "Unique Attendees",
              cell: (r) => <span className="text-xs text-zinc-200 font-medium">{r.uniqueAttendees}</span>,
            },
            {
              header: "Rejected Scans",
              cell: (r) => (
                <span
                  className={`text-xs font-semibold ${
                    r.rejectedAttempts > 0 ? "text-rose-400" : "text-zinc-500"
                  }`}
                >
                  {r.rejectedAttempts}
                </span>
              ),
            },
            {
              header: "Last Entry",
              cell: (r) => (
                <span className="text-xs font-mono text-zinc-400">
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
          <Table
            loading={loading}
            rows={summary?.recentActivity || []}
            rowKey={(r) => r.id}
            collapsibleToolbar
            showCount={false}
            headerTitle={
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#9ef587]" />
                Recent Check-ins
              </h3>
            }
            headerAction={
              <Link
                href="/scans"
                className="text-xs font-semibold text-[#9ef587] hover:text-[#b8fba7] transition-colors"
              >
                View all →
              </Link>
            }
            empty="No recent check-in activities recorded."
            cols={[
              {
                header: "Time",
                cell: (r) => (
                  <span className="text-xs font-mono text-zinc-400">{fmtTime(r.scannedAt)}</span>
                ),
              },
              {
                header: "Order ID",
                cell: (r) => (
                  <code className="rounded-lg border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 font-mono text-xs font-semibold text-zinc-100">
                    {r.orderId}
                  </code>
                ),
              },
              {
                header: "Attendee",
                cell: (r) => (
                  <span className="text-xs font-semibold text-zinc-100">{r.attendeeName}</span>
                ),
              },
              {
                header: "Event",
                cell: (r) => (
                  <span className="text-xs text-zinc-300">
                    {r.eventName || (r.eventId ? eventNameById.get(r.eventId) : undefined) || "—"}
                  </span>
                ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div className="text-xs">
                    <span className="font-medium text-zinc-200">{r.counterId}</span>
                    <span className="text-zinc-400 ml-1">({r.operator})</span>
                  </div>
                ),
              },
            ]}
          />
        </div>

        {/* Recent Invalid Attempts */}
        <div className="card overflow-hidden">
          <Table
            loading={loading}
            rows={summary?.recentInvalidAttempts || []}
            rowKey={(r) => r.id}
            collapsibleToolbar
            showCount={false}
            headerTitle={
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                Recent Rejected Scans
              </h3>
            }
            headerAction={
              <Link
                href="/scans"
                className="text-xs font-semibold text-[#9ef587] hover:text-[#b8fba7] transition-colors"
              >
                View all →
              </Link>
            }
            empty="No invalid scan attempts recorded."
            cols={[
              {
                header: "Time",
                cell: (r) => (
                  <span className="text-xs font-mono text-zinc-400">{fmtTime(r.attemptedAt)}</span>
                ),
              },
              {
                header: "Submitted Order ID",
                cell: (r) => (
                  <code className="rounded-lg border border-rose-400/25 bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-rose-300">
                    {r.submittedOrderId}
                  </code>
                ),
              },
              {
                header: "Reason / Status",
                cell: (r) => (
                  <div className="text-xs">
                    <div className="font-semibold text-rose-300">{r.status}</div>
                    {r.rejectionReason && (
                      <div className="text-zinc-400 text-xs">{r.rejectionReason}</div>
                    )}
                  </div>
                ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div className="text-xs">
                    <span className="font-medium text-zinc-200">{r.counterId}</span>
                    <span className="text-zinc-400 ml-1">({r.operator})</span>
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
