"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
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
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Detail, Modal, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import type { CheckInEntryItem, ScanAttemptItem } from "@/lib/types";
import * as api from "@/lib/api";

type TabMode = "all" | "accepted" | "failed";

export default function ScansPage() {
  const { counters, toast } = useApp();

  // Active Tab
  const [activeTab, setActiveTab] = useState<TabMode>("all");

  // State for Accepted Entries (/reports/entries)
  const [acceptedEntries, setAcceptedEntries] = useState<CheckInEntryItem[]>([]);
  // State for Scan Attempts (/reports/attempts)
  const [scanAttempts, setScanAttempts] = useState<ScanAttemptItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Sorting state
  const [orderId, setOrderId] = useState("");
  const [eventDay, setEventDay] = useState("all");
  const [counterId, setCounterId] = useState("all");
  const [operator, setOperator] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<string>("default");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Export state
  const [exportingFormat, setExportingFormat] = useState<"csv" | "xlsx" | null>(null);

  // Selected item for Details Modal
  const [selectedAccepted, setSelectedAccepted] = useState<CheckInEntryItem | null>(null);
  const [selectedAttempt, setSelectedAttempt] = useState<ScanAttemptItem | null>(null);

  // Updating status state
  const [updatingAttemptId, setUpdatingAttemptId] = useState<string | null>(null);

  // Handler to update scan attempt result / status
  const handleAttemptStatusChange = async (attempt: ScanAttemptItem, newResult: string) => {
    if (newResult === attempt.result) return;
    const targetId = attempt.attemptId || (attempt as any).id;
    if (!targetId) {
      toast("Invalid scan attempt ID", "error");
      return;
    }

    setUpdatingAttemptId(targetId);
    try {
      if (newResult === "REJECTED") {
        const res = await api.updateScanAttemptStatus(targetId, {
          status: "NOT_PERMITTED",
          rejectionReason: "Manual review failed",
        });

        const nextResult: "ACCEPTED" | "REJECTED" =
          (res.result as "ACCEPTED" | "REJECTED") || "REJECTED";
        const nextStatus = res.status || "NOT_PERMITTED";
        const nextReason = res.rejectionReason || "Manual review failed";

        setScanAttempts((prev) =>
          prev.map((item) =>
            (item.attemptId === targetId || (item as any).id === targetId)
              ? {
                  ...item,
                  result: nextResult,
                  status: nextStatus,
                  rejectionReason: nextReason,
                }
              : item
          )
        );

        setSelectedAttempt((prev) =>
          prev && (prev.attemptId === targetId || (prev as any).id === targetId)
            ? {
                ...prev,
                result: nextResult,
                status: nextStatus,
                rejectionReason: nextReason,
              }
            : prev
        );

        toast("Scan result updated to REJECTED (Not Permitted)", "success");
      } else if (newResult === "ACCEPTED") {
        const res = await api.updateScanAttemptStatus(targetId, {
          status: "ACCEPTED",
        });

        const nextResult: "ACCEPTED" | "REJECTED" =
          (res.result as "ACCEPTED" | "REJECTED") || "ACCEPTED";
        const nextStatus = res.status || "ACCEPTED";

        setScanAttempts((prev) =>
          prev.map((item) =>
            (item.attemptId === targetId || (item as any).id === targetId)
              ? {
                  ...item,
                  result: nextResult,
                  status: nextStatus,
                  rejectionReason: null,
                }
              : item
          )
        );

        setSelectedAttempt((prev) =>
          prev && (prev.attemptId === targetId || (prev as any).id === targetId)
            ? {
                ...prev,
                result: nextResult,
                status: nextStatus,
                rejectionReason: null,
              }
            : prev
        );

        toast("Scan result restored to ACCEPTED", "success");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update scan status";
      toast(msg, "error");
    } finally {
      setUpdatingAttemptId(null);
    }
  };

  // Load records depending on activeTab
  const loadRecords = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === "accepted") {
        const sortField =
          sortBy === "default" || sortBy === "attemptedAt"
            ? "scannedAt"
            : (sortBy as "scannedAt" | "orderId" | "name" | "eventDay" | "counterId" | "operator");

        const data = await api.listCheckInEntries({
          page: targetPage,
          pageSize,
          orderId: orderId.trim() || undefined,
          eventDay: eventDay !== "all" ? eventDay : undefined,
          counterId: counterId !== "all" ? counterId : undefined,
          operator: operator.trim() || undefined,
          from: fromDate.trim() || undefined,
          to: toDate.trim() || undefined,
          sortBy: sortField,
          sortOrder,
        });
        setAcceptedEntries(data.items);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      } else {
        const resultFilter = activeTab === "failed" ? "REJECTED" : undefined;
        const sortField =
          sortBy === "default" || sortBy === "scannedAt"
            ? "attemptedAt"
            : (sortBy as "attemptedAt" | "status" | "orderId" | "counterId");

        const data = await api.listScanAttempts({
          page: targetPage,
          pageSize,
          result: resultFilter,
          orderId: orderId.trim() || undefined,
          eventDay: eventDay !== "all" ? eventDay : undefined,
          counterId: counterId !== "all" ? counterId : undefined,
          operator: operator.trim() || undefined,
          from: fromDate.trim() || undefined,
          to: toDate.trim() || undefined,
          sortBy: sortField,
          sortOrder,
        });
        setScanAttempts(data.items);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load scan records";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords(page);
  }, [activeTab, page, pageSize, eventDay, counterId, sortBy, sortOrder]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadRecords(1);
  };

  // Switch Tab
  const handleTabChange = (mode: TabMode) => {
    setActiveTab(mode);
    setPage(1);
    setError(null);
  };

  // Export handler
  const handleExport = async (format: "csv" | "xlsx") => {
    setExportingFormat(format);
    try {
      if (activeTab === "accepted") {
        await api.downloadCheckInEntriesExport(
          {
            orderId: orderId.trim() || undefined,
            eventDay: eventDay !== "all" ? eventDay : undefined,
            counterId: counterId !== "all" ? counterId : undefined,
            operator: operator.trim() || undefined,
            from: fromDate.trim() || undefined,
            to: toDate.trim() || undefined,
            sortBy: "scannedAt",
            sortOrder,
          },
          format
        );
      } else {
        await api.downloadScanAttemptsExport(
          {
            result: activeTab === "failed" ? "REJECTED" : undefined,
            orderId: orderId.trim() || undefined,
            eventDay: eventDay !== "all" ? eventDay : undefined,
            counterId: counterId !== "all" ? counterId : undefined,
            operator: operator.trim() || undefined,
            from: fromDate.trim() || undefined,
            to: toDate.trim() || undefined,
            sortBy: "attemptedAt",
            sortOrder,
          },
          format
        );
      }
      toast(`Exported ${activeTab} scan records as ${format.toUpperCase()}`, "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to export scan records";
      toast(msg, "error");
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tab Switcher */}
      <div className="flex border-b border-slate-200">
        <button
          className={`py-3 px-5 text-sm font-semibold border-b-2 -mb-px flex items-center gap-2 transition-colors ${
            activeTab === "all"
              ? "border-indigo-600 text-indigo-700 bg-white"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
          onClick={() => handleTabChange("all")}
        >
          <ScanBarcode className="h-4 w-4 text-indigo-600" />
          All Scans
        </button>

        <button
          className={`py-3 px-5 text-sm font-semibold border-b-2 -mb-px flex items-center gap-2 transition-colors ${
            activeTab === "accepted"
              ? "border-indigo-600 text-indigo-700 bg-white"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
          onClick={() => handleTabChange("accepted")}
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Accepted Check-ins
        </button>

        <button
          className={`py-3 px-5 text-sm font-semibold border-b-2 -mb-px flex items-center gap-2 transition-colors ${
            activeTab === "failed"
              ? "border-indigo-600 text-indigo-700 bg-white"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
          onClick={() => handleTabChange("failed")}
        >
          <XCircle className="h-4 w-4 text-red-600" />
          Failed Scans
        </button>
      </div>

      {/* Filter and Search Bar */}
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
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as "asc" | "desc");
                setPage(1);
              }}
              aria-label="Sort Order"
            >
              <option value="desc">Newest First</option>
              <option value="asc">Oldest First</option>
            </select>

            <button
              onClick={() => loadRecords(page)}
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

      {/* ---------------------------------------------------- */}
      {/* CASE A: ACCEPTED CHECK-INS TAB (/reports/entries)    */}
      {/* ---------------------------------------------------- */}
      {activeTab === "accepted" ? (
        <div className="card overflow-hidden">
          <Table
            loading={loading}
            rows={acceptedEntries}
            rowKey={(e) => e.entryId}
            empty="No accepted check-in scan records found matching your filters."
            cols={[
              {
                header: "Scanned Time",
                cell: (e) => (
                  <span className="font-medium text-slate-900 text-xs">{fmtTime(e.scannedAt)}</span>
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
                    onClick={() => setSelectedAccepted(e)}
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
      ) : (
        /* ---------------------------------------------------- */
        /* CASE B: ALL SCANS OR FAILED SCANS (/reports/attempts)*/
        /* ---------------------------------------------------- */
        <div className="card overflow-hidden">
          <Table
            loading={loading}
            rows={scanAttempts}
            rowKey={(a) => a.attemptId || (a as any).id}
            empty={
              activeTab === "failed"
                ? "No failed scan attempts found matching your filters."
                : "No scan attempts found matching your filters."
            }
            cols={[
              {
                header: "Scan Time",
                cell: (a) => (
                  <span className="font-medium text-slate-900 text-xs">{fmtTime(a.attemptedAt)}</span>
                ),
              },
              {
                header: "Submitted Order ID",
                cell: (a) => (
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                    {a.submittedOrderId}
                  </code>
                ),
              },
              {
                header: "Attendee Name",
                cell: (a) => (
                  <span className="text-xs text-slate-800 font-medium">
                    {a.attendeeName || <span className="text-slate-400 italic">Not Identified</span>}
                  </span>
                ),
              },
              {
                header: "Scan Result",
                cell: (a) => {
                  const targetId = a.attemptId || (a as any).id;
                  const isUpdating = updatingAttemptId === targetId;
                  return (
                    <div className="flex items-center gap-1.5">
                      <select
                        className={`cursor-pointer rounded border px-2 py-0.5 text-xs font-semibold focus:outline-none focus:ring-1 transition-colors ${
                          a.result === "ACCEPTED"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 focus:ring-emerald-400"
                            : "border-red-300 bg-red-50 text-red-800 focus:ring-red-400"
                        }`}
                        value={a.result}
                        disabled={isUpdating}
                        onChange={(e) => handleAttemptStatusChange(a, e.target.value)}
                        title="Change scan result (ACCEPTED / REJECTED)"
                      >
                        <option value="ACCEPTED" className="bg-white text-slate-800 font-medium">
                          ACCEPTED
                        </option>
                        <option value="REJECTED" className="bg-white text-slate-800 font-medium">
                          REJECTED
                        </option>
                      </select>
                      {isUpdating && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                      )}
                    </div>
                  );
                },
              },
              {
                header: "Reason / Status",
                cell: (a) => (
                  <div className="text-xs">
                    {a.result === "REJECTED" ? (
                      <div>
                        <div className="font-semibold text-red-700">
                          {a.status === "NOT_PERMITTED" ? "Not Permitted" : a.status}
                        </div>
                        {a.rejectionReason && (
                          <div className="text-slate-500">{a.rejectionReason}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-emerald-700 font-medium">Successful check-in</span>
                    )}
                  </div>
                ),
              },
              {
                header: "Event Day",
                cell: (a) => (
                  <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {a.eventDay === "DAY_1" ? "Day 1" : a.eventDay === "DAY_2" ? "Day 2" : a.eventDay || "—"}
                  </span>
                ),
              },
              {
                header: "Counter & Device",
                cell: (a) => (
                  <div>
                    <div className="font-medium text-slate-800 text-xs">{a.counterId}</div>
                    <div className="font-mono text-xs text-slate-400">{a.deviceId}</div>
                  </div>
                ),
              },
              {
                header: "Operator",
                cell: (a) => <span className="text-xs text-slate-700">{a.operator}</span>,
              },
              {
                header: "Action",
                cell: (a) => (
                  <button
                    className="btn py-1 px-2.5 text-xs font-medium"
                    onClick={() => setSelectedAttempt(a)}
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
              <span className="font-medium text-slate-900">{total}</span> scans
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
      )}

      {/* Details Modal for Accepted Check-in */}
      {selectedAccepted && (
        <Modal
          title={`Check-in Record · ${selectedAccepted.orderId}`}
          onClose={() => setSelectedAccepted(null)}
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
                ["Scanned At", fmtTime(selectedAccepted.scannedAt)],
                ["Attendee Name", <span key="an" className="font-semibold text-slate-900">{selectedAccepted.attendeeName}</span>],
                ["Order ID / Barcode", <code key="o" className="font-mono text-xs">{selectedAccepted.orderId}</code>],
                ["Event Day", selectedAccepted.eventDay === "DAY_1" ? "Day 1" : selectedAccepted.eventDay === "DAY_2" ? "Day 2" : selectedAccepted.eventDay],
                ["Counter ID", selectedAccepted.counterId],
                ["Physical Device ID", <span key="d" className="font-mono text-xs text-slate-600">{selectedAccepted.deviceId}</span>],
                ["Operator", selectedAccepted.operator],
                ["Company", selectedAccepted.company || "—"],
                ["Contact Number", selectedAccepted.contactNo || "—"],
                ["Email Address", selectedAccepted.email || "—"],
                ["Registration Type", selectedAccepted.registrationType || "Standard"],
                [
                  "Meal Preference",
                  selectedAccepted.mealPreference ? (
                    <Badge key="mp" value={selectedAccepted.mealPreference} />
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Transaction ID (UUID)",
                  <span key="tid" className="font-mono text-xs text-slate-500 break-all">
                    {selectedAccepted.entryId}
                  </span>,
                ],
              ]}
            />
          </div>
        </Modal>
      )}

      {/* Details Modal for Scan Attempt (Accepted or Rejected) */}
      {selectedAttempt && (
        <Modal
          title={`Scan Attempt · ${selectedAttempt.submittedOrderId}`}
          onClose={() => setSelectedAttempt(null)}
          wide
        >
          <div className="space-y-4">
            <Detail
              rows={[
                [
                  "Scan Outcome",
                  selectedAttempt.result === "ACCEPTED" ? (
                    <span
                      key="res"
                      className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      ACCEPTED
                    </span>
                  ) : (
                    <span
                      key="res"
                      className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-200"
                    >
                      <XCircle className="h-3 w-3" />
                      REJECTED
                    </span>
                  ),
                ],
                ["Attempted At", fmtTime(selectedAttempt.attemptedAt)],
                ["Submitted Order ID", <code key="so" className="font-mono text-xs font-semibold">{selectedAttempt.submittedOrderId}</code>],
                [
                  "Status Code",
                  <span key="sc" className="font-mono text-xs font-bold text-slate-800">
                    {selectedAttempt.status === "NOT_PERMITTED" ? "NOT_PERMITTED (Not Permitted)" : selectedAttempt.status}
                  </span>,
                ],
                ["Rejection Reason", selectedAttempt.rejectionReason || <span className="text-slate-400">None (Accepted)</span>],
                ["Attendee Name", selectedAttempt.attendeeName || <span className="text-slate-400 italic">Not found / Null</span>],
                ["Event Day", selectedAttempt.eventDay === "DAY_1" ? "Day 1" : selectedAttempt.eventDay === "DAY_2" ? "Day 2" : selectedAttempt.eventDay || "—"],
                ["Event Status At Attempt", selectedAttempt.eventStatusAtAttempt || "—"],
                ["Counter ID", selectedAttempt.counterId],
                ["Device ID", <span key="dev" className="font-mono text-xs text-slate-600">{selectedAttempt.deviceId}</span>],
                ["Operator", selectedAttempt.operator],
                [
                  "Linked Entry ID",
                  selectedAttempt.entryId ? (
                    <span key="eid" className="font-mono text-xs text-slate-600 break-all">
                      {selectedAttempt.entryId}
                    </span>
                  ) : (
                    "None"
                  ),
                ],
                [
                  "Attempt UUID",
                  <span key="aid" className="font-mono text-xs text-slate-500 break-all">
                    {selectedAttempt.attemptId}
                  </span>,
                ],
              ]}
            />

            <div className="flex justify-end border-t border-slate-100 pt-3 gap-2">
              {selectedAttempt.result === "ACCEPTED" ? (
                <button
                  type="button"
                  className="btn text-xs text-red-700 border-red-300 hover:bg-red-50"
                  disabled={updatingAttemptId === (selectedAttempt.attemptId || (selectedAttempt as any).id)}
                  onClick={() => handleAttemptStatusChange(selectedAttempt, "REJECTED")}
                >
                  {updatingAttemptId === (selectedAttempt.attemptId || (selectedAttempt as any).id) ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 text-red-600" />
                      Reject Scan (Not Permitted)
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                  disabled={updatingAttemptId === (selectedAttempt.attemptId || (selectedAttempt as any).id)}
                  onClick={() => handleAttemptStatusChange(selectedAttempt, "ACCEPTED")}
                >
                  {updatingAttemptId === (selectedAttempt.attemptId || (selectedAttempt as any).id) ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Restoring...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Restore to ACCEPTED
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
