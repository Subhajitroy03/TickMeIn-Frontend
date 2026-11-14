"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  MonitorSmartphone,
  RefreshCw,
  ScanBarcode,
  Search,
  User,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Detail, Modal, Table } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import type { CheckInEntryItem } from "@/lib/types";
import * as api from "@/lib/api";

export default function ScansPage() {
  const { counters, toast } = useApp();

  // Scan records state
  const [entries, setEntries] = useState<CheckInEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Sorting state
  const [orderId, setOrderId] = useState("");
  const [eventDay, setEventDay] = useState("all");
  const [counterId, setCounterId] = useState("all");
  const [operator, setOperator] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<
    "scannedAt" | "orderId" | "name" | "eventDay" | "counterId" | "operator"
  >("scannedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Export state
  const [exportingFormat, setExportingFormat] = useState<"csv" | "xlsx" | null>(null);

  // Selected entry for Details Modal
  const [selectedEntry, setSelectedEntry] = useState<CheckInEntryItem | null>(null);

  // Load check-in records
  const loadEntries = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listCheckInEntries({
        page: targetPage,
        pageSize,
        orderId: orderId.trim() || undefined,
        eventDay: eventDay !== "all" ? eventDay : undefined,
        counterId: counterId !== "all" ? counterId : undefined,
        operator: operator.trim() || undefined,
        from: fromDate.trim() || undefined,
        to: toDate.trim() || undefined,
        sortBy,
        sortOrder,
      });
      setEntries(data.items);
      setTotal(data.pagination.total);
      setTotalPages(data.pagination.totalPages);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load check-in scan records";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEntries(page);
  }, [page, pageSize, eventDay, counterId, sortBy, sortOrder]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadEntries(1);
  };

  // Export handler
  const handleExport = async (format: "csv" | "xlsx") => {
    setExportingFormat(format);
    try {
      await api.downloadCheckInEntriesExport(
        {
          orderId: orderId.trim() || undefined,
          eventDay: eventDay !== "all" ? eventDay : undefined,
          counterId: counterId !== "all" ? counterId : undefined,
          operator: operator.trim() || undefined,
          from: fromDate.trim() || undefined,
          to: toDate.trim() || undefined,
          sortBy,
          sortOrder,
        },
        format
      );
      toast(`Exported check-in records as ${format.toUpperCase()}`, "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to export check-in records";
      toast(msg, "error");
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter and Search Bar */}
      <div className="card p-4 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-64 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              className="input pl-9"
              placeholder="Search by Order ID / Barcode..."
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
            />
          </div>

          <div className="relative min-w-44">
            <input
              type="text"
              className="input"
              placeholder="Filter by operator..."
              value={operator}
              onChange={(e) => setOperator(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input !w-auto text-xs"
              value={eventDay}
              onChange={(e) => {
                setEventDay(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Event Day"
            >
              <option value="all">All Event Days</option>
              <option value="DAY_1">Day 1</option>
              <option value="DAY_2">Day 2</option>
            </select>

            <select
              className="input !w-auto text-xs"
              value={counterId}
              onChange={(e) => {
                setCounterId(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Counter"
            >
              <option value="all">All Counters</option>
              {counters.map((c) => (
                <option key={c.id} value={c.counterId || c.id}>
                  {c.counterId || c.id}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>From:</span>
              <input
                type="date"
                className="input !w-auto !py-1 text-xs"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>To:</span>
              <input
                type="date"
                className="input !w-auto !py-1 text-xs"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              className="input !w-auto text-xs"
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split("-") as [
                  "scannedAt" | "orderId" | "name" | "eventDay" | "counterId" | "operator",
                  "asc" | "desc"
                ];
                setSortBy(sb);
                setSortOrder(so);
                setPage(1);
              }}
              aria-label="Sort Scan Records"
            >
              <option value="scannedAt-desc">Newest Scans First</option>
              <option value="scannedAt-asc">Oldest Scans First</option>
              <option value="name-asc">Attendee Name (A–Z)</option>
              <option value="orderId-asc">Order ID (Asc)</option>
              <option value="counterId-asc">Counter (Asc)</option>
            </select>

            <button
              onClick={() => loadEntries(page)}
              className="btn inline-flex items-center gap-1.5 py-1.5"
              title="Refresh list"
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* Export Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn text-xs inline-flex items-center gap-1.5"
              disabled={exportingFormat !== null}
              onClick={() => handleExport("csv")}
            >
              {exportingFormat === "csv" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Export CSV
            </button>

            <button
              type="button"
              className="btn btn-primary text-xs inline-flex items-center gap-1.5"
              disabled={exportingFormat !== null}
              onClick={() => handleExport("xlsx")}
            >
              {exportingFormat === "xlsx" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              Export Excel
            </button>
          </div>
        </div>
      </div>

      {/* Error notification */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Check-in Records Table */}
      <div className="card overflow-hidden">
        <Table
          loading={loading}
          rows={entries}
          rowKey={(e) => e.entryId}
          empty="No check-in scan records found matching your filters."
          cols={[
            {
              header: "Scanned Time",
              cell: (e) => (
                <div className="text-xs">
                  <span className="font-medium text-slate-900">{fmtTime(e.scannedAt)}</span>
                </div>
              ),
            },
            {
              header: "Order ID / Barcode",
              cell: (e) => (
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                  {e.orderId}
                </code>
              ),
            },
            {
              header: "Attendee Name",
              cell: (e) => (
                <div>
                  <div className="font-semibold text-slate-900">{e.attendeeName}</div>
                  {e.company ? <div className="text-xs text-slate-500">{e.company}</div> : null}
                </div>
              ),
            },
            {
              header: "Event Day",
              cell: (e) => (
                <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  {e.eventDay === "DAY_1" ? "Day 1" : e.eventDay === "DAY_2" ? "Day 2" : e.eventDay}
                </span>
              ),
            },
            {
              header: "Counter & Device",
              cell: (e) => (
                <div>
                  <div className="font-medium text-slate-800 text-xs">{e.counterId}</div>
                  <div className="font-mono text-xs text-slate-400">{e.deviceId}</div>
                </div>
              ),
            },
            {
              header: "Operator",
              cell: (e) => <span className="text-xs text-slate-700">{e.operator}</span>,
            },
            {
              header: "Registration & Meal",
              cell: (e) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  {e.registrationType ? (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                      {e.registrationType}
                    </span>
                  ) : null}
                  {e.mealPreference ? <Badge value={e.mealPreference} /> : null}
                  {!e.registrationType && !e.mealPreference ? <span className="text-slate-400 text-xs">—</span> : null}
                </div>
              ),
            },
            {
              header: "Status",
              cell: () => (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Accepted
                </span>
              ),
            },
            {
              header: "Action",
              cell: (e) => (
                <button
                  className="btn py-1 px-2.5 text-xs font-medium"
                  onClick={() => setSelectedEntry(e)}
                  title="View complete scan details"
                >
                  Details
                </button>
              ),
            },
          ]}
        />

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
          <div>
            Showing <span className="font-medium text-slate-900">{total > 0 ? (page - 1) * pageSize + 1 : 0}</span> to{" "}
            <span className="font-medium text-slate-900">{Math.min(page * pageSize, total)}</span> of{" "}
            <span className="font-medium text-slate-900">{total}</span> check-ins
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs">
              Rows:
              <select
                className="input !w-auto !py-1 text-xs"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex gap-1.5">
              <button
                className="btn py-1 px-3 text-xs"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                className="btn py-1 px-3 text-xs"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Details Modal */}
      {selectedEntry && (
        <Modal
          title={`Check-in Record · ${selectedEntry.orderId}`}
          onClose={() => setSelectedEntry(null)}
          wide
        >
          <div className="space-y-4">
            <Detail
              rows={[
                [
                  "Status",
                  <span
                    key="st"
                    className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Accepted Check-in
                  </span>,
                ],
                ["Scanned At", fmtTime(selectedEntry.scannedAt)],
                ["Attendee Name", <span key="an" className="font-semibold text-slate-900">{selectedEntry.attendeeName}</span>],
                ["Order ID / Barcode", <code key="o" className="font-mono text-xs">{selectedEntry.orderId}</code>],
                ["Event Day", selectedEntry.eventDay === "DAY_1" ? "Day 1" : selectedEntry.eventDay === "DAY_2" ? "Day 2" : selectedEntry.eventDay],
                ["Counter ID", selectedEntry.counterId],
                ["Physical Device ID", <span key="d" className="font-mono text-xs text-slate-600">{selectedEntry.deviceId}</span>],
                ["Operator", selectedEntry.operator],
                ["Company", selectedEntry.company || "—"],
                ["Contact Number", selectedEntry.contactNo || "—"],
                ["Email Address", selectedEntry.email || "—"],
                ["Registration Type", selectedEntry.registrationType || "Standard"],
                [
                  "Meal Preference",
                  selectedEntry.mealPreference ? (
                    <Badge key="mp" value={selectedEntry.mealPreference} />
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Transaction ID (UUID)",
                  <span key="tid" className="font-mono text-xs text-slate-500 break-all">
                    {selectedEntry.entryId}
                  </span>,
                ],
              ]}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
