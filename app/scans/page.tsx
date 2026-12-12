"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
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
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, Detail, Modal, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import type { ScanAttemptItem } from "@/lib/types";
import * as api from "@/lib/api";

type TabMode = "all" | "accepted" | "failed";

export default function ScansPage() {
  const { admin, counters, events, toast } = useApp();
  const canView = hasPermission(admin, "reports:view");
  const canUpdate = hasPermission(admin, "reports:update");
  const eventNameById = new Map(events.map((ev) => [ev.id, ev.eventName]));

  // Active Tab
  const [activeTab, setActiveTab] = useState<TabMode>("all");

  // State for Scan Attempts (/reports/attempts)
  const [scanAttempts, setScanAttempts] = useState<ScanAttemptItem[]>([]);

  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState<string | null>(null);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);

  // Filters & Sorting state
  const [orderId, setOrderId] = useState("");
  const [eventId, setEventId] = useState("all");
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

        if (activeTab === "accepted") {
          // If in Accepted Check-ins tab, remove rejected item from list immediately
          setScanAttempts((prev) =>
            prev.filter((item) => (item.attemptId || (item as any).id) !== targetId)
          );
          setTotal((prev) => Math.max(0, prev - 1));
        } else {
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
        }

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

        if (activeTab === "failed") {
          // If in Failed Scans tab, remove accepted item from list immediately
          setScanAttempts((prev) =>
            prev.filter((item) => (item.attemptId || (item as any).id) !== targetId)
          );
          setTotal((prev) => Math.max(0, prev - 1));
        } else {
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
        }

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
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setForbiddenError(null);
    try {
      const resultFilter =
        activeTab === "accepted"
          ? "ACCEPTED"
          : activeTab === "failed"
          ? "REJECTED"
          : undefined;

      const sortField =
        sortBy === "default" || sortBy === "scannedAt"
          ? "attemptedAt"
          : (sortBy as "attemptedAt" | "status" | "orderId" | "counterId");

      const data = await api.listScanAttempts({
        page: targetPage,
        pageSize,
        result: resultFilter,
        orderId: orderId.trim() || undefined,
        eventId: eventId !== "all" ? eventId : undefined,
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
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
      const msg = err instanceof Error ? err.message : "Failed to load scan records";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords(page);
  }, [activeTab, page, pageSize, eventId, counterId, sortBy, sortOrder, canView]);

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
      const resultFilter =
        activeTab === "accepted"
          ? "ACCEPTED"
          : activeTab === "failed"
          ? "REJECTED"
          : undefined;

      await api.downloadScanAttemptsExport(
        {
          result: resultFilter,
          orderId: orderId.trim() || undefined,
          eventId: eventId !== "all" ? eventId : undefined,
          counterId: counterId !== "all" ? counterId : undefined,
          operator: operator.trim() || undefined,
          from: fromDate.trim() || undefined,
          to: toDate.trim() || undefined,
          sortBy: "attemptedAt",
          sortOrder,
        },
        format
      );
      toast(`Exported ${activeTab} scan records as ${format.toUpperCase()}`, "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to export scan records";
      toast(msg, "error");
    } finally {
      setExportingFormat(null);
    }
  };

  if (!canView || forbiddenError) {
    return (
      <AccessDenied
        sectionName="Scan Records"
        message={forbiddenError || undefined}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3" data-tour="scans-tabs">
        <button
          className={`btn py-2 px-4 text-sm font-semibold transition-all ${activeTab === "all"
              ? "btn-primary"
              : "text-zinc-400 hover:text-white"
            }`}
          onClick={() => handleTabChange("all")}
        >
          <ScanBarcode className={`h-4 w-4 ${activeTab === "all" ? "text-[#07130a]" : "text-[#9ef587]"}`} />
          All Scans
        </button>

        <button
          className={`btn py-2 px-4 text-sm font-semibold transition-all ${activeTab === "accepted"
              ? "btn-primary"
              : "text-zinc-400 hover:text-white"
            }`}
          onClick={() => handleTabChange("accepted")}
        >
          <CheckCircle2 className={`h-4 w-4 ${activeTab === "accepted" ? "text-[#07130a]" : "text-[#9ef587]"}`} />
          Accepted Check-ins
        </button>

        <button
          className={`btn py-2 px-4 text-sm font-semibold transition-all ${activeTab === "failed"
              ? "btn-primary"
              : "text-zinc-400 hover:text-white"
            }`}
          onClick={() => handleTabChange("failed")}
        >
          <XCircle className={`h-4 w-4 ${activeTab === "failed" ? "text-[#07130a]" : "text-rose-400"}`} />
          Failed Scans
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="card p-4 space-y-3" data-tour="scans-filters">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-64 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input !w-auto text-xs"
              value={eventId}
              onChange={(e) => {
                setEventId(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Event"
            >
              <option value="all">All Events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.eventName}
                  {ev.status === "ACTIVE" ? " (Active)" : ""}
                </option>
              ))}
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

            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <span>From:</span>
              <input
                type="date"
                className="input !w-auto !py-1.5 text-xs"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <span>To:</span>
              <input
                type="date"
                className="input !w-auto !py-1.5 text-xs"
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
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200 backdrop-blur-md">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Scan Records Table */}
      <div className="card overflow-hidden">
        <Table
          key={activeTab}
          loading={loading}
          rows={scanAttempts}
          rowKey={(a) => a.attemptId || (a as any).id}
          showSearch={false}
          showExport={false}
          showCount={false}
          empty={
            activeTab === "accepted"
              ? "No accepted check-in scan records found matching your filters."
              : activeTab === "failed"
              ? "No failed scan attempts found matching your filters."
              : "No scan attempts found matching your filters."
          }
          cols={[
            {
              header: "Scan Time",
              cell: (a) => (
                <span className="font-medium text-zinc-200 text-xs">{fmtTime(a.attemptedAt)}</span>
              ),
            },
            {
              header: "Order / Scan ID",
              cell: (a) => (
                <div className="flex flex-col gap-1">
                  <code className="w-fit rounded-lg border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 font-mono text-xs font-semibold text-zinc-100">
                    {a.submittedOrderId}
                  </code>
                  {(a.submittedScanId || a.scanId) && (
                    <code className="w-fit rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#9ef587]">
                      {a.submittedScanId || a.scanId}
                    </code>
                  )}
                </div>
              ),
            },
            {
              header: "Attendee Name",
              cell: (a) => (
                <span className="text-xs text-zinc-100 font-medium">
                  {a.attendeeName || <span className="text-zinc-500 italic">Not Identified</span>}
                </span>
              ),
            },
            {
              header: "Scan Result",
              cell: (a) => {
                const targetId = a.attemptId || (a as any).id;
                const isUpdating = updatingAttemptId === targetId;
                if (!canUpdate) {
                  return <Badge value={a.result} />;
                }
                return (
                  <div className="flex items-center gap-1.5">
                    <select
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-xs font-semibold focus:outline-none focus:ring-1 transition-colors ${a.result === "ACCEPTED"
                          ? "border-emerald-400/30 bg-emerald-500/15 text-[#9ef587] focus:ring-emerald-400/50"
                          : "border-rose-400/30 bg-rose-500/15 text-rose-300 focus:ring-rose-400/50"
                        }`}
                      value={a.result}
                      disabled={isUpdating}
                      onChange={(e) => handleAttemptStatusChange(a, e.target.value)}
                      title="Change scan result (ACCEPTED / REJECTED)"
                    >
                      <option value="ACCEPTED" className="font-medium">
                        ACCEPTED
                      </option>
                      <option value="REJECTED" className="font-medium">
                        REJECTED
                      </option>
                    </select>
                    {isUpdating && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9ef587]" />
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
                      <div className="font-semibold text-rose-300">
                        {a.status === "NOT_PERMITTED" ? "Not Permitted" : a.status}
                      </div>
                      {a.rejectionReason && (
                        <div className="text-zinc-400">{a.rejectionReason}</div>
                      )}
                    </div>
                  ) : (
                    <span className="text-[#9ef587] font-medium">Successful check-in</span>
                  )}
                </div>
              ),
            },
            {
              header: "Event",
              cell: (a) => {
                const evLabel =
                  a.eventName || (a.eventId ? eventNameById.get(a.eventId) : undefined);
                return (
                  <span className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                    {evLabel || "—"}
                  </span>
                );
              },
            },
            {
              header: "Counter & Device",
              cell: (a) => (
                <div>
                  <div className="font-medium text-zinc-100 text-xs">{a.counterId}</div>
                  <div className="font-mono text-xs text-zinc-400">{a.deviceId}</div>
                </div>
              ),
            },
            {
              header: "Operator",
              cell: (a) => <span className="text-xs text-zinc-300">{a.operator}</span>,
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
        <div className="flex flex-wrap items-center justify-between border-t border-white/[0.07] px-4 py-3 text-sm text-zinc-400">
          <div>
            Showing <span className="font-medium text-zinc-100">{total > 0 ? (page - 1) * pageSize + 1 : 0}</span> to{" "}
            <span className="font-medium text-zinc-100">{Math.min(page * pageSize, total)}</span> of{" "}
            <span className="font-medium text-zinc-100">{total}</span>{" "}
            {activeTab === "accepted" ? "accepted check-ins" : activeTab === "failed" ? "failed scans" : "scans"}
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
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-[#9ef587] ring-1 ring-inset ring-emerald-400/25"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      ACCEPTED
                    </span>
                  ) : (
                    <span
                      key="res"
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300 ring-1 ring-inset ring-rose-400/25"
                    >
                      <XCircle className="h-3 w-3" />
                      REJECTED
                    </span>
                  ),
                ],
                ["Attempted At", fmtTime(selectedAttempt.attemptedAt)],
                ["Submitted Order ID", <code key="so" className="font-mono text-xs font-semibold">{selectedAttempt.submittedOrderId}</code>],
                ...(selectedAttempt.submittedScanId || selectedAttempt.scanId
                  ? [
                      [
                        "Submitted Scan ID",
                        <code key="ss" className="font-mono text-xs font-semibold text-[#9ef587]">
                          {selectedAttempt.submittedScanId || selectedAttempt.scanId}
                        </code>,
                      ] as [string, ReactNode],
                    ]
                  : []),
                [
                  "Status Code",
                  <span key="sc" className="font-mono text-xs font-bold text-zinc-100">
                    {selectedAttempt.status === "NOT_PERMITTED" ? "NOT_PERMITTED (Not Permitted)" : selectedAttempt.status}
                  </span>,
                ],
                ["Rejection Reason", selectedAttempt.rejectionReason || <span className="text-zinc-400">None (Accepted)</span>],
                ["Attendee Name", selectedAttempt.attendeeName || <span className="text-zinc-400 italic">Not found / Null</span>],
                [
                  "Event",
                  selectedAttempt.eventName ||
                    (selectedAttempt.eventId
                      ? eventNameById.get(selectedAttempt.eventId)
                      : undefined) ||
                    "—",
                ],
                ["Event Status At Attempt", selectedAttempt.eventStatusAtAttempt || "—"],
                ["Counter ID", selectedAttempt.counterId],
                ["Device ID", <span key="dev" className="font-mono text-xs text-zinc-300">{selectedAttempt.deviceId}</span>],
                ["Operator", selectedAttempt.operator],
                [
                  "Linked Entry ID",
                  selectedAttempt.entryId ? (
                    <span key="eid" className="font-mono text-xs text-zinc-300 break-all">
                      {selectedAttempt.entryId}
                    </span>
                  ) : (
                    "None"
                  ),
                ],
                [
                  "Attempt UUID",
                  <span key="aid" className="font-mono text-xs text-zinc-400 break-all">
                    {selectedAttempt.attemptId}
                  </span>,
                ],
              ]}
            />

            {canUpdate && (
              <div className="flex justify-end border-t border-white/[0.08] pt-3 gap-2">
                {selectedAttempt.result === "ACCEPTED" ? (
                  <button
                    type="button"
                    className="btn text-xs border-rose-500/25 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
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
                        <XCircle className="h-3.5 w-3.5 text-rose-400" />
                        Reject Scan (Not Permitted)
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary text-xs"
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
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Restore to ACCEPTED
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
