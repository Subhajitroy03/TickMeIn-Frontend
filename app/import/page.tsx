"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Info,
  Loader2,
  QrCode,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import EventSelectorBar from "@/components/EventSelectorBar";
import { formatCustomValue, formatCustomValuePlain } from "@/components/attendees/DynamicFieldInput";
import ScanCodePreview from "@/components/attendees/ScanCodePreview";
import { Badge, BrandLoader, Modal, Table, type Col } from "@/components/ui";
import { downloadAttendeeImportTemplate, downloadCSV, downloadXLSX, parseCSV, parseXLSX } from "@/lib/export";
import { fmtTime } from "@/lib/format";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import * as api from "@/lib/api";
import type {
  AttendeeCustomValue,
  AttendeeFieldDefinition,
  CodeFormat,
  EventAttendeeConfig,
  EventImportedRow,
  EventImportHistoryItem,
  EventImportPreviewResponse,
  EventImportPreviewRow,
  ImportConfirmResponse,
} from "@/lib/types";

type ImportTab = "upload" | "history";

interface MappingPromptState {
  headers: string[];
  draftMapping: Record<string, string>;
  errors: string[];
  code: string;
}

function extractMappingMeta(
  err: api.ApiError,
  fallbackHeaders: string[]
): {
  headers: string[];
  proposedMapping: Record<string, string | null>;
  errors: string[];
} {
  const sources: Record<string, unknown>[] = [];
  if (err.details && typeof err.details === "object" && !Array.isArray(err.details)) {
    sources.push(err.details as Record<string, unknown>);
  }
  if (err.rawError && typeof err.rawError === "object") {
    const raw = err.rawError as Record<string, unknown>;
    if (raw.error && typeof raw.error === "object") {
      sources.push(raw.error as Record<string, unknown>);
    }
    if (raw.data && typeof raw.data === "object") {
      sources.push(raw.data as Record<string, unknown>);
    }
    sources.push(raw);
  }

  let headers: string[] = [];
  let proposedMapping: Record<string, string | null> = {};
  const errors: string[] = [];

  for (const src of sources) {
    if (headers.length === 0 && Array.isArray(src.headers)) {
      headers = src.headers.map((h) => String(h)).filter(Boolean);
    }
    if (
      Object.keys(proposedMapping).length === 0 &&
      src.proposedMapping &&
      typeof src.proposedMapping === "object" &&
      !Array.isArray(src.proposedMapping)
    ) {
      proposedMapping = src.proposedMapping as Record<string, string | null>;
    }
    if (Array.isArray(src.mappingErrors)) {
      for (const me of src.mappingErrors) {
        if (typeof me === "string") errors.push(me);
        else if (me && typeof me === "object") {
          const obj = me as { target?: unknown; field?: unknown; message?: unknown };
          const prefix = obj.target || obj.field;
          const msg = obj.message ? String(obj.message) : JSON.stringify(me);
          errors.push(prefix ? `${String(prefix)}: ${msg}` : msg);
        }
      }
    } else if (src.mappingErrors && typeof src.mappingErrors === "object") {
      for (const [k, v] of Object.entries(src.mappingErrors as Record<string, unknown>)) {
        errors.push(`${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`);
      }
    }
    if (Array.isArray(src.missingColumns)) {
      errors.push(
        `Missing required columns: ${src.missingColumns.map(String).join(", ")}`
      );
    }
  }

  if (Array.isArray(err.details)) {
    errors.push(...api.formatApiErrorDetails(err.details));
  }

  if (headers.length === 0) {
    headers = fallbackHeaders;
  }

  return {
    headers,
    proposedMapping,
    errors: Array.from(new Set(errors)),
  };
}

async function readSpreadsheetHeaders(file: File): Promise<string[]> {
  try {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "csv") {
      const text = await file.text();
      const rows = parseCSV(text);
      return (rows[0] || []).map((h) => h.trim()).filter(Boolean);
    }
    if (ext === "xlsx") {
      const buf = await file.arrayBuffer();
      const rows = await parseXLSX(buf);
      return (rows[0] || []).map((h) => h.trim()).filter(Boolean);
    }
  } catch {
    // Fallback gracefully if client-side header parse fails
  }
  return [];
}

export default function ImportPage() {
  const {
    admin,
    events,
    eventLoading,
    selectedEventId,
    selectedEvent,
    refreshTotalAttendees,
    toast,
  } = useApp();

  const canImport = hasPermission(admin, "attendees:import");
  const canViewAttendees = hasPermission(admin, "attendees:view");
  const canAccessEventsSection = hasAnyPermission(admin, [
    "events:view",
    "events:create",
    "events:update",
    "events:manage",
  ]);

  const [pageTab, setPageTab] = useState<ImportTab>("upload");

  // Schema state (only fetched when attendees:view is granted)
  const [config, setConfig] = useState<EventAttendeeConfig | null>(null);
  const [activeFields, setActiveFields] = useState<AttendeeFieldDefinition[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(false);

  // Upload & Mapping state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localHeaders, setLocalHeaders] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);
  const [mappingPrompt, setMappingPrompt] = useState<MappingPromptState | null>(null);
  const [showSchemaInfo, setShowSchemaInfo] = useState(false);

  // Preview state
  const [preview, setPreview] = useState<EventImportPreviewResponse | null>(null);
  const [previewTab, setPreviewTab] = useState<"valid" | "existing" | "invalid">("valid");
  const [adjustMappingOpen, setAdjustMappingOpen] = useState(false);
  const [adjustMappingDraft, setAdjustMappingDraft] = useState<Record<string, string>>({});

  // Confirm state
  const [confirming, setConfirming] = useState(false);
  const [confirmResult, setConfirmResult] = useState<ImportConfirmResponse | null>(null);
  const [copiedImportKey, setCopiedImportKey] = useState<string | null>(null);
  const [passImportedRow, setPassImportedRow] = useState<EventImportedRow | null>(null);

  const activeCodeFormat: CodeFormat = config?.codeFormat ?? selectedEvent?.codeFormat ?? "BARCODE";

  const copyImportValue = (key: string, value: string, label: string) => {
    navigator.clipboard.writeText(value);
    setCopiedImportKey(key);
    toast(`${label} copied`, "success");
    setTimeout(() => setCopiedImportKey((prev) => (prev === key ? null : prev)), 1600);
  };

  // History state
  const [historyItems, setHistoryItems] = useState<EventImportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadSchema = useCallback(async () => {
    if (!selectedEventId || !canViewAttendees) {
      setConfig(null);
      setActiveFields([]);
      return;
    }
    setSchemaLoading(true);
    try {
      const [cfg, fields] = await Promise.all([
        api.getEventAttendeeConfig(selectedEventId),
        api.listAttendeeFields(selectedEventId, false),
      ]);
      setConfig(cfg);
      setActiveFields(fields);
    } catch {
      // Non-fatal on import page
    } finally {
      setSchemaLoading(false);
    }
  }, [selectedEventId, canViewAttendees]);

  const loadHistory = useCallback(async () => {
    if (!selectedEventId || !canImport) {
      setHistoryItems([]);
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const items = await api.listEventImportHistory(selectedEventId);
      setHistoryItems(items);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
      setHistoryError(err instanceof Error ? err.message : "Failed to load import history");
    } finally {
      setHistoryLoading(false);
    }
  }, [selectedEventId, canImport]);

  const resetUploadFlow = useCallback(() => {
    setSelectedFile(null);
    setLocalHeaders([]);
    setPreview(null);
    setConfirmResult(null);
    setUploadError(null);
    setMappingPrompt(null);
    setAdjustMappingOpen(false);
    setAdjustMappingDraft({});
    setUploading(false);
    setConfirming(false);
    setPassImportedRow(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  // Reset import state when selectedEventId changes
  useEffect(() => {
    resetUploadFlow();
    void loadSchema();
    if (pageTab === "history") {
      void loadHistory();
    }
  }, [selectedEventId, loadSchema, resetUploadFlow]);

  useEffect(() => {
    if (pageTab === "history" && selectedEventId) {
      void loadHistory();
    }
  }, [pageTab, selectedEventId, loadHistory]);

  const allTargetDefs = useMemo(() => {
    const fixed = [
      { key: "order_id", label: "Order ID", required: false },
      { key: "name", label: "Name", required: true },
    ];
    const dyn = activeFields.map((f) => ({
      key: f.fieldKey,
      label: f.fieldName,
      required: f.isRequired,
    }));
    return [...fixed, ...dyn];
  }, [activeFields]);

  const runPreview = async (
    file: File,
    customMapping?: Record<string, string>,
    headersHint?: string[]
  ) => {
    if (!selectedEventId) return;
    setUploading(true);
    setUploadError(null);

    try {
      const data = await api.importEventAttendeesPreview(
        selectedEventId,
        file,
        customMapping
      );
      setPreview(data);
      setMappingPrompt(null);
      setAdjustMappingOpen(false);

      const initialAdjust: Record<string, string> = {};
      if (data.proposedMapping) {
        for (const [k, v] of Object.entries(data.proposedMapping)) {
          if (typeof v === "string" && v) initialAdjust[k] = v;
        }
      }
      setAdjustMappingDraft(initialAdjust);

      if (data.validCount > 0) setPreviewTab("valid");
      else if (data.invalidCount > 0) setPreviewTab("invalid");
      else setPreviewTab("existing");

      toast(`File analyzed: ${data.validCount} valid rows ready to import`, "success");
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 403) {
          setForbiddenError(err.message);
        } else if (
          err.code === "AMBIGUOUS_COLUMN_MAPPING" ||
          err.code === "MISSING_COLUMNS"
        ) {
          const meta = extractMappingMeta(err, headersHint ?? localHeaders);
          const draft: Record<string, string> = {};
          for (const [k, v] of Object.entries(meta.proposedMapping)) {
            if (typeof v === "string" && v) draft[k] = v;
          }
          if (customMapping) {
            Object.assign(draft, customMapping);
          }
          setMappingPrompt({
            headers: meta.headers,
            draftMapping: draft,
            errors: meta.errors.length > 0 ? meta.errors : [err.message],
            code: err.code,
          });
          setPreview(null);
        } else if (err.code === "IMPORT_SCHEMA_STALE") {
          void loadSchema();
          setPreview(null);
        }
        setUploadError(err.message);
        toast(err.message, "error");
      } else {
        const msg = err instanceof Error ? err.message : "Failed to analyze spreadsheet";
        setUploadError(msg);
        toast(msg, "error");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelect = async (file?: File) => {
    if (!file || !selectedEventId) return;
    setUploadError(null);
    setMappingPrompt(null);
    setConfirmResult(null);

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "xlsx" && ext !== "csv") {
      setUploadError("Invalid file type. Only Excel (.xlsx) and UTF-8 CSV (.csv) files are supported.");
      return;
    }

    setSelectedFile(file);
    const headers = await readSpreadsheetHeaders(file);
    setLocalHeaders(headers);
    await runPreview(file, undefined, headers);
  };

  const handleSubmitMapping = async (
    e: FormEvent,
    draft: Record<string, string>
  ) => {
    e.preventDefault();
    if (!selectedFile) return;
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(draft)) {
      if (v && v.trim()) cleaned[k] = v.trim();
    }
    await runPreview(selectedFile, cleaned, localHeaders);
  };

  const handleConfirmImport = async () => {
    if (!preview || !selectedEventId) return;
    setConfirming(true);
    setUploadError(null);
    try {
      const data = await api.importEventAttendeesConfirm(
        selectedEventId,
        preview.importId
      );
      setConfirmResult(data);
      toast(`Successfully imported ${data.imported} attendees`, "success");
      if (canViewAttendees) {
        void refreshTotalAttendees(selectedEventId);
      }
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 403) {
          setForbiddenError(err.message);
        } else if (err.code === "IMPORT_SCHEMA_STALE") {
          await loadSchema();
          setPreview(null);
          setUploadError("Event schema changed. Schema refreshed — please re-upload and preview.");
          toast("Schema changed; please preview again", "error");
          return;
        } else if (err.code === "IMPORT_EXPIRED") {
          setPreview(null);
          setUploadError("Import preview expired. Please upload and preview again.");
          toast("Import preview expired", "error");
          return;
        }
        setUploadError(err.message);
        toast(err.message, "error");
      } else {
        const msg = err instanceof Error ? err.message : "Failed to confirm attendee import";
        setUploadError(msg);
        toast(msg, "error");
      }
    } finally {
      setConfirming(false);
    }
  };

  // Dynamic valid rows columns
  const validRowColumns: Col<EventImportPreviewRow>[] = useMemo(() => {
    const baseCols: Col<EventImportPreviewRow>[] = [
      {
        key: "__row",
        header: "Row",
        cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber ?? "—"}</span>,
      },
      {
        key: "__orderId",
        header: "Order ID",
        cell: (r) =>
          r.orderId ? (
            <code className="font-mono text-xs font-semibold text-zinc-100">{r.orderId}</code>
          ) : (
            <span className="text-xs italic text-zinc-400">Auto-generated on import</span>
          ),
      },
      {
        key: "__name",
        header: "Name",
        cell: (r) => {
          const combinedName =
            r.name || [r.firstName, r.lastName].filter(Boolean).join(" ") || "—";
          return <span className="font-medium text-zinc-100">{combinedName}</span>;
        },
      },
    ];

    if (activeFields.length > 0) {
      const dynCols: Col<EventImportPreviewRow>[] = activeFields.map((field) => ({
        key: `field:${field.fieldKey}`,
        header: field.fieldName,
        filterValue: (r) => {
          const val = (r.customValues?.[field.fieldKey] ?? r[field.fieldKey]) as
            | AttendeeCustomValue
            | undefined;
          return formatCustomValuePlain(val);
        },
        cell: (r) => {
          const val = (r.customValues?.[field.fieldKey] ?? r[field.fieldKey]) as
            | AttendeeCustomValue
            | undefined;
          return formatCustomValue(val, field);
        },
      }));
      return [...baseCols, ...dynCols];
    }

    // Fallback when admin has attendees:import without attendees:view
    const inferredKeys = new Set<string>();
    for (const row of preview?.validRows || []) {
      if (row.customValues) {
        Object.keys(row.customValues).forEach((k) => inferredKeys.add(k));
      }
    }
    const inferredCols: Col<EventImportPreviewRow>[] = Array.from(inferredKeys).map(
      (key) => ({
        key: `inferred:${key}`,
        header: key,
        cell: (r) => formatCustomValue(r.customValues?.[key]),
      })
    );
    return [...baseCols, ...inferredCols];
  }, [activeFields, preview]);

  // All mapping target keys (union of active fields + proposed mapping + errors)
  const mappingTargets = useMemo(() => {
    const map = new Map<string, { key: string; label: string; required: boolean }>();
    for (const t of allTargetDefs) {
      map.set(t.key, t);
    }
    if (mappingPrompt) {
      for (const k of Object.keys(mappingPrompt.draftMapping)) {
        if (!map.has(k)) map.set(k, { key: k, label: k, required: false });
      }
    }
    if (preview?.proposedMapping) {
      for (const k of Object.keys(preview.proposedMapping)) {
        if (!map.has(k)) map.set(k, { key: k, label: k, required: false });
      }
    }
    return Array.from(map.values());
  }, [allTargetDefs, mappingPrompt, preview]);

  const availableHeadersForAdjust = useMemo(() => {
    const set = new Set<string>(localHeaders);
    if (preview?.proposedMapping) {
      Object.values(preview.proposedMapping).forEach((v) => {
        if (typeof v === "string" && v) set.add(v);
      });
    }
    preview?.unmappedColumns?.forEach((c) => {
      if (c) set.add(c);
    });
    return Array.from(set);
  }, [localHeaders, preview]);

  if (!canImport || forbiddenError) {
    return (
      <AccessDenied
        sectionName="Import Attendees"
        message={forbiddenError || undefined}
      />
    );
  }

  return (
    <div className="space-y-6">
      <EventSelectorBar schemaVersion={config?.attendeeSchemaVersion ?? null} />

      {!selectedEventId ? (
        eventLoading ? (
          <div className="card p-10">
            <BrandLoader compact label="Loading events..." />
          </div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-8">
            <div className="flex items-center gap-3">
              <CalendarPlus className="h-6 w-6 text-[#9ef587]" />
              <div>
                <h2 className="text-lg font-semibold text-white">No Event Selected</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {events.length === 0
                    ? "Create an event first before importing attendees."
                    : "Select an event above to import attendees into that event."}
                </p>
              </div>
            </div>
            {canAccessEventsSection && events.length === 0 && (
              <Link href="/settings" className="btn btn-primary text-xs">
                Go to Events
              </Link>
            )}
          </div>
        )
      ) : (
        <>
          {/* Tab Switcher */}
          <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3" data-tour="import-tabs">
            <button
              type="button"
              onClick={() => setPageTab("upload")}
              className={`btn py-2 px-4 text-xs font-semibold transition-all ${
                pageTab === "upload" ? "btn-primary" : "text-zinc-400 hover:text-white"
              }`}
            >
              <Upload className={`h-4 w-4 ${pageTab === "upload" ? "text-[#07130a]" : "text-[#9ef587]"}`} />
              Upload &amp; Import
            </button>

            <button
              type="button"
              onClick={() => setPageTab("history")}
              className={`btn py-2 px-4 text-xs font-semibold transition-all ${
                pageTab === "history" ? "btn-primary" : "text-zinc-400 hover:text-white"
              }`}
            >
              <History className={`h-4 w-4 ${pageTab === "history" ? "text-[#07130a]" : "text-[#9ef587]"}`} />
              Import History
            </button>
          </div>

          {pageTab === "history" ? (
            <div className="space-y-4">
              {historyError && (
                <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
                  <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
                  <span>{historyError}</span>
                </div>
              )}

              <div className="card overflow-hidden">
                <Table
                  loading={historyLoading}
                  rows={historyItems}
                  rowKey={(r) => r.id || r.importId || `${r.fileName}-${r.createdAt}`}
                  showExport={false}
                  searchPlaceholder="Filter import history..."
                  headerTitle={
                    <div className="flex items-center gap-2.5">
                      <History className="h-4 w-4 text-[#9ef587]" />
                      <h3 className="text-base font-semibold text-white">Event Import History</h3>
                    </div>
                  }
                  headerAction={
                    <button
                      type="button"
                      className="btn py-1.5 px-3 text-xs"
                      onClick={() => void loadHistory()}
                      disabled={historyLoading}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                  }
                  empty="No attendee imports recorded for this event yet."
                  cols={[
                    {
                      header: "File Name",
                      filterValue: (r) => r.fileName,
                      cell: (r) => (
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#9ef587]" />
                          <span className="font-medium text-zinc-100">{r.fileName}</span>
                        </div>
                      ),
                    },
                    {
                      header: "Status",
                      filterValue: (r) => r.status,
                      cell: (r) => <Badge value={r.status} />,
                    },
                    {
                      header: "Total",
                      sortValue: (r) => r.totalRows,
                      cell: (r) => <span className="tabular-nums text-zinc-200">{r.totalRows}</span>,
                    },
                    {
                      header: "Imported",
                      sortValue: (r) => r.importedCount ?? r.imported ?? 0,
                      cell: (r) => (
                        <span className="font-semibold text-[#9ef587] tabular-nums">
                          {r.importedCount ?? r.imported ?? 0}
                        </span>
                      ),
                    },
                    {
                      header: "Skipped",
                      sortValue: (r) => r.skippedCount ?? r.skipped ?? 0,
                      cell: (r) => (
                        <span className="text-amber-300 tabular-nums">
                          {r.skippedCount ?? r.skipped ?? 0}
                        </span>
                      ),
                    },
                    {
                      header: "Failed",
                      sortValue: (r) => r.failedCount ?? r.failed ?? 0,
                      cell: (r) => (
                        <span className="text-rose-300 tabular-nums">
                          {r.failedCount ?? r.failed ?? 0}
                        </span>
                      ),
                    },
                    {
                      header: "Actor",
                      filterValue: (r) => r.actorIdentifier || r.actorId || "",
                      cell: (r) => (
                        <span className="text-xs text-zinc-300">
                          {r.actorIdentifier || r.actorId || "—"}
                        </span>
                      ),
                    },
                    {
                      header: "Timestamp",
                      sortValue: (r) => r.confirmedAt || r.createdAt,
                      cell: (r) => (
                        <span className="font-mono text-xs text-zinc-400">
                          {fmtTime(r.confirmedAt || r.createdAt)}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            </div>
          ) : confirmResult ? (
            /* CASE 1: CONFIRMED */
            <div className="space-y-6">
              <div className="card mx-auto max-w-2xl p-8 text-center space-y-5">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-[#9ef587] ring-1 ring-emerald-400/25">
                  <CheckCircle2 className="h-8 w-8" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-2xl font-bold text-white">Import Completed</h2>
                  {confirmResult.alreadyConfirmed && (
                    <span className="inline-block rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-0.5 text-xs text-sky-300">
                      Already confirmed (idempotent retry)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <div>
                    <span className="text-xs uppercase text-zinc-400">Imported</span>
                    <p className="mt-1 text-2xl font-bold text-[#9ef587] tabular-nums">
                      {confirmResult.imported}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs uppercase text-zinc-400">Skipped</span>
                    <p className="mt-1 text-2xl font-bold text-zinc-200 tabular-nums">
                      {confirmResult.skipped}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs uppercase text-zinc-400">Failed</span>
                    <p className="mt-1 text-2xl font-bold text-rose-400 tabular-nums">
                      {confirmResult.failed}
                    </p>
                  </div>
                </div>

                {confirmResult.errors && confirmResult.errors.length > 0 && (
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-left text-xs text-rose-200">
                    <div className="font-semibold mb-1.5">Row Errors ({confirmResult.errors.length})</div>
                    <ul className="max-h-36 overflow-y-auto list-inside list-disc space-y-1 text-rose-300">
                      {confirmResult.errors.map((errMsg, idx) => (
                        <li key={idx}>{errMsg}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button type="button" className="btn" onClick={resetUploadFlow}>
                    Import Another Spreadsheet
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      resetUploadFlow();
                      setPageTab("history");
                    }}
                  >
                    <History className="h-4 w-4" />
                    View Import History
                  </button>
                  {canViewAttendees && (
                    <Link href="/attendees" className="btn btn-primary inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4" />
                      View Attendees List
                    </Link>
                  )}
                </div>
              </div>

              {confirmResult.importedRows && confirmResult.importedRows.length > 0 && (
                <div className="card overflow-hidden">
                  <Table<EventImportedRow>
                    rows={confirmResult.importedRows}
                    rowKey={(r) => `${r.attendeeId || r.id || r.orderId}-${r.rowNumber ?? r.scanId ?? ""}`}
                    showExport={false}
                    searchPlaceholder="Filter imported rows..."
                    headerTitle={
                      <div className="flex items-center gap-2.5">
                        <FileSpreadsheet className="h-4 w-4 text-[#9ef587]" />
                        <h3 className="text-base font-semibold text-white">
                          Assigned IDs ({confirmResult.importedRows.length})
                        </h3>
                      </div>
                    }
                    headerAction={
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="btn py-1.5 px-3 text-xs"
                          onClick={() => {
                            const rows = (confirmResult.importedRows || []).map((r) => ({
                              row: r.rowNumber ?? "",
                              name: r.name ?? "",
                              orderId: r.orderId,
                              scanId: r.scanId ?? "",
                            }));
                            downloadCSV(rows, "imported-attendee-ids.csv");
                            toast("CSV downloaded", "success");
                          }}
                        >
                          <Download className="h-3.5 w-3.5 text-[#9ef587]" />
                          CSV
                        </button>
                        <button
                          type="button"
                          className="btn py-1.5 px-3 text-xs"
                          onClick={async () => {
                            const rows = (confirmResult.importedRows || []).map((r) => ({
                              row: r.rowNumber ?? "",
                              name: r.name ?? "",
                              orderId: r.orderId,
                              scanId: r.scanId ?? "",
                            }));
                            await downloadXLSX(rows, "imported-attendee-ids.xlsx", "Imported");
                            toast("Excel downloaded", "success");
                          }}
                        >
                          <Download className="h-3.5 w-3.5 text-[#9ef587]" />
                          Excel
                        </button>
                      </div>
                    }
                    cols={[
                      {
                        key: "__row",
                        header: "Row",
                        cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber ?? "—"}</span>,
                      },
                      {
                        key: "__name",
                        header: "Name",
                        filterValue: (r) => r.name || "",
                        cell: (r) => <span className="font-medium text-zinc-100">{r.name || "—"}</span>,
                      },
                      {
                        key: "__orderId",
                        header: "Assigned Order ID",
                        filterValue: (r) => r.orderId,
                        sortValue: (r) => r.orderId,
                        cell: (r) => (
                          <div className="flex items-center gap-1.5">
                            <code className="rounded-lg border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 font-mono text-xs font-semibold text-zinc-100">
                              {r.orderId}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                copyImportValue(`order:${r.orderId}`, r.orderId, "Order ID")
                              }
                              className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                              title="Copy Order ID"
                            >
                              {copiedImportKey === `order:${r.orderId}` ? (
                                <Check className="h-3 w-3 text-[#9ef587]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        ),
                      },
                      {
                        key: "__scanId",
                        header: "Scan ID (Check-in)",
                        filterValue: (r) => r.scanId || "",
                        cell: (r) =>
                          r.scanId ? (
                            <div className="flex items-center gap-1.5">
                              <code className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-[#9ef587]">
                                {r.scanId}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  copyImportValue(`scan:${r.scanId}`, r.scanId!, "Scan ID")
                                }
                                className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                                title="Copy Scan ID"
                              >
                                {copiedImportKey === `scan:${r.scanId}` ? (
                                  <Check className="h-3 w-3 text-[#9ef587]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPassImportedRow(r)}
                                className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-[#9ef587]"
                                title={
                                  activeCodeFormat === "QR"
                                    ? "Show QR Pass"
                                    : "Show Barcode Pass"
                                }
                              >
                                {activeCodeFormat === "QR" ? (
                                  <QrCode className="h-3.5 w-3.5" />
                                ) : (
                                  <Barcode className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-500">—</span>
                          ),
                      },
                    ]}
                  />
                </div>
              )}
            </div>
          ) : preview ? (
            /* CASE 2: IMPORT PREVIEW */
            <div className="space-y-6">
              <div className="card p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <FileSpreadsheet className="h-6 w-6 text-[#9ef587]" />
                    <h2 className="text-lg font-bold text-white">{preview.fileName}</h2>
                    <span className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-xs text-zinc-400">
                      Expires {fmtTime(preview.expiresAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setAdjustMappingOpen((v) => !v)}
                      disabled={confirming || uploading}
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      Adjust Mapping
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={resetUploadFlow}
                      disabled={confirming}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary inline-flex items-center gap-2"
                      disabled={preview.validCount === 0 || confirming}
                      onClick={() => void handleConfirmImport()}
                    >
                      {confirming ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Importing...
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4" />
                          Confirm &amp; Import ({preview.validCount} rows)
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {uploadError && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {preview.validRowsTruncated && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-sky-400/25 bg-sky-500/10 p-3 text-xs text-sky-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <span>
                      Preview displays the first 1,000 valid rows out of {preview.validCount}. Confirming will import all valid rows.
                    </span>
                  </div>
                )}

                {/* Column Mapping Summary / Adjuster */}
                {(preview.proposedMapping || (preview.unmappedColumns && preview.unmappedColumns.length > 0)) && (
                  <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-300">
                        Detected Column Mapping
                      </span>
                      {preview.unmappedColumns && preview.unmappedColumns.length > 0 && (
                        <span className="text-amber-300">
                          Unmapped columns: {preview.unmappedColumns.join(", ")}
                        </span>
                      )}
                    </div>

                    {!adjustMappingOpen ? (
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(preview.proposedMapping || {}).map(([target, header]) => (
                          <span
                            key={target}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1 text-xs"
                          >
                            <code className="font-mono text-zinc-400">{target}</code>
                            <span className="text-zinc-500">→</span>
                            <span className="font-medium text-zinc-100">
                              {header ? (
                                header
                              ) : target === "order_id" ? (
                                <em className="text-[#9ef587]">Auto-generated</em>
                              ) : (
                                <em className="text-zinc-500">Unmapped</em>
                              )}
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => void handleSubmitMapping(e, adjustMappingDraft)}
                        className="space-y-3 border-t border-white/[0.06] pt-3"
                      >
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {mappingTargets.map((target) => (
                            <div key={target.key}>
                              <label className="label" htmlFor={`adj-map-${target.key}`}>
                                {target.label} ({target.key}){target.required ? " *" : ""}
                              </label>
                              <select
                                id={`adj-map-${target.key}`}
                                className="input text-xs"
                                value={adjustMappingDraft[target.key] ?? ""}
                                onChange={(e) =>
                                  setAdjustMappingDraft((prev) => ({
                                    ...prev,
                                    [target.key]: e.target.value,
                                  }))
                                }
                              >
                                <option value="">
                                  {target.key === "order_id"
                                    ? "— Auto-generate (No Column) —"
                                    : "— Auto / Unmapped —"}
                                </option>
                                {availableHeadersForAdjust.map((h) => (
                                  <option key={h} value={h}>
                                    {h}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            className="btn py-1.5 px-3 text-xs"
                            onClick={() => setAdjustMappingOpen(false)}
                          >
                            Close
                          </button>
                          <button
                            type="submit"
                            className="btn btn-primary py-1.5 px-3.5 text-xs"
                            disabled={uploading}
                          >
                            {uploading ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Re-previewing...
                              </>
                            ) : (
                              "Re-Preview with Mapping"
                            )}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* Summary Metrics */}
                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                    <span className="text-xs uppercase font-medium text-zinc-400">Total Rows</span>
                    <p className="mt-1 text-2xl font-bold text-white tabular-nums">
                      {preview.totalRows}
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
                    <span className="text-xs uppercase font-medium text-[#9ef587]">
                      Valid (To Import)
                    </span>
                    <p className="mt-1 text-2xl font-bold text-[#9ef587] tabular-nums">
                      {preview.validCount}
                    </p>
                  </div>

                  <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5">
                    <span className="text-xs uppercase font-medium text-amber-300">
                      Existing / Void (Skipped)
                    </span>
                    <p className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">
                      {preview.existingCount}
                    </p>
                  </div>

                  <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5">
                    <span className="text-xs uppercase font-medium text-rose-300">
                      Invalid Rows
                    </span>
                    <p className="mt-1 text-2xl font-bold text-rose-300 tabular-nums">
                      {preview.invalidCount}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tabbed Preview Tables */}
              <div className="card overflow-hidden">
                <div className="flex border-b border-white/[0.08] bg-white/[0.02] px-4">
                  <button
                    type="button"
                    className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
                      previewTab === "valid"
                        ? "border-[#9ef587] text-[#9ef587] bg-white/[0.04]"
                        : "border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                    onClick={() => setPreviewTab("valid")}
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#9ef587]" />
                    Valid Rows ({preview.validCount})
                  </button>

                  <button
                    type="button"
                    className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
                      previewTab === "existing"
                        ? "border-[#9ef587] text-[#9ef587] bg-white/[0.04]"
                        : "border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                    onClick={() => setPreviewTab("existing")}
                  >
                    <AlertTriangle className="h-4 w-4 text-amber-300" />
                    Existing / Void ({preview.existingCount})
                  </button>

                  <button
                    type="button"
                    className={`py-3 px-4 text-xs font-semibold border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
                      previewTab === "invalid"
                        ? "border-[#9ef587] text-[#9ef587] bg-white/[0.04]"
                        : "border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                    onClick={() => setPreviewTab("invalid")}
                  >
                    <XCircle className="h-4 w-4 text-rose-400" />
                    Invalid Rows ({preview.invalidCount})
                  </button>
                </div>

                <div className="p-4">
                  {previewTab === "valid" && (
                    <Table
                      key="valid"
                      rows={preview.validRows}
                      rowKey={(r) => `${r.rowNumber ?? ""}-${r.orderId ?? "auto"}-${r.name ?? ""}`}
                      empty="No valid rows ready to import."
                      cols={validRowColumns}
                    />
                  )}

                  {previewTab === "existing" && (
                    <Table
                      key="existing"
                      rows={preview.existingRows}
                      rowKey={(r) => `${r.orderId}-${r.rowNumber}`}
                      empty="No existing or voided Order IDs found."
                      cols={[
                        {
                          header: "Row",
                          cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber}</span>,
                        },
                        {
                          header: "Order ID",
                          cell: (r) => (
                            <code className="font-mono text-xs text-amber-300 font-semibold">
                              {r.orderId}
                            </code>
                          ),
                        },
                        { header: "Attendee Name", cell: (r) => r.name || "—" },
                        {
                          header: "Reason / State",
                          cell: (r) => (
                            <span className="text-xs text-zinc-300">
                              {r.reason || r.state || "Already assigned or voided"}
                            </span>
                          ),
                        },
                      ]}
                    />
                  )}

                  {previewTab === "invalid" && (
                    <Table
                      key="invalid"
                      rows={preview.invalidRows}
                      rowKey={(r) => `${r.rowNumber}-${r.orderId || "err"}`}
                      empty="No validation errors found in spreadsheet."
                      cols={[
                        {
                          header: "Row",
                          cell: (r) => <span className="text-xs text-zinc-500">#{r.rowNumber}</span>,
                        },
                        {
                          header: "Order ID",
                          cell: (r) => (
                            <code className="font-mono text-xs text-zinc-200">
                              {r.orderId || "—"}
                            </code>
                          ),
                        },
                        {
                          header: "Validation Errors",
                          cell: (r) => (
                            <div className="text-xs text-rose-300">
                              {Array.isArray(r.errors) ? r.errors.join(", ") : String(r.errors)}
                            </div>
                          ),
                        },
                      ]}
                    />
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* CASE 3: UPLOAD SCREEN & COLUMN MAPPING RESOLVER */
            <div className="space-y-6">
              <div className="card p-6" data-tour="import-upload">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      Import Attendees (.xlsx / .csv)
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2" data-tour="import-template">
                    {canViewAttendees && (
                      <button
                        type="button"
                        className="btn text-xs"
                        onClick={() => setShowSchemaInfo((v) => !v)}
                      >
                        <Info className="h-4 w-4 text-[#9ef587]" />
                        {showSchemaInfo ? "Hide Expected Columns" : "Expected Columns"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn inline-flex items-center gap-2 text-xs"
                      onClick={async () => {
                        await downloadAttendeeImportTemplate({
                          eventName: selectedEvent?.eventName,
                          fields: canViewAttendees ? activeFields : undefined,
                          orderIdHeader: config?.orderIdExcelAliases?.[0],
                          nameHeader: config?.nameExcelAliases?.[0],
                        });
                        toast("Event Excel template downloaded", "success");
                      }}
                    >
                      <Download className="h-4 w-4 text-[#9ef587]" />
                      Download Template (.xlsx)
                    </button>
                  </div>
                </div>

                {/* Expected Columns & Aliases Reference */}
                {canViewAttendees && showSchemaInfo && (
                  <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 space-y-3">
                    {schemaLoading ? (
                      <BrandLoader compact label="Loading event schema..." />
                    ) : (
                      <>
                        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          Active Columns &amp; Recognized Aliases
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white">Order ID</span>
                              <span className="text-[10px] font-semibold text-zinc-400">OPTIONAL</span>
                            </div>
                            <div className="mt-1 text-zinc-400">
                              Auto-generated if omitted. Aliases: {(config?.orderIdExcelAliases || ["Order ID"]).join(", ")}
                            </div>
                          </div>

                          <div className="rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white">Name</span>
                              <span className="text-[10px] font-semibold text-[#9ef587]">REQUIRED</span>
                            </div>
                            <div className="mt-1 text-zinc-400">
                              Aliases: {(config?.nameExcelAliases || ["Name"]).join(", ")} (or First + Last Name)
                            </div>
                          </div>

                          {activeFields.map((f) => (
                            <div
                              key={f.fieldKey}
                              className="rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-white">{f.fieldName}</span>
                                <span
                                  className={`text-[10px] font-semibold ${
                                    f.isRequired ? "text-[#9ef587]" : "text-zinc-400"
                                  }`}
                                >
                                  {f.isRequired ? "REQUIRED" : f.dataType}
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[11px] text-zinc-400">
                                Key: {f.fieldKey} · {f.dataType}
                              </div>
                              {f.excelAliases?.length > 0 && (
                                <div className="mt-0.5 text-zinc-400">
                                  Aliases: {f.excelAliases.join(", ")}
                                </div>
                              )}
                              {f.options && f.options.length > 0 && (
                                <div className="mt-0.5 text-zinc-400">
                                  Options: {f.options.join(", ")}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {uploadError && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {/* Column Mapping Resolver for AMBIGUOUS_COLUMN_MAPPING / MISSING_COLUMNS */}
                {mappingPrompt && selectedFile && (
                  <form
                    onSubmit={(e) => void handleSubmitMapping(e, mappingPrompt.draftMapping)}
                    className="mt-5 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-amber-200 flex items-center gap-2">
                          <SlidersHorizontal className="h-4 w-4" />
                          Resolve Column Mapping ({mappingPrompt.code})
                        </h3>
                        <p className="mt-1 text-xs text-amber-100/80">
                          Select which spreadsheet column in <strong>{selectedFile.name}</strong> maps to each target field, then preview again.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn py-1 px-2.5 text-xs"
                        onClick={resetUploadFlow}
                      >
                        Choose Another File
                      </button>
                    </div>

                    {mappingPrompt.errors.length > 0 && (
                      <ul className="list-inside list-disc text-xs text-rose-200 space-y-0.5">
                        {mappingPrompt.errors.map((errMsg, idx) => (
                          <li key={idx}>{errMsg}</li>
                        ))}
                      </ul>
                    )}

                    {mappingPrompt.headers.length === 0 ? (
                      <p className="text-xs text-amber-200">
                        Could not detect spreadsheet column headers. Please check your file headers and re-upload.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {mappingTargets.map((target) => (
                          <div key={target.key}>
                            <label className="label text-zinc-200" htmlFor={`map-${target.key}`}>
                              {target.label} (<code className="font-mono">{target.key}</code>)
                              {target.required ? " *" : ""}
                            </label>
                            <select
                              id={`map-${target.key}`}
                              className="input text-xs"
                              value={mappingPrompt.draftMapping[target.key] ?? ""}
                              onChange={(e) =>
                                setMappingPrompt((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        draftMapping: {
                                          ...prev.draftMapping,
                                          [target.key]: e.target.value,
                                        },
                                      }
                                    : null
                                )
                              }
                            >
                              <option value="">
                                {target.key === "order_id"
                                  ? "— Auto-generate (No Column) —"
                                  : "— Auto / Unmapped —"}
                              </option>
                              {mappingPrompt.headers.map((header) => (
                                <option key={header} value={header}>
                                  {header}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        className="btn btn-primary text-xs"
                        disabled={uploading || mappingPrompt.headers.length === 0}
                      >
                        {uploading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Re-previewing...
                          </>
                        ) : (
                          "Preview with Selected Mapping"
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Drag & Drop Upload Zone */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) =>
                    (e.key === "Enter" || e.key === " ") && fileInputRef.current?.click()
                  }
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    if (e.dataTransfer.files?.[0]) void handleFileSelect(e.dataTransfer.files[0]);
                  }}
                  className={`mt-5 cursor-pointer rounded-2xl border-2 border-dashed p-12 text-center transition-colors ${
                    drag
                      ? "border-[#9ef587] bg-[#9ef587]/10"
                      : "border-white/15 bg-black/25 hover:border-[#9ef587]/45 hover:bg-white/[0.03]"
                  }`}
                >
                  {uploading ? (
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="h-10 w-10 animate-spin text-[#9ef587]" />
                      <p className="text-sm font-medium text-zinc-200">
                        Validating spreadsheet...
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-[#9ef587] ring-1 ring-emerald-400/25">
                        <Upload className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-100">
                        Drop .xlsx or .csv file here, or click to browse
                      </p>
                      <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-400">
                        .xlsx / UTF-8 .csv
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void handleFileSelect(e.target.files[0]);
                  }}
                />
              </div>
            </div>
          )}
        </>
      )}

      {passImportedRow && passImportedRow.scanId && (
        <Modal
          title={`Scan Pass · ${passImportedRow.name || passImportedRow.orderId}`}
          onClose={() => setPassImportedRow(null)}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Order ID</span>
              <code className="font-mono text-zinc-200">{passImportedRow.orderId}</code>
            </div>
            <ScanCodePreview
              scanId={passImportedRow.scanId}
              attendeeName={passImportedRow.name}
              format={activeCodeFormat}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
