"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  XCircle,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, Pagination, Stat, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import * as api from "@/lib/api";
import type {
  CheckInEntryItem,
  ConsolidatedAttendeeItem,
  CounterReportItem,
  OperatorReportItem,
  ReportSummaryData,
  ScanAttemptItem,
} from "@/lib/types";

const CATS = [
  "Overview",
  "Check-in Entries",
  "Attendee Summary",
  "Counter Summary",
  "Operator Summary",
  "Rejected Attempts",
] as const;

type Cat = (typeof CATS)[number];

export default function ReportsPage() {
  const { toast, counters, events, admin } = useApp();
  const canView = hasPermission(admin, "reports:view");
  const eventNameById = new Map(events.map((ev) => [ev.id, ev.eventName]));

  const [cat, setCat] = useState<Cat>("Overview");

  // Filters
  const [eventId, setEventId] = useState<string>("all");
  const [counterId, setCounterId] = useState<string>("all");
  const [operator, setOperator] = useState<string>("");
  const [orderId, setOrderId] = useState<string>("");
  const [status, setStatus] = useState<string>("all");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Pagination
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // States per report type
  const [summaryData, setSummaryData] = useState<ReportSummaryData | null>(null);
  const [entriesData, setEntriesData] = useState<{
    items: CheckInEntryItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [consolidatedData, setConsolidatedData] = useState<{
    items: ConsolidatedAttendeeItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [counterReports, setCounterReports] = useState<CounterReportItem[]>([]);
  const [operatorReports, setOperatorReports] = useState<OperatorReportItem[]>([]);
  const [rejectedAttemptsData, setRejectedAttemptsData] = useState<{
    items: ScanAttemptItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });

  // Status & loading
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);

  const effectiveEventId = eventId === "all" ? undefined : eventId;

  // Fetch report data based on active category
  const loadReport = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    setForbiddenError(null);

    try {
      if (cat === "Overview") {
        const data = await api.getReportSummary(effectiveEventId);
        setSummaryData(data);
      } else if (cat === "Check-in Entries") {
        const res = await api.listCheckInEntries({
          page,
          pageSize,
          eventId: effectiveEventId,
          counterId: counterId === "all" ? undefined : counterId,
          operator: operator.trim() || undefined,
          orderId: orderId.trim() || undefined,
          from: from.trim() || undefined,
          to: to.trim() || undefined,
          sortBy: (sortBy as any) || "scannedAt",
          sortOrder,
        });
        setEntriesData({
          items: res.items,
          total: res.pagination.total,
          totalPages: res.pagination.totalPages,
        });
      } else if (cat === "Attendee Summary") {
        const res = await api.listConsolidatedAttendees({
          page,
          pageSize,
          eventId: effectiveEventId,
          orderId: orderId.trim() || undefined,
          from: from.trim() || undefined,
          to: to.trim() || undefined,
          sortBy: (sortBy as any) || "lastEntryAt",
          sortOrder,
        });
        setConsolidatedData({
          items: res.items,
          total: res.pagination.total,
          totalPages: res.pagination.totalPages,
        });
      } else if (cat === "Counter Summary") {
        const items = await api.listCounterReports({
          eventId: effectiveEventId,
          from: from.trim() || undefined,
          to: to.trim() || undefined,
        });
        setCounterReports(items);
      } else if (cat === "Operator Summary") {
        const items = await api.listOperatorReports({
          eventId: effectiveEventId,
          from: from.trim() || undefined,
          to: to.trim() || undefined,
        });
        setOperatorReports(items);
      } else if (cat === "Rejected Attempts") {
        const res = await api.listScanAttempts({
          page,
          pageSize,
          result: "REJECTED",
          status: status === "all" ? undefined : status,
          eventId: effectiveEventId,
          counterId: counterId === "all" ? undefined : counterId,
          operator: operator.trim() || undefined,
          orderId: orderId.trim() || undefined,
          from: from.trim() || undefined,
          to: to.trim() || undefined,
          sortBy: (sortBy as any) || "attemptedAt",
          sortOrder,
        });
        setRejectedAttemptsData({
          items: res.items,
          total: res.pagination.total,
          totalPages: res.pagination.totalPages,
        });
      }
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
      const msg = err instanceof Error ? err.message : "Failed to load report data";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [
    canView,
    cat,
    effectiveEventId,
    counterId,
    operator,
    orderId,
    status,
    from,
    to,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    if (canView) {
      loadReport();
    }
  }, [canView, loadReport]);

  if (!canView || forbiddenError) {
    return (
      <AccessDenied
        sectionName="Reports"
        message={forbiddenError || undefined}
      />
    );
  }

  const handleTabChange = (nextCat: Cat) => {
    setCat(nextCat);
    setPage(1);
    setSortBy("");
    setSortOrder("desc");
  };

  // Export handlers
  const handleExport = async (format: "csv" | "xlsx") => {
    setExporting(format);
    try {
      if (cat === "Check-in Entries") {
        await api.downloadCheckInEntriesExport(
          {
            eventId: effectiveEventId,
            counterId: counterId === "all" ? undefined : counterId,
            operator: operator.trim() || undefined,
            orderId: orderId.trim() || undefined,
            from: from.trim() || undefined,
            to: to.trim() || undefined,
            sortBy: (sortBy as any) || "scannedAt",
            sortOrder,
          },
          format
        );
      } else if (cat === "Attendee Summary") {
        await api.downloadConsolidatedExport(
          {
            eventId: effectiveEventId,
            orderId: orderId.trim() || undefined,
            from: from.trim() || undefined,
            to: to.trim() || undefined,
            sortBy: (sortBy as any) || "lastEntryAt",
            sortOrder,
          },
          format
        );
      } else if (cat === "Counter Summary") {
        await api.downloadCounterReportsExport(
          {
            eventId: effectiveEventId,
            from: from.trim() || undefined,
            to: to.trim() || undefined,
          },
          format
        );
      } else if (cat === "Operator Summary") {
        await api.downloadOperatorReportsExport(
          {
            eventId: effectiveEventId,
            from: from.trim() || undefined,
            to: to.trim() || undefined,
          },
          format
        );
      } else if (cat === "Rejected Attempts") {
        await api.downloadScanAttemptsExport(
          {
            result: "REJECTED",
            status: status === "all" ? undefined : status,
            eventId: effectiveEventId,
            counterId: counterId === "all" ? undefined : counterId,
            operator: operator.trim() || undefined,
            orderId: orderId.trim() || undefined,
            from: from.trim() || undefined,
            to: to.trim() || undefined,
            sortBy: (sortBy as any) || "attemptedAt",
            sortOrder,
          },
          format
        );
      } else if (cat === "Overview") {
        // Fallback for Overview: export check-in entries
        await api.downloadCheckInEntriesExport(
          { eventId: effectiveEventId },
          format
        );
      }
      toast(`${format.toUpperCase()} report downloaded successfully.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to download ${format.toUpperCase()}`;
      toast(msg, "error");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Tabs */}
      <div
        role="tablist"
        aria-label="Report category"
        data-tour="reports-tabs"
        className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3"
      >
        {CATS.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={c === cat}
            onClick={() => handleTabChange(c)}
            className={`btn py-2 px-3.5 text-xs font-medium transition-all ${
              c === cat
                ? "btn-primary"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200 backdrop-blur-md">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          <span>{error}</span>
          <button
            onClick={() => loadReport()}
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-rose-300 underline hover:text-rose-200"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 1: OVERVIEW SUMMARY                               */}
      {/* ---------------------------------------------------- */}
      {cat === "Overview" && (
        <div className="space-y-6">
          {/* Event Filter Toolbar */}
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-zinc-300" htmlFor="ov-event">
                Filter Event:
              </label>
              <select
                id="ov-event"
                className="input !w-auto text-xs"
                value={eventId}
                onChange={(e) => {
                  setEventId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={loading}
                onClick={() => loadReport()}
                title="Refresh summary"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                className="btn btn-primary py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Export Excel
              </button>
            </div>
          </div>

          {/* Metric Stat Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat
              label="Registered Attendees"
              value={summaryData?.attendees?.totalRegistered ?? "—"}
            />
            <Stat
              label="Accepted Check-ins"
              value={summaryData?.entries?.total ?? "—"}
            />
            <Stat
              label="Unique Attendees"
              value={summaryData?.entries?.uniqueAttendees ?? "—"}
            />
            <Stat
              label="Scan Attempts"
              value={summaryData?.attempts?.total ?? "—"}
              hint={
                summaryData
                  ? `Accepted: ${summaryData.attempts.accepted} · Rejected: ${summaryData.attempts.rejected}`
                  : undefined
              }
            />
          </div>

          {/* Sub-grid: Rejection by Status & Counter Status */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Rejection Breakdown */}
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-white">
                Scan Attempt Distribution
              </h3>
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-[#b5f9a3]">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#9ef587]" />
                    ACCEPTED
                  </span>
                  <span className="font-bold tabular-nums">{summaryData?.attempts?.accepted ?? 0}</span>
                </div>

                {summaryData?.attempts?.byStatus &&
                  Object.entries(summaryData.attempts.byStatus)
                    .filter(([key]) => key !== "ACCEPTED")
                    .map(([statusKey, count]) => (
                      <div
                        key={statusKey}
                        className="flex items-center justify-between rounded-xl border border-rose-400/25 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200"
                      >
                        <span className="flex items-center gap-1.5">
                          <XCircle className="h-4 w-4 text-rose-400" />
                          {statusKey}
                        </span>
                        <span className="font-bold tabular-nums">{count}</span>
                      </div>
                    ))}
              </div>
            </div>

            {/* Counters Overview */}
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-white">
                Scanning Devices Status
              </h3>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <div className="text-xs font-medium text-zinc-400">Total</div>
                  <div className="mt-1 text-2xl font-bold text-white tabular-nums">
                    {summaryData?.counters?.total ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
                  <div className="text-xs font-medium text-[#9ef587]">Active</div>
                  <div className="mt-1 text-2xl font-bold text-[#9ef587] tabular-nums">
                    {summaryData?.counters?.active ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <div className="text-xs font-medium text-zinc-400">Enabled</div>
                  <div className="mt-1 text-2xl font-bold text-white tabular-nums">
                    {summaryData?.counters?.enabled ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5">
                  <div className="text-xs font-medium text-amber-300">Disabled</div>
                  <div className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">
                    {summaryData?.counters?.disabled ?? 0}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Counter-wise summary breakdown table */}
          {summaryData?.counterWise && summaryData.counterWise.length > 0 && (
            <div className="card overflow-hidden">
              <Table
                loading={loading}
                rows={summaryData.counterWise}
                rowKey={(r) => r.id}
                collapsibleToolbar
                showExport={false}
                headerTitle={
                  <h3 className="text-sm font-semibold text-white">
                    Counter Activity Overview
                  </h3>
                }
                className="min-w-[900px]"
                empty="No counter activity found."
                cols={[
                  {
                    header: "Counter ID",
                    cell: (r) => (
                      <div>
                        <span className="font-semibold text-zinc-100">{r.counterId}</span>
                        <div className="text-xs font-mono text-zinc-400">{r.deviceId}</div>
                      </div>
                    ),
                  },
                  {
                    header: "Operator",
                    cell: (r) => <span className="text-xs text-zinc-300">{r.operator}</span>,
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
                      <span className="font-semibold text-[#9ef587] tabular-nums">{r.entries}</span>
                    ),
                  },
                  {
                    header: "Unique Attendees",
                    cell: (r) => <span className="text-xs text-zinc-300 tabular-nums">{r.uniqueAttendees}</span>,
                  },
                  {
                    header: "Rejected",
                    cell: (r) => (
                      <span className="text-xs text-rose-400 font-medium tabular-nums">
                        {r.rejectedAttempts}
                      </span>
                    ),
                  },
                  {
                    header: "Last Entry",
                    cell: (r) => (
                      <span className="text-xs text-zinc-400">
                        {fmtTime(r.lastEntryAt ?? null)}
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          )}
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 2: CHECK-IN ENTRIES                              */}
      {/* ---------------------------------------------------- */}
      {cat === "Check-in Entries" && (
        <div className="card overflow-hidden">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-white/[0.07]">
            <div>
              <label className="label" htmlFor="f-event">
                Event
              </label>
              <select
                id="f-event"
                className="input !w-auto"
                value={eventId}
                onChange={(e) => {
                  setEventId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="f-ctr">
                Counter
              </label>
              <select
                id="f-ctr"
                className="input !w-auto"
                value={counterId}
                onChange={(e) => {
                  setCounterId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All counters</option>
                {counters.map((c) => (
                  <option key={c.id} value={c.counterId || c.id}>
                    {c.counterId || c.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="f-order">
                Order ID / Barcode
              </label>
              <input
                id="f-order"
                type="text"
                placeholder="Search order ID..."
                className="input !w-44"
                value={orderId}
                onChange={(e) => {
                  setOrderId(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="f-op">
                Operator
              </label>
              <input
                id="f-op"
                type="text"
                placeholder="Search operator..."
                className="input !w-36"
                value={operator}
                onChange={(e) => {
                  setOperator(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="f-from">
                From
              </label>
              <input
                id="f-from"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="f-to">
                To
              </label>
              <input
                id="f-to"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={loading}
                onClick={() => loadReport()}
                title="Refresh"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                className="btn btn-primary py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
            </div>
          </div>

          {/* Entries Table */}
          <Table
            key={cat}
            loading={loading}
            rows={entriesData.items}
            rowKey={(r) => r.entryId}
            showSearch={false}
            showExport={false}
            showCount={false}
            className="min-w-[1150px]"
            empty="No check-in entries found for the selected filters."
            cols={[
              {
                header: "Scanned Time",
                cell: (r) => (
                  <span className="font-mono text-xs text-zinc-400 whitespace-nowrap">
                    {fmtTime(r.scannedAt)}
                  </span>
                ),
              },
              {
                header: "Order ID",
                cell: (r) => (
                  <code className="rounded-lg border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 font-mono text-xs font-semibold text-zinc-100 whitespace-nowrap">
                    {r.orderId}
                  </code>
                ),
              },
              {
                header: "Attendee Name",
                cell: (r) => (
                  <div>
                    <div className="font-semibold text-zinc-100 text-xs">{r.attendeeName}</div>
                    {r.company && (
                      <div className="text-xs text-zinc-400">{r.company}</div>
                    )}
                  </div>
                ),
              },
              {
                header: "Contact Info",
                cell: (r) => (
                  <div className="text-xs">
                    {r.contactNo ? (
                      <div className="font-medium text-zinc-200">{r.contactNo}</div>
                    ) : null}
                    {r.email ? (
                      <div className="text-zinc-400 font-mono text-[11px]">{r.email}</div>
                    ) : null}
                    {!r.contactNo && !r.email ? <span className="text-zinc-500">—</span> : null}
                  </div>
                ),
              },
              {
                header: "Event",
                cell: (r) => (
                  <span className="text-xs text-zinc-300 font-medium">
                    {r.eventName ||
                      (r.eventId ? eventNameById.get(r.eventId) : undefined) ||
                      "—"}
                  </span>
                ),
              },
              {
                header: "Reg Type",
                cell: (r) =>
                  r.registrationType ? (
                    <Badge value={r.registrationType} />
                  ) : (
                    <span className="text-xs text-zinc-500">—</span>
                  ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div>
                    <div className="font-medium text-xs text-zinc-100">{r.counterId}</div>
                    <div className="text-xs font-mono text-zinc-400">{r.deviceId}</div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (r) => <span className="text-xs text-zinc-300">{r.operator}</span>,
              },
              {
                header: "Status",
                cell: (r) => {
                  const statusVal = r.result || r.status || "ACCEPTED";
                  const isAccepted = statusVal.toUpperCase() === "ACCEPTED";
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${
                        isAccepted
                          ? "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25"
                          : "bg-rose-500/15 text-rose-300 ring-rose-400/25"
                      }`}
                    >
                      {isAccepted ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {statusVal}
                    </span>
                  );
                },
              },
            ]}
          />

          {/* Pagination */}
          <Pagination
            total={entriesData.total}
            page={page}
            size={pageSize}
            onPage={setPage}
            onSize={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 5: ATTENDEE SUMMARY (Consolidated Attendees)      */}
      {/* ---------------------------------------------------- */}
      {cat === "Attendee Summary" && (
        <div className="card overflow-hidden">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-white/[0.07]">
            <div>
              <label className="label" htmlFor="att-event">
                Event
              </label>
              <select
                id="att-event"
                className="input !w-auto"
                value={eventId}
                onChange={(e) => {
                  setEventId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="att-order">
                Search Order ID
              </label>
              <input
                id="att-order"
                type="text"
                placeholder="Search order ID..."
                className="input !w-48"
                value={orderId}
                onChange={(e) => {
                  setOrderId(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="att-sort">
                Sort By
              </label>
              <select
                id="att-sort"
                className="input !w-auto"
                value={sortBy || "lastEntryAt"}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
              >
                <option value="lastEntryAt">Last Entry Time</option>
                <option value="orderId">Order ID</option>
                <option value="name">Attendee Name</option>
                <option value="totalEntries">Total Entries</option>
              </select>
            </div>

            <div>
              <label className="label" htmlFor="att-order-dir">
                Order
              </label>
              <select
                id="att-order-dir"
                className="input !w-auto"
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as "asc" | "desc");
                  setPage(1);
                }}
              >
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={loading}
                onClick={() => loadReport()}
                title="Refresh"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                className="btn btn-primary py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
            </div>
          </div>

          {/* Consolidated Attendees Table */}
          <Table
            loading={loading}
            rows={consolidatedData.items}
            rowKey={(r) => r.orderId}
            showSearch={false}
            showExport={false}
            showCount={false}
            className="min-w-[1100px]"
            empty="No consolidated attendee records found."
            cols={[
              {
                header: "Order ID",
                cell: (r) => (
                  <span className="font-mono text-xs font-semibold text-zinc-100">
                    {r.orderId}
                  </span>
                ),
              },
              {
                header: "Attendee Name",
                cell: (r) => (
                  <div>
                    <span className="font-semibold text-zinc-100">{r.name}</span>
                    {r.company && (
                      <div className="text-xs text-zinc-400">{r.company}</div>
                    )}
                  </div>
                ),
              },
              {
                header: "Contact",
                cell: (r) => (
                  <div className="text-xs text-zinc-300">
                    {r.contactNo && <div>{r.contactNo}</div>}
                    {r.email && <div className="text-zinc-400 font-mono">{r.email}</div>}
                    {!r.contactNo && !r.email && "—"}
                  </div>
                ),
              },
              {
                header: "Reg / Meal",
                cell: (r) => (
                  <div className="flex flex-wrap gap-1">
                    {r.registrationType && <Badge value={r.registrationType} />}
                    {r.mealPreference && <Badge value={r.mealPreference} />}
                  </div>
                ),
              },
              {
                header: "Total Entries",
                cell: (r) => (
                  <span className="text-xs font-bold text-[#9ef587] tabular-nums">
                    {r.totalEntries}
                  </span>
                ),
              },
              {
                header: "First Entry",
                cell: (r) => (
                  <span className="text-xs font-mono text-zinc-400">
                    {fmtTime(r.firstEntryAt ?? null)}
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

          {/* Pagination */}
          <Pagination
            total={consolidatedData.total}
            page={page}
            size={pageSize}
            onPage={setPage}
            onSize={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 6: COUNTER SUMMARY                                */}
      {/* ---------------------------------------------------- */}
      {cat === "Counter Summary" && (
        <div className="card overflow-hidden">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-white/[0.07]">
            <div>
              <label className="label" htmlFor="ctr-event">
                Event
              </label>
              <select
                id="ctr-event"
                className="input !w-auto"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="ctr-from">
                From
              </label>
              <input
                id="ctr-from"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>

            <div>
              <label className="label" htmlFor="ctr-to">
                To
              </label>
              <input
                id="ctr-to"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={loading}
                onClick={() => loadReport()}
                title="Refresh"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                className="btn btn-primary py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
            </div>
          </div>

          {/* Counter Report Table */}
          <Table
            loading={loading}
            rows={counterReports}
            rowKey={(r) => r.id || r.counterId}
            showSearch={false}
            showExport={false}
            className="min-w-[950px]"
            empty="No counter statistics found."
            cols={[
              {
                header: "Counter ID",
                cell: (r) => (
                  <div>
                    <span className="font-semibold text-zinc-100">{r.counterId}</span>
                    <div className="text-xs font-mono text-zinc-400">{r.deviceId}</div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (r) => <span className="text-xs text-zinc-300">{r.operator}</span>,
              },
              {
                header: "Permission",
                cell: (r) => (
                  <Badge value={r.isEnabled ? "Enabled" : "Disabled"} />
                ),
              },
              {
                header: "Live Status",
                cell: (r) => <Badge value={r.liveStatus} />,
              },
              {
                header: "Total Entries",
                cell: (r) => (
                  <span className="font-semibold text-[#9ef587] tabular-nums">{r.entries}</span>
                ),
              },
              {
                header: "Unique Attendees",
                cell: (r) => (
                  <span className="text-xs text-zinc-300 tabular-nums">{r.uniqueAttendees}</span>
                ),
              },
              {
                header: "Rejected",
                cell: (r) => (
                  <span className="text-xs font-semibold text-rose-400 tabular-nums">
                    {r.rejectedAttempts}
                  </span>
                ),
              },
              {
                header: "Last Entry",
                cell: (r) => (
                  <span className="text-xs text-zinc-400">
                    {fmtTime(r.lastEntryAt ?? null)}
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 7: OPERATOR SUMMARY                               */}
      {/* ---------------------------------------------------- */}
      {cat === "Operator Summary" && (
        <div className="card overflow-hidden">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-white/[0.07]">
            <div>
              <label className="label" htmlFor="op-event">
                Event
              </label>
              <select
                id="op-event"
                className="input !w-auto"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="op-from">
                From
              </label>
              <input
                id="op-from"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>

            <div>
              <label className="label" htmlFor="op-to">
                To
              </label>
              <input
                id="op-to"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={loading}
                onClick={() => loadReport()}
                title="Refresh"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                className="btn btn-primary py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
            </div>
          </div>

          {/* Operator Report Table */}
          <Table
            loading={loading}
            rows={operatorReports}
            rowKey={(r) => r.operator}
            showSearch={false}
            showExport={false}
            className="min-w-[850px]"
            empty="No operator statistics found."
            cols={[
              {
                header: "Operator Name",
                cell: (r) => (
                  <span className="font-semibold text-zinc-100">{r.operator}</span>
                ),
              },
              {
                header: "Total Entries",
                cell: (r) => (
                  <span className="font-semibold text-[#9ef587] tabular-nums">{r.entries}</span>
                ),
              },
              {
                header: "Unique Attendees",
                cell: (r) => (
                  <span className="text-xs text-zinc-300 tabular-nums">{r.uniqueAttendees}</span>
                ),
              },
              {
                header: "Counters Used",
                cell: (r) => (
                  <span className="text-xs text-zinc-400 tabular-nums">{r.countersUsed}</span>
                ),
              },
              {
                header: "First Entry",
                cell: (r) => (
                  <span className="text-xs text-zinc-400 font-mono">
                    {fmtTime(r.firstEntryAt ?? null)}
                  </span>
                ),
              },
              {
                header: "Last Entry",
                cell: (r) => (
                  <span className="text-xs text-zinc-400 font-mono">
                    {fmtTime(r.lastEntryAt ?? null)}
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 8: REJECTED ATTEMPTS                             */}
      {/* ---------------------------------------------------- */}
      {cat === "Rejected Attempts" && (
        <div className="card overflow-hidden">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-white/[0.07]">
            <div>
              <label className="label" htmlFor="rej-status">
                Rejection Reason Code
              </label>
              <select
                id="rej-status"
                className="input !w-auto"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Rejection Reasons</option>
                <option value="INVALID_CODE">INVALID_CODE</option>
                <option value="DUPLICATE">DUPLICATE</option>
                <option value="EVENT_INACTIVE">EVENT_INACTIVE</option>
                <option value="COUNTER_INACTIVE">COUNTER_INACTIVE</option>
                <option value="RATE_LIMITED">RATE_LIMITED</option>
              </select>
            </div>

            <div>
              <label className="label" htmlFor="rej-event">
                Event
              </label>
              <select
                id="rej-event"
                className="input !w-auto"
                value={eventId}
                onChange={(e) => {
                  setEventId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.eventName}
                    {ev.status === "ACTIVE" ? " (Active)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="rej-ctr">
                Counter
              </label>
              <select
                id="rej-ctr"
                className="input !w-auto"
                value={counterId}
                onChange={(e) => {
                  setCounterId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All counters</option>
                {counters.map((c) => (
                  <option key={c.id} value={c.counterId || c.id}>
                    {c.counterId || c.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="rej-order">
                Submitted Order ID
              </label>
              <input
                id="rej-order"
                type="text"
                placeholder="Search order ID..."
                className="input !w-44"
                value={orderId}
                onChange={(e) => {
                  setOrderId(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="rej-op">
                Operator
              </label>
              <input
                id="rej-op"
                type="text"
                placeholder="Search operator..."
                className="input !w-36"
                value={operator}
                onChange={(e) => {
                  setOperator(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="rej-from">
                From
              </label>
              <input
                id="rej-from"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="label" htmlFor="rej-to">
                To
              </label>
              <input
                id="rej-to"
                type="datetime-local"
                className="input !w-auto text-xs"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={loading}
                onClick={() => loadReport()}
                title="Refresh"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                className="btn py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                className="btn btn-primary py-1.5 px-3 text-xs"
                disabled={exporting !== null}
                onClick={() => handleExport("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
            </div>
          </div>

          {/* Rejected Attempts Table */}
          <Table
            loading={loading}
            rows={rejectedAttemptsData.items}
            rowKey={(r) => r.attemptId}
            showSearch={false}
            showExport={false}
            showCount={false}
            className="min-w-[950px]"
            empty="No rejected scan attempts found for the selected filters."
            cols={[
              {
                header: "Attempt Time",
                cell: (r) => (
                  <span className="font-mono text-xs text-zinc-400">
                    {fmtTime(r.attemptedAt)}
                  </span>
                ),
              },
              {
                header: "Submitted Order ID",
                cell: (r) => (
                  <span className="font-mono text-xs font-semibold text-rose-300">
                    {r.submittedOrderId}
                  </span>
                ),
              },
              {
                header: "Attendee (if matched)",
                cell: (r) => (
                  <span className="text-xs text-zinc-200">
                    {r.attendeeName || "—"}
                  </span>
                ),
              },
              {
                header: "Rejection Status",
                cell: (r) => (
                  <div className="flex flex-col gap-0.5">
                    <Badge value={r.status || "REJECTED"} />
                    {r.rejectionReason && (
                      <span className="text-xs text-rose-300 font-medium">
                        {r.rejectionReason}
                      </span>
                    )}
                  </div>
                ),
              },
              {
                header: "Event",
                cell: (r) => (
                  <span className="text-xs text-zinc-300">
                    {r.eventName ||
                      (r.eventId ? eventNameById.get(r.eventId) : undefined) ||
                      "—"}
                  </span>
                ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div>
                    <span className="font-semibold text-xs text-zinc-100">{r.counterId}</span>
                    <div className="text-xs font-mono text-zinc-400">{r.deviceId}</div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (r) => <span className="text-xs text-zinc-300">{r.operator}</span>,
              },
            ]}
          />

          {/* Pagination */}
          <Pagination
            total={rejectedAttemptsData.total}
            page={page}
            size={pageSize}
            onPage={setPage}
            onSize={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}
