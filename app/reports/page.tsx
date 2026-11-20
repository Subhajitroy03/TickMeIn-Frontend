"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Pagination, Stat, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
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
  "Day 1 Entries",
  "Day 2 Entries",
  "Consolidated Entries",
  "Attendee Summary",
  "Counter Summary",
  "Operator Summary",
  "Rejected Attempts",
] as const;

type Cat = (typeof CATS)[number];

export default function ReportsPage() {
  const router = useRouter();
  const { toast, counters, admin } = useApp();

  const isModerator = admin?.role?.toLowerCase() === "moderator";

  useEffect(() => {
    if (isModerator) {
      router.replace("/");
    }
  }, [isModerator, router]);

  if (isModerator) {
    return null;
  }

  const [cat, setCat] = useState<Cat>("Overview");

  // Filters
  const [day, setDay] = useState<string>("all");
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

  // Determine effective day for current tab
  const forcedDay =
    cat === "Day 1 Entries"
      ? "DAY_1"
      : cat === "Day 2 Entries"
      ? "DAY_2"
      : null;
  const effectiveDay = forcedDay ?? (day === "all" ? undefined : day);

  // Fetch report data based on active category
  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      if (cat === "Overview") {
        const data = await api.getReportSummary(effectiveDay);
        setSummaryData(data);
      } else if (
        cat === "Day 1 Entries" ||
        cat === "Day 2 Entries" ||
        cat === "Consolidated Entries"
      ) {
        const res = await api.listCheckInEntries({
          page,
          pageSize,
          eventDay: effectiveDay,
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
          eventDay: effectiveDay,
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
          eventDay: effectiveDay,
          from: from.trim() || undefined,
          to: to.trim() || undefined,
        });
        setCounterReports(items);
      } else if (cat === "Operator Summary") {
        const items = await api.listOperatorReports({
          eventDay: effectiveDay,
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
          eventDay: effectiveDay,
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
      const msg = err instanceof Error ? err.message : "Failed to load report data";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [
    cat,
    effectiveDay,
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
    loadReport();
  }, [loadReport]);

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
      if (
        cat === "Day 1 Entries" ||
        cat === "Day 2 Entries" ||
        cat === "Consolidated Entries"
      ) {
        await api.downloadCheckInEntriesExport(
          {
            eventDay: effectiveDay,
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
            eventDay: effectiveDay,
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
            eventDay: effectiveDay,
            from: from.trim() || undefined,
            to: to.trim() || undefined,
          },
          format
        );
      } else if (cat === "Operator Summary") {
        await api.downloadOperatorReportsExport(
          {
            eventDay: effectiveDay,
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
            eventDay: effectiveDay,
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
        // Fallback for Overview: export consolidated entries
        await api.downloadCheckInEntriesExport(
          { eventDay: effectiveDay },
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
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        {CATS.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={c === cat}
            onClick={() => handleTabChange(c)}
            className={`btn py-2 px-3 text-xs font-medium transition ${
              c === cat
                ? "!border-indigo-600 !bg-indigo-50 !text-indigo-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
          <span>{error}</span>
          <button
            onClick={() => loadReport()}
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-red-700 underline"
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
          {/* Day Filter Toolbar */}
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-600" htmlFor="ov-day">
                Filter Event Day:
              </label>
              <select
                id="ov-day"
                className="input !w-auto text-xs"
                value={day}
                onChange={(e) => {
                  setDay(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Event Days (Day 1 + Day 2)</option>
                <option value="DAY_1">Day 1 Only</option>
                <option value="DAY_2">Day 2 Only</option>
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
              hint="Total loaded in registry"
            />
            <Stat
              label="Accepted Check-ins"
              value={summaryData?.entries?.total ?? "—"}
              hint={
                summaryData
                  ? `Day 1: ${summaryData.entries.day1} · Day 2: ${summaryData.entries.day2}`
                  : undefined
              }
            />
            <Stat
              label="Unique Attendees"
              value={summaryData?.entries?.uniqueAttendees ?? "—"}
              hint="Distinct attendee orders admitted"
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
              <h3 className="text-sm font-semibold text-slate-900">
                Scan Attempt Distribution
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Breakdown of accepted vs. rejected reasons
              </p>
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ACCEPTED (Successful Entries)
                  </span>
                  <span className="font-bold">{summaryData?.attempts?.accepted ?? 0}</span>
                </div>

                {summaryData?.attempts?.byStatus &&
                  Object.entries(summaryData.attempts.byStatus)
                    .filter(([key]) => key !== "ACCEPTED")
                    .map(([statusKey, count]) => (
                      <div
                        key={statusKey}
                        className="flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                      >
                        <span className="flex items-center gap-1.5">
                          <XCircle className="h-4 w-4 text-red-600" />
                          {statusKey}
                        </span>
                        <span className="font-bold">{count}</span>
                      </div>
                    ))}

                {(!summaryData?.attempts?.byStatus ||
                  Object.keys(summaryData.attempts.byStatus).length === 0) && (
                  <p className="text-center text-xs text-slate-400 py-4">
                    No scan attempt records available yet.
                  </p>
                )}
              </div>
            </div>

            {/* Counters Overview */}
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Scanning Devices Status
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Operational status of active and provisioned counters
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                  <div className="text-xs text-slate-500">Total Configured</div>
                  <div className="text-xl font-bold text-slate-900">
                    {summaryData?.counters?.total ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <div className="text-xs text-emerald-700 font-medium">Currently Active</div>
                  <div className="text-xl font-bold text-emerald-700">
                    {summaryData?.counters?.active ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                  <div className="text-xs text-slate-500">Administratively Enabled</div>
                  <div className="text-xl font-bold text-slate-900">
                    {summaryData?.counters?.enabled ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                  <div className="text-xs text-amber-700 font-medium">Disabled / Inactive</div>
                  <div className="text-xl font-bold text-amber-700">
                    {summaryData?.counters?.disabled ?? 0}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Counter-wise summary breakdown table */}
          {summaryData?.counterWise && summaryData.counterWise.length > 0 && (
            <div className="card overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Counter Activity Overview
                </h3>
              </div>
              <Table
                loading={loading}
                rows={summaryData.counterWise}
                rowKey={(r) => r.id}
                empty="No counter activity found."
                cols={[
                  {
                    header: "Counter ID",
                    cell: (r) => (
                      <div>
                        <span className="font-semibold text-slate-900">{r.counterId}</span>
                        <div className="text-xs font-mono text-slate-400">{r.deviceId}</div>
                      </div>
                    ),
                  },
                  {
                    header: "Operator",
                    cell: (r) => <span className="text-xs text-slate-700">{r.operator}</span>,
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
                      <span className="font-semibold text-emerald-700">{r.entries}</span>
                    ),
                  },
                  {
                    header: "Day 1 / Day 2",
                    cell: (r) => (
                      <span className="text-xs text-slate-600">
                        {r.day1Entries} / {r.day2Entries}
                      </span>
                    ),
                  },
                  {
                    header: "Unique Attendees",
                    cell: (r) => <span className="text-xs text-slate-600">{r.uniqueAttendees}</span>,
                  },
                  {
                    header: "Rejected",
                    cell: (r) => (
                      <span className="text-xs text-red-600 font-medium">
                        {r.rejectedAttempts}
                      </span>
                    ),
                  },
                  {
                    header: "Last Entry",
                    cell: (r) => (
                      <span className="text-xs text-slate-500">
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
      {/* TABS 2, 3, 4: CHECK-IN ENTRIES (Day 1, Day 2, All)   */}
      {/* ---------------------------------------------------- */}
      {(cat === "Day 1 Entries" ||
        cat === "Day 2 Entries" ||
        cat === "Consolidated Entries") && (
        <div className="card overflow-hidden">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-slate-200">
            {cat === "Consolidated Entries" && (
              <div>
                <label className="label" htmlFor="f-day">
                  Event Day
                </label>
                <select
                  id="f-day"
                  className="input !w-auto"
                  value={day}
                  onChange={(e) => {
                    setDay(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Days</option>
                  <option value="DAY_1">Day 1</option>
                  <option value="DAY_2">Day 2</option>
                </select>
              </div>
            )}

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
            loading={loading}
            rows={entriesData.items}
            rowKey={(r) => r.entryId}
            empty="No check-in entries found for the selected filters."
            cols={[
              {
                header: "Scanned Time",
                cell: (r) => (
                  <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
                    {fmtTime(r.scannedAt)}
                  </span>
                ),
              },
              {
                header: "Order ID",
                cell: (r) => (
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                    {r.orderId}
                  </code>
                ),
              },
              {
                header: "Attendee Name",
                cell: (r) => (
                  <div className="max-w-[170px]">
                    <div className="font-semibold text-slate-800 text-xs truncate" title={r.attendeeName}>
                      {r.attendeeName}
                    </div>
                    {r.company && (
                      <div className="text-xs text-slate-400 truncate" title={r.company}>
                        {r.company}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                header: "Contact Info",
                cell: (r) => (
                  <div className="text-xs max-w-[170px]">
                    {r.contactNo ? (
                      <div className="font-medium text-slate-800 truncate" title={r.contactNo}>
                        {r.contactNo}
                      </div>
                    ) : null}
                    {r.email ? (
                      <div className="text-slate-500 truncate text-[11px]" title={r.email}>
                        {r.email}
                      </div>
                    ) : null}
                    {!r.contactNo && !r.email ? <span className="text-slate-400">—</span> : null}
                  </div>
                ),
              },
              {
                header: "Event Day",
                cell: (r) => (
                  <span className="text-xs text-slate-600 whitespace-nowrap">
                    {r.eventDay === "DAY_1" ? "Day 1" : r.eventDay === "DAY_2" ? "Day 2" : r.eventDay || "—"}
                  </span>
                ),
              },
              {
                header: "Reg Type",
                cell: (r) =>
                  r.registrationType ? (
                    <Badge value={r.registrationType} />
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div className="max-w-[170px]">
                    <div className="font-semibold text-xs text-slate-800 truncate" title={r.counterId}>
                      {r.counterId}
                    </div>
                    <div className="text-xs font-mono text-slate-400 truncate" title={r.deviceId}>
                      {r.deviceId}
                    </div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (r) => (
                  <span className="text-xs text-slate-700 truncate max-w-[110px] block" title={r.operator}>
                    {r.operator}
                  </span>
                ),
              },
              {
                header: "Status",
                cell: (r) => {
                  const statusVal = r.result || r.status || "ACCEPTED";
                  const isAccepted = statusVal.toUpperCase() === "ACCEPTED";
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${
                        isAccepted
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-red-50 text-red-700 ring-red-200"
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
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-slate-200">
            <div>
              <label className="label" htmlFor="att-day">
                Event Day
              </label>
              <select
                id="att-day"
                className="input !w-auto"
                value={day}
                onChange={(e) => {
                  setDay(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Days</option>
                <option value="DAY_1">Day 1</option>
                <option value="DAY_2">Day 2</option>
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
            empty="No consolidated attendee records found."
            cols={[
              {
                header: "Order ID",
                cell: (r) => (
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {r.orderId}
                  </span>
                ),
              },
              {
                header: "Attendee Name",
                cell: (r) => (
                  <div>
                    <span className="font-semibold text-slate-800">{r.name}</span>
                    {r.company && (
                      <div className="text-xs text-slate-400">{r.company}</div>
                    )}
                  </div>
                ),
              },
              {
                header: "Contact",
                cell: (r) => (
                  <div className="text-xs text-slate-600">
                    {r.contactNo && <div>{r.contactNo}</div>}
                    {r.email && <div className="text-slate-400 font-mono">{r.email}</div>}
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
                header: "Day 1",
                cell: (r) => (
                  <span
                    className={`text-xs font-semibold ${
                      r.day1Entries > 0 ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {r.day1Entries}
                  </span>
                ),
              },
              {
                header: "Day 2",
                cell: (r) => (
                  <span
                    className={`text-xs font-semibold ${
                      r.day2Entries > 0 ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {r.day2Entries}
                  </span>
                ),
              },
              {
                header: "Total Entries",
                cell: (r) => (
                  <span className="text-xs font-bold text-indigo-700">
                    {r.totalEntries}
                  </span>
                ),
              },
              {
                header: "First Entry",
                cell: (r) => (
                  <span className="text-xs font-mono text-slate-500">
                    {fmtTime(r.firstEntryAt ?? null)}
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
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-slate-200">
            <div>
              <label className="label" htmlFor="ctr-day">
                Event Day
              </label>
              <select
                id="ctr-day"
                className="input !w-auto"
                value={day}
                onChange={(e) => setDay(e.target.value)}
              >
                <option value="all">All Days</option>
                <option value="DAY_1">Day 1</option>
                <option value="DAY_2">Day 2</option>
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
            empty="No counter statistics found."
            cols={[
              {
                header: "Counter ID",
                cell: (r) => (
                  <div>
                    <span className="font-semibold text-slate-900">{r.counterId}</span>
                    <div className="text-xs font-mono text-slate-400">{r.deviceId}</div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (r) => <span className="text-xs text-slate-700">{r.operator}</span>,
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
                  <span className="font-semibold text-emerald-700">{r.entries}</span>
                ),
              },
              {
                header: "Day 1 / Day 2",
                cell: (r) => (
                  <span className="text-xs text-slate-600">
                    {r.day1Entries} / {r.day2Entries}
                  </span>
                ),
              },
              {
                header: "Unique Attendees",
                cell: (r) => (
                  <span className="text-xs text-slate-700">{r.uniqueAttendees}</span>
                ),
              },
              {
                header: "Rejected",
                cell: (r) => (
                  <span className="text-xs font-semibold text-red-600">
                    {r.rejectedAttempts}
                  </span>
                ),
              },
              {
                header: "Last Entry",
                cell: (r) => (
                  <span className="text-xs text-slate-500">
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
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-slate-200">
            <div>
              <label className="label" htmlFor="op-day">
                Event Day
              </label>
              <select
                id="op-day"
                className="input !w-auto"
                value={day}
                onChange={(e) => setDay(e.target.value)}
              >
                <option value="all">All Days</option>
                <option value="DAY_1">Day 1</option>
                <option value="DAY_2">Day 2</option>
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
            empty="No operator statistics found."
            cols={[
              {
                header: "Operator Name",
                cell: (r) => (
                  <span className="font-semibold text-slate-900">{r.operator}</span>
                ),
              },
              {
                header: "Total Entries",
                cell: (r) => (
                  <span className="font-semibold text-emerald-700">{r.entries}</span>
                ),
              },
              {
                header: "Day 1 / Day 2",
                cell: (r) => (
                  <span className="text-xs text-slate-600">
                    {r.day1Entries} / {r.day2Entries}
                  </span>
                ),
              },
              {
                header: "Unique Attendees",
                cell: (r) => (
                  <span className="text-xs text-slate-700">{r.uniqueAttendees}</span>
                ),
              },
              {
                header: "Counters Used",
                cell: (r) => (
                  <span className="text-xs text-slate-600">{r.countersUsed}</span>
                ),
              },
              {
                header: "First Entry",
                cell: (r) => (
                  <span className="text-xs text-slate-500 font-mono">
                    {fmtTime(r.firstEntryAt ?? null)}
                  </span>
                ),
              },
              {
                header: "Last Entry",
                cell: (r) => (
                  <span className="text-xs text-slate-500 font-mono">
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
          <div className="flex flex-wrap items-end gap-3 p-4 border-b border-slate-200">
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
              <label className="label" htmlFor="rej-day">
                Event Day
              </label>
              <select
                id="rej-day"
                className="input !w-auto"
                value={day}
                onChange={(e) => {
                  setDay(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Days</option>
                <option value="DAY_1">Day 1</option>
                <option value="DAY_2">Day 2</option>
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
            empty="No rejected scan attempts found for the selected filters."
            cols={[
              {
                header: "Attempt Time",
                cell: (r) => (
                  <span className="font-mono text-xs text-slate-600">
                    {fmtTime(r.attemptedAt)}
                  </span>
                ),
              },
              {
                header: "Submitted Order ID",
                cell: (r) => (
                  <span className="font-mono text-xs font-semibold text-red-700">
                    {r.submittedOrderId}
                  </span>
                ),
              },
              {
                header: "Attendee (if matched)",
                cell: (r) => (
                  <span className="text-xs text-slate-700">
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
                      <span className="text-xs text-red-600 font-medium">
                        {r.rejectionReason}
                      </span>
                    )}
                  </div>
                ),
              },
              {
                header: "Event Day",
                cell: (r) => (
                  <span className="text-xs text-slate-600">
                    {r.eventDay === "DAY_1"
                      ? "Day 1"
                      : r.eventDay === "DAY_2"
                      ? "Day 2"
                      : "—"}
                  </span>
                ),
              },
              {
                header: "Counter",
                cell: (r) => (
                  <div>
                    <span className="font-semibold text-xs text-slate-800">{r.counterId}</span>
                    <div className="text-xs font-mono text-slate-400">{r.deviceId}</div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (r) => <span className="text-xs text-slate-700">{r.operator}</span>,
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
