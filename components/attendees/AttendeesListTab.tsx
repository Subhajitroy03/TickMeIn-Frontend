"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  Barcode,
  Check,
  ChevronDown,
  Copy,
  FileSpreadsheet,
  Filter,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { Badge, BrandLoader, Detail, Modal, Table, type Col } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import * as api from "@/lib/api";
import type {
  ApiEvent,
  AttendeeCustomValue,
  AttendeeFieldDefinition,
  CodeFormat,
  EventAttendee,
  EventAttendeeActivityResponse,
  EventAttendeeDetailResponse,
} from "@/lib/types";
import {
  DynamicFieldControl,
  buildValidatedCustomValues,
  formatCustomValue,
  formatCustomValuePlain,
  isValidCalendarDate,
  isValidEmail,
  toFormInputValue,
} from "./DynamicFieldInput";
import ScanCodePreview from "./ScanCodePreview";

type SortSelection =
  | { kind: "sortBy"; field: "createdAt" | "name" | "orderId" | "company" | "registrationType"; dir: "asc" | "desc" }
  | { kind: "sortField"; field: string; dir: "asc" | "desc" };

function parseSortSelection(raw: string): SortSelection {
  const [kind, field, dir] = raw.split(":");
  const direction = dir === "asc" ? "asc" : "desc";
  if (kind === "sortField" && field) {
    return { kind: "sortField", field, dir: direction };
  }
  const allowed = ["createdAt", "name", "orderId", "company", "registrationType"] as const;
  const sortByField = allowed.includes(field as (typeof allowed)[number])
    ? (field as (typeof allowed)[number])
    : "createdAt";
  return { kind: "sortBy", field: sortByField, dir: direction };
}

function serializeSortSelection(sel: SortSelection): string {
  return `${sel.kind}:${sel.field}:${sel.dir}`;
}

export default function AttendeesListTab({
  eventId,
  activeFields,
  allFields,
  events,
  codeFormat = "BARCODE",
  canView,
  canCreate,
  canUpdate,
  canRestore,
  canDelete,
  canImport,
  canExport,
  onTotalChange,
  toast,
}: {
  eventId: string;
  activeFields: AttendeeFieldDefinition[];
  allFields: AttendeeFieldDefinition[];
  events: ApiEvent[];
  codeFormat?: CodeFormat;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canRestore: boolean;
  canDelete: boolean;
  canImport: boolean;
  canExport: boolean;
  onTotalChange?: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const eventNameById = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev.eventName])),
    [events]
  );

  // List state
  const [attendees, setAttendees] = useState<EventAttendee[]>([]);
  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState<string | null>(null);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);

  // Search, Filters, Sort & Pagination
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [orderIdFilter, setOrderIdFilter] = useState("");
  const [scanIdFilter, setScanIdFilter] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [contactNoFilter, setContactNoFilter] = useState("");
  const [regTypeFilter, setRegTypeFilter] = useState("");
  const [appliedFixedFilters, setAppliedFixedFilters] = useState({
    orderId: "",
    scanId: "",
    name: "",
    contactNo: "",
    registrationType: "",
  });
  const [dynamicFilterDraft, setDynamicFilterDraft] = useState<Record<string, string>>({});
  const [appliedDynamicFilters, setAppliedDynamicFilters] = useState<
    Record<string, string | number | boolean>
  >({});
  const [filterError, setFilterError] = useState<string | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortSelection, setSortSelection] = useState<SortSelection>({
    kind: "sortBy",
    field: "createdAt",
    dir: "desc",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Export popover state
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportIncludeArchivedAttendees, setExportIncludeArchivedAttendees] = useState(false);
  const [exportIncludeArchivedFields, setExportIncludeArchivedFields] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Detail Modal state
  const [selectedAttendee, setSelectedAttendee] = useState<EventAttendee | null>(null);
  const [detailData, setDetailData] = useState<EventAttendeeDetailResponse | null>(null);
  const [activityData, setActivityData] = useState<EventAttendeeActivityResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "entries" | "rejected">("overview");

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createCustom, setCreateCustom] = useState<Record<string, string | string[]>>({});
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createDetails, setCreateDetails] = useState<string[]>([]);
  const [createdAttendee, setCreatedAttendee] = useState<EventAttendee | null>(null);
  const [copiedCreatedOrderId, setCopiedCreatedOrderId] = useState(false);

  // Edit Modal state
  const [editingAttendee, setEditingAttendee] = useState<EventAttendee | null>(null);
  const [editOrderId, setEditOrderId] = useState("");
  const [editName, setEditName] = useState("");
  const [editCustom, setEditCustom] = useState<Record<string, string | string[]>>({});
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editDetails, setEditDetails] = useState<string[]>([]);

  // Archive / Restore / Scan Pass state
  const [archivingAttendee, setArchivingAttendee] = useState<EventAttendee | null>(null);
  const [archivingBusy, setArchivingBusy] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [copiedScanId, setCopiedScanId] = useState<string | null>(null);
  const [passAttendee, setPassAttendee] = useState<EventAttendee | null>(null);
  const [restoreFailure, setRestoreFailure] = useState<{
    attendeeName: string;
    message: string;
    details: string[];
  } | null>(null);

  // Close export popover on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!exportMenuRef.current?.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [exportMenuOpen]);

  // Reset event-specific filters/pagination when eventId changes
  useEffect(() => {
    setPage(1);
    setSearch("");
    setAppliedSearch("");
    setOrderIdFilter("");
    setScanIdFilter("");
    setNameFilter("");
    setContactNoFilter("");
    setRegTypeFilter("");
    setAppliedFixedFilters({
      orderId: "",
      scanId: "",
      name: "",
      contactNo: "",
      registrationType: "",
    });
    setDynamicFilterDraft({});
    setAppliedDynamicFilters({});
    setFilterError(null);
    setRestoreFailure(null);
    setCreatedAttendee(null);
    setCopiedCreatedOrderId(false);
    setSortSelection({ kind: "sortBy", field: "createdAt", dir: "desc" });
  }, [eventId]);

  // Keep dynamic sort valid if an active field gets archived
  useEffect(() => {
    if (
      sortSelection.kind === "sortField" &&
      !activeFields.some((f) => f.fieldKey === sortSelection.field)
    ) {
      setSortSelection({ kind: "sortBy", field: "createdAt", dir: "desc" });
    }
  }, [activeFields, sortSelection]);

  const loadAttendees = useCallback(
    async (targetPage = page) => {
      if (!canView) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setForbiddenError(null);
      try {
        const data = await api.listEventAttendees(eventId, {
          page: targetPage,
          pageSize,
          q: appliedSearch.trim() || undefined,
          orderId: appliedFixedFilters.orderId.trim() || undefined,
          scanId: appliedFixedFilters.scanId.trim() || undefined,
          name: appliedFixedFilters.name.trim() || undefined,
          contactNo: appliedFixedFilters.contactNo.trim() || undefined,
          registrationType: appliedFixedFilters.registrationType.trim() || undefined,
          includeArchived: includeArchived ? true : undefined,
          fieldFilters:
            Object.keys(appliedDynamicFilters).length > 0
              ? appliedDynamicFilters
              : undefined,
          sortBy: sortSelection.kind === "sortBy" ? sortSelection.field : undefined,
          sortField: sortSelection.kind === "sortField" ? sortSelection.field : undefined,
          sortOrder: sortSelection.dir,
        });
        setAttendees(data.items);
        setTotal(data.pagination.total);
        setTotalPages(Math.max(1, data.pagination.totalPages));
      } catch (err: unknown) {
        if (err instanceof api.ApiError && err.status === 403) {
          setForbiddenError(err.message);
        }
        const details = err instanceof api.ApiError ? api.formatApiErrorDetails(err.details) : [];
        const msg = err instanceof Error ? err.message : "Failed to load attendees";
        setError(details.length > 0 ? `${msg} (${details.join("; ")})` : msg);
      } finally {
        setLoading(false);
      }
    },
    [
      canView,
      eventId,
      page,
      pageSize,
      appliedSearch,
      appliedFixedFilters,
      includeArchived,
      appliedDynamicFilters,
      sortSelection,
    ]
  );

  useEffect(() => {
    void loadAttendees(page);
  }, [loadAttendees, page]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const sameSearch = search === appliedSearch;
    setAppliedSearch(search);
    setPage(1);
    if (sameSearch && page === 1) {
      void loadAttendees(1);
    }
  };

  const handleApplyFilters = (e: FormEvent) => {
    e.preventDefault();
    setFilterError(null);

    const typed: Record<string, string | number | boolean> = {};
    const errors: string[] = [];

    for (const field of activeFields) {
      const raw = (dynamicFilterDraft[field.fieldKey] ?? "").trim();
      if (!raw) continue;

      switch (field.dataType) {
        case "NUMBER": {
          const n = Number(raw);
          if (!Number.isFinite(n)) {
            errors.push(`${field.fieldName} filter must be a valid number.`);
          } else {
            typed[field.fieldKey] = n;
          }
          break;
        }
        case "BOOLEAN": {
          if (raw === "true") typed[field.fieldKey] = true;
          else if (raw === "false") typed[field.fieldKey] = false;
          break;
        }
        case "DATE": {
          if (!isValidCalendarDate(raw)) {
            errors.push(`${field.fieldName} filter must be a valid date (YYYY-MM-DD).`);
          } else {
            typed[field.fieldKey] = raw;
          }
          break;
        }
        case "EMAIL": {
          if (!isValidEmail(raw)) {
            errors.push(`${field.fieldName} filter must be a valid email address.`);
          } else {
            typed[field.fieldKey] = raw;
          }
          break;
        }
        default: {
          typed[field.fieldKey] = raw;
          break;
        }
      }
    }

    if (errors.length > 0) {
      setFilterError(errors[0]);
      return;
    }

    if (Object.keys(typed).length > 10) {
      setFilterError("At most 10 dynamic field filters can be active at once.");
      return;
    }

    if (JSON.stringify(typed).length > 2048) {
      setFilterError("Dynamic filter query exceeds the 2,048-character limit.");
      return;
    }

    const nextFixed = {
      orderId: orderIdFilter,
      scanId: scanIdFilter,
      name: nameFilter,
      contactNo: contactNoFilter,
      registrationType: regTypeFilter,
    };
    const unchanged =
      JSON.stringify(nextFixed) === JSON.stringify(appliedFixedFilters) &&
      JSON.stringify(typed) === JSON.stringify(appliedDynamicFilters) &&
      page === 1;

    setAppliedFixedFilters(nextFixed);
    setAppliedDynamicFilters(typed);
    setPage(1);
    if (unchanged) {
      void loadAttendees(1);
    }
  };

  const handleClearFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setOrderIdFilter("");
    setScanIdFilter("");
    setNameFilter("");
    setContactNoFilter("");
    setRegTypeFilter("");
    setAppliedFixedFilters({
      orderId: "",
      scanId: "",
      name: "",
      contactNo: "",
      registrationType: "",
    });
    setDynamicFilterDraft({});
    setAppliedDynamicFilters({});
    setFilterError(null);
    setPage(1);
  };

  const activeFilterCount =
    (appliedFixedFilters.orderId.trim() ? 1 : 0) +
    (appliedFixedFilters.scanId.trim() ? 1 : 0) +
    (appliedFixedFilters.name.trim() ? 1 : 0) +
    (appliedFixedFilters.contactNo.trim() ? 1 : 0) +
    (appliedFixedFilters.registrationType.trim() ? 1 : 0) +
    Object.keys(appliedDynamicFilters).length;

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await api.downloadEventAttendeesExport(eventId, {
        includeArchivedAttendees: exportIncludeArchivedAttendees,
        includeArchivedFields: exportIncludeArchivedFields,
      });
      setExportMenuOpen(false);
      toast("Event attendee Excel export downloaded", "success");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to export attendees", "error");
    } finally {
      setExportingExcel(false);
    }
  };

  // Details Modal
  const openDetails = async (attendee: EventAttendee) => {
    setSelectedAttendee(attendee);
    setDetailTab("overview");
    setDetailData(null);
    setActivityData(null);
    setDetailLoading(true);
    try {
      const [detailRes, activityRes] = await Promise.all([
        api.getEventAttendee(eventId, attendee.id),
        api.getEventAttendeeActivity(eventId, attendee.id, 1, 50).catch(() => null),
      ]);
      setDetailData(detailRes);
      setActivityData(activityRes);
    } catch {
      toast("Failed to load attendee details", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  // Create Modal
  const openAdd = () => {
    const initialCustom: Record<string, string | string[]> = {};
    for (const f of activeFields) {
      initialCustom[f.fieldKey] = toFormInputValue(f, undefined);
    }
    setCreateName("");
    setCreateCustom(initialCustom);
    setCreateError(null);
    setCreateDetails([]);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateDetails([]);

    const name = createName.trim();
    if (!name) {
      setCreateError("Full Name is required.");
      return;
    }

    const { customValues, errors } = buildValidatedCustomValues(
      activeFields,
      createCustom,
      "create"
    );
    if (errors.length > 0) {
      setCreateError("Please resolve field validation errors.");
      setCreateDetails(errors);
      return;
    }

    setCreateLoading(true);
    try {
      const { attendee: created, message } = await api.createEventAttendee(eventId, {
        name,
        customValues: Object.keys(customValues).length > 0 ? customValues : undefined,
      });
      toast(
        `${message || "Attendee created"} · Order ID: ${created.orderId}`,
        "success"
      );
      setCreateOpen(false);
      setCopiedCreatedOrderId(false);
      setCreatedAttendee(created);
      if (canView) {
        setPage(1);
        await loadAttendees(1);
        onTotalChange?.();
      }
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        setCreateError(err.message);
        setCreateDetails(api.formatApiErrorDetails(err.details));
      } else {
        setCreateError(err instanceof Error ? err.message : "Failed to create attendee");
      }
    } finally {
      setCreateLoading(false);
    }
  };

  // Edit Modal
  const openEdit = (attendee: EventAttendee) => {
    const initialCustom: Record<string, string | string[]> = {};
    for (const f of activeFields) {
      const existingVal = attendee.customValues?.[f.fieldKey];
      initialCustom[f.fieldKey] =
        existingVal !== undefined
          ? toFormInputValue(f, existingVal)
          : f.dataType === "MULTI_SELECT"
          ? []
          : "";
    }
    setEditingAttendee(attendee);
    setEditOrderId(attendee.orderId);
    setEditName(attendee.name);
    setEditCustom(initialCustom);
    setEditError(null);
    setEditDetails([]);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAttendee) return;
    setEditError(null);
    setEditDetails([]);

    const orderId = editOrderId.trim();
    const name = editName.trim();
    if (!orderId || !name) {
      setEditError("Order ID and Name are required.");
      return;
    }

    const { customValues, errors } = buildValidatedCustomValues(
      activeFields,
      editCustom,
      "edit",
      editingAttendee.customValues
    );
    if (errors.length > 0) {
      setEditError("Please resolve field validation errors.");
      setEditDetails(errors);
      return;
    }

    setEditLoading(true);
    try {
      const { message } = await api.updateEventAttendee(eventId, editingAttendee.id, {
        ...(orderId !== editingAttendee.orderId ? { orderId } : {}),
        name,
        customValues,
      });
      toast(message || "Attendee updated successfully", "success");
      setEditingAttendee(null);
      await loadAttendees(page);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.code === "DUPLICATE_ORDER_ID") {
          setEditError(`Order ID '${orderId}' is already assigned to another attendee.`);
        } else if (err.code === "VOID_ORDER_ID") {
          setEditError(`Order ID '${orderId}' has been voided and cannot be assigned.`);
        } else {
          setEditError(err.message);
          setEditDetails(api.formatApiErrorDetails(err.details));
        }
      } else {
        setEditError(err instanceof Error ? err.message : "Failed to update attendee");
      }
    } finally {
      setEditLoading(false);
    }
  };

  // Archive Attendee
  const handleConfirmArchive = async () => {
    if (!archivingAttendee) return;
    setArchivingBusy(true);
    try {
      const { message } = await api.archiveEventAttendee(eventId, archivingAttendee.id);
      toast(message || `Attendee "${archivingAttendee.name}" archived`, "success");
      setArchivingAttendee(null);
      await loadAttendees(page);
      onTotalChange?.();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to archive attendee", "error");
    } finally {
      setArchivingBusy(false);
    }
  };

  // Restore Attendee
  const handleRestore = async (attendee: EventAttendee) => {
    setRestoringId(attendee.id);
    setRestoreFailure(null);
    try {
      const { result, message } = await api.restoreEventAttendee(eventId, attendee.id);
      toast(
        result.restored
          ? message || `Attendee "${attendee.name}" restored`
          : `Attendee "${attendee.name}" is already active`,
        "success"
      );
      await loadAttendees(page);
      onTotalChange?.();
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.code === "INVALID_ATTENDEE_FIELDS") {
        const details = api.formatApiErrorDetails(err.details);
        setRestoreFailure({
          attendeeName: `${attendee.name} (${attendee.orderId})`,
          message:
            err.message ||
            "Saved attendee values do not satisfy the event's current active field rules.",
          details,
        });
        toast("Restore blocked by field validation rules", "error");
      } else {
        toast(err instanceof Error ? err.message : "Failed to restore attendee", "error");
      }
    } finally {
      setRestoringId(null);
    }
  };

  // Dynamic Table Columns
  const copyScanId = (scanId: string) => {
    navigator.clipboard.writeText(scanId);
    setCopiedScanId(scanId);
    setTimeout(() => setCopiedScanId(null), 1600);
  };

  const columns: Col<EventAttendee>[] = useMemo(() => {
    const baseCols: Col<EventAttendee>[] = [
      {
        key: "__orderId",
        header: "Order ID",
        filterValue: (a) => a.orderId,
        sortValue: (a) => a.orderId,
        cell: (a) => (
          <div className="flex items-center gap-1.5">
            <code className="rounded-lg border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 text-xs font-mono font-semibold text-zinc-100">
              {a.orderId}
            </code>
            {a.archivedAt && <Badge value="Archived" />}
          </div>
        ),
      },
      {
        key: "__scanId",
        header: "Scan ID",
        filterValue: (a) => a.scanId || "",
        sortValue: (a) => a.scanId || "",
        cell: (a) =>
          a.scanId ? (
            <div className="flex items-center gap-1.5">
              <code className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2 py-0.5 text-xs font-mono font-semibold text-[#9ef587]">
                {a.scanId}
              </code>
              <button
                type="button"
                onClick={() => copyScanId(a.scanId!)}
                className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                title="Copy Scan ID"
              >
                {copiedScanId === a.scanId ? (
                  <Check className="h-3 w-3 text-[#9ef587]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setPassAttendee(a)}
                className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-[#9ef587]"
                title={codeFormat === "QR" ? "Show QR pass" : "Show Barcode pass"}
              >
                {codeFormat === "QR" ? (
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
      {
        key: "__name",
        header: "Name",
        filterValue: (a) => a.name,
        sortValue: (a) => a.name,
        cell: (a) => <div className="font-semibold text-zinc-100">{a.name}</div>,
      },
    ];

    const dynamicCols: Col<EventAttendee>[] = activeFields.map((field) => ({
      key: `field:${field.fieldKey}`,
      header: field.fieldName,
      filterValue: (a) => formatCustomValuePlain(a.customValues?.[field.fieldKey]),
      sortValue: (a) => {
        const v = a.customValues?.[field.fieldKey];
        if (typeof v === "number") return v;
        return formatCustomValuePlain(v);
      },
      cell: (a) => formatCustomValue(a.customValues?.[field.fieldKey], field),
    }));

    const trailingCols: Col<EventAttendee>[] = [
      {
        key: "__registered",
        header: "Registered",
        sortValue: (a) => a.createdAt,
        cell: (a) => <span className="text-xs text-zinc-400">{fmtDate(a.createdAt)}</span>,
      },
      {
        key: "__actions",
        header: "Actions",
        cell: (a) => {
          const isArchived = Boolean(a.archivedAt);
          return (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="btn py-1 px-2.5 text-xs font-medium"
                onClick={() => void openDetails(a)}
                title="View details & scan history"
              >
                View
              </button>

              {!isArchived && canUpdate && (
                <button
                  type="button"
                  className="btn py-1 px-2 text-xs"
                  onClick={() => openEdit(a)}
                  aria-label={`Edit ${a.name}`}
                  title="Edit attendee"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}

              {isArchived && canRestore && (
                <button
                  type="button"
                  className="btn py-1 px-2.5 text-xs border-emerald-400/25 bg-emerald-500/15 text-[#9ef587] hover:bg-emerald-500/25"
                  onClick={() => void handleRestore(a)}
                  disabled={restoringId === a.id}
                  aria-label={`Restore ${a.name}`}
                  title="Restore archived attendee"
                >
                  {restoringId === a.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Restore
                </button>
              )}

              {!isArchived && canDelete && (
                <button
                  type="button"
                  className="btn py-1 px-2 text-xs border-amber-400/20 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                  onClick={() => setArchivingAttendee(a)}
                  aria-label={`Archive ${a.name}`}
                  title="Archive attendee (preserves history)"
                >
                  <Archive className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        },
      },
    ];

    return [...baseCols, ...dynamicCols, ...trailingCols];
  }, [activeFields, canUpdate, canRestore, canDelete, restoringId, copiedScanId, codeFormat]);

  const activeProfileData = detailData || selectedAttendee;
  const activeFieldKeySet = useMemo(
    () => new Set(activeFields.map((f) => f.fieldKey)),
    [activeFields]
  );
  const allFieldByKey = useMemo(
    () => new Map(allFields.map((f) => [f.fieldKey, f])),
    [allFields]
  );
  const archivedSavedEntries = useMemo(() => {
    const cv = activeProfileData?.customValues || {};
    return Object.entries(cv).filter(
      ([k, v]) => !activeFieldKeySet.has(k) && v !== undefined && v !== null && v !== ""
    );
  }, [activeProfileData, activeFieldKeySet]);

  return (
    <div className="space-y-4">
      {/* Top Action & Filter Bar */}
      {(canView || canExport || canImport || canCreate) && (
        <div className="card p-4 space-y-3" data-tour="attendee-toolbar">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {canView ? (
              <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    className="input pl-9"
                    placeholder="Search Order ID, Scan ID, name, or phone..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn">
                  Search
                </button>
              </form>
            ) : (
              <div className="text-xs text-zinc-400">
                Attendee actions
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2" data-tour="attendee-actions">
              {canView && (
                <>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((v) => !v)}
                    className={`btn text-xs ${
                      filtersOpen || activeFilterCount > 0
                        ? "!border-[#9ef587]/40 !bg-[#9ef587]/15 !text-[#9ef587]"
                        : ""
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    Filters
                    {activeFilterCount > 0 && (
                      <span className="rounded-full bg-[#9ef587] px-1.5 text-[10px] font-bold text-[#07130a]">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  <label className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[#9ef587]"
                      checked={includeArchived}
                      onChange={(e) => {
                        setIncludeArchived(e.target.checked);
                        setPage(1);
                      }}
                    />
                    <span>Include Archived</span>
                  </label>

                  <select
                    className="input !w-auto text-xs"
                    value={serializeSortSelection(sortSelection)}
                    onChange={(e) => {
                      setSortSelection(parseSortSelection(e.target.value));
                      setPage(1);
                    }}
                    aria-label="Sort Attendees"
                  >
                    <option value="sortBy:createdAt:desc">Newest First</option>
                    <option value="sortBy:createdAt:asc">Oldest First</option>
                    <option value="sortBy:name:asc">Name (A–Z)</option>
                    <option value="sortBy:name:desc">Name (Z–A)</option>
                    <option value="sortBy:orderId:asc">Order ID (Asc)</option>
                    <option value="sortBy:orderId:desc">Order ID (Desc)</option>
                    {activeFields.map((f) => (
                      <optgroup key={f.fieldKey} label={f.fieldName}>
                        <option value={`sortField:${f.fieldKey}:asc`}>
                          {f.fieldName} (Asc)
                        </option>
                        <option value={`sortField:${f.fieldKey}:desc`}>
                          {f.fieldName} (Desc)
                        </option>
                      </optgroup>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void loadAttendees(page)}
                    className="btn inline-flex items-center gap-1.5"
                    title="Refresh list"
                    disabled={loading}
                  >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </>
              )}

              {canExport && (
                <div className="relative" ref={exportMenuRef}>
                  <button
                    type="button"
                    className="btn inline-flex items-center gap-1.5"
                    disabled={exportingExcel}
                    onClick={() => setExportMenuOpen((v) => !v)}
                    title="Export event attendees to Excel"
                  >
                    {exportingExcel ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#9ef587]" />
                    ) : (
                      <FileSpreadsheet className="h-4 w-4 text-[#9ef587]" />
                    )}
                    Export Excel
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  </button>

                  {exportMenuOpen && (
                    <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-white/15 bg-[#0c1610]/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-xl space-y-3">
                      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Event Excel Export (.xlsx)
                      </div>

                      <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#9ef587]"
                          checked={exportIncludeArchivedAttendees}
                          onChange={(e) => setExportIncludeArchivedAttendees(e.target.checked)}
                        />
                        <span>Include archived attendees</span>
                      </label>

                      <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#9ef587]"
                          checked={exportIncludeArchivedFields}
                          onChange={(e) => setExportIncludeArchivedFields(e.target.checked)}
                        />
                        <span>Include archived field columns</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => void handleExportExcel()}
                        disabled={exportingExcel}
                        className="btn btn-primary w-full py-2 text-xs"
                      >
                        {exportingExcel ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Exporting...
                          </>
                        ) : (
                          <>
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            Download .xlsx
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {canImport && (
                <Link href="/import" className="btn inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#9ef587]" />
                  Import
                </Link>
              )}

              {canCreate && (
                <button type="button" className="btn btn-primary inline-flex items-center gap-1.5" onClick={openAdd}>
                  <Plus className="h-4 w-4" />
                  Add Attendee
                </button>
              )}
            </div>
          </div>

          {/* Expandable Advanced & Dynamic Field Filters */}
          {canView && filtersOpen && (
            <form
              onSubmit={handleApplyFilters}
              className="border-t border-white/[0.08] pt-3 space-y-3"
            >
              {filterError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{filterError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="label" htmlFor="flt-order-id">
                    Order ID Filter
                  </label>
                  <input
                    id="flt-order-id"
                    type="text"
                    className="input text-xs font-mono"
                    placeholder="Exact or text..."
                    value={orderIdFilter}
                    onChange={(e) => setOrderIdFilter(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="flt-scan-id">
                    Scan ID Filter
                  </label>
                  <input
                    id="flt-scan-id"
                    type="text"
                    className="input text-xs font-mono uppercase"
                    placeholder="Exact 10-char Scan ID..."
                    value={scanIdFilter}
                    onChange={(e) => setScanIdFilter(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="flt-name">
                    Name Filter
                  </label>
                  <input
                    id="flt-name"
                    type="text"
                    className="input text-xs"
                    placeholder="Filter by name..."
                    value={nameFilter}
                    onChange={(e) => setNameFilter(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="flt-contact">
                    Contact Number Filter
                  </label>
                  <input
                    id="flt-contact"
                    type="text"
                    className="input text-xs"
                    placeholder="Filter by contact..."
                    value={contactNoFilter}
                    onChange={(e) => setContactNoFilter(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="flt-reg">
                    Registration Type Filter
                  </label>
                  <input
                    id="flt-reg"
                    type="text"
                    className="input text-xs"
                    placeholder="Filter by registration type..."
                    value={regTypeFilter}
                    onChange={(e) => setRegTypeFilter(e.target.value)}
                  />
                </div>
              </div>

              {activeFields.length > 0 && (
                <div className="space-y-2 border-t border-white/[0.06] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-300">
                      Field Filters (Exact Match)
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {activeFields.map((field) => {
                      const val = dynamicFilterDraft[field.fieldKey] ?? "";
                      return (
                        <div key={field.fieldKey}>
                          <label className="label" htmlFor={`dflt-${field.fieldKey}`}>
                            {field.fieldName}
                          </label>
                          {field.dataType === "BOOLEAN" ? (
                            <select
                              id={`dflt-${field.fieldKey}`}
                              className="input text-xs"
                              value={val}
                              onChange={(e) =>
                                setDynamicFilterDraft((prev) => ({
                                  ...prev,
                                  [field.fieldKey]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Any</option>
                              <option value="true">Yes (true)</option>
                              <option value="false">No (false)</option>
                            </select>
                          ) : field.dataType === "SELECT" || field.dataType === "MULTI_SELECT" ? (
                            <select
                              id={`dflt-${field.fieldKey}`}
                              className="input text-xs"
                              value={val}
                              onChange={(e) =>
                                setDynamicFilterDraft((prev) => ({
                                  ...prev,
                                  [field.fieldKey]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Any</option>
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={`dflt-${field.fieldKey}`}
                              type={
                                field.dataType === "DATE"
                                  ? "date"
                                  : field.dataType === "NUMBER"
                                  ? "number"
                                  : "text"
                              }
                              step={field.dataType === "NUMBER" ? "any" : undefined}
                              className="input text-xs"
                              placeholder={`Exact ${field.fieldName}...`}
                              value={val}
                              onChange={(e) =>
                                setDynamicFilterDraft((prev) => ({
                                  ...prev,
                                  [field.fieldKey]: e.target.value,
                                }))
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  onClick={handleClearFilters}
                >
                  <X className="h-3.5 w-3.5" />
                  Clear All
                </button>
                <button type="submit" className="btn btn-primary py-1.5 px-3.5 text-xs">
                  Apply Filters
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Restore validation failure alert */}
      {restoreFailure && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold">
                  Could not restore {restoreFailure.attendeeName}
                </p>
                <p className="mt-0.5 text-xs text-rose-200/90">{restoreFailure.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRestoreFailure(null)}
              className="text-rose-300 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {restoreFailure.details.length > 0 && (
            <ul className="list-inside list-disc pl-7 text-xs text-rose-300 space-y-0.5">
              {restoreFailure.details.map((d, idx) => (
                <li key={idx}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Restricted / Error / Table */}
      {!canView || forbiddenError ? (
        <AccessDenied
          sectionName="Attendees Directory"
          message={
            forbiddenError ||
            "Viewing the attendees list requires the attendees:view permission."
          }
          showFallbackAction={!canCreate && !canExport}
        />
      ) : (
        <>
          {error && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="card overflow-hidden">
            <Table
              loading={loading}
              rows={attendees}
              rowKey={(a) => a.id}
              showSearch={false}
              showExport={false}
              showCount={false}
              empty="No attendees found for this event matching your criteria."
              cols={columns}
            />

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between border-t border-white/[0.07] px-4 py-3 text-sm text-zinc-400">
              <div>
                Showing{" "}
                <span className="font-medium text-zinc-100">
                  {total > 0 ? (page - 1) * pageSize + 1 : 0}
                </span>{" "}
                to{" "}
                <span className="font-medium text-zinc-100">
                  {Math.min(page * pageSize, total)}
                </span>{" "}
                of <span className="font-medium text-zinc-100">{total}</span> attendees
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
                    type="button"
                    className="btn py-1 px-3 text-xs"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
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
        </>
      )}

      {/* ADD ATTENDEE MODAL */}
      {createOpen && (
        <Modal
          title="Add New Attendee"
          onClose={() => {
            if (!createLoading) setCreateOpen(false);
          }}
          wide
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {createError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="space-y-1">
                  <p>{createError}</p>
                  {createDetails.length > 0 && (
                    <ul className="list-inside list-disc text-xs text-rose-300">
                      {createDetails.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {!canView && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Dynamic fields require <code className="font-mono">attendees:view</code>.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className={activeFields.length === 0 ? "sm:col-span-2" : undefined}>
                <label className="label" htmlFor="att-name">
                  Full Name *
                </label>
                <input
                  id="att-name"
                  className="input"
                  placeholder="e.g. Asha Sharma"
                  maxLength={255}
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  required
                />
              </div>

              {activeFields.map((field) => (
                <div
                  key={field.fieldKey}
                  className={field.dataType === "MULTI_SELECT" ? "sm:col-span-2" : undefined}
                >
                  <label className="label" htmlFor={`create-fld-${field.fieldKey}`}>
                    {field.fieldName}
                    {field.isRequired ? " *" : ""}
                  </label>
                  <DynamicFieldControl
                    id={`create-fld-${field.fieldKey}`}
                    field={field}
                    value={createCustom[field.fieldKey] ?? (field.dataType === "MULTI_SELECT" ? [] : "")}
                    onChange={(next) =>
                      setCreateCustom((prev) => ({ ...prev, [field.fieldKey]: next }))
                    }
                    disabled={createLoading}
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={createLoading}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={createLoading}>
                {createLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Create Attendee
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* CREATED ATTENDEE CONFIRMATION MODAL */}
      {createdAttendee && (
        <Modal
          title="Attendee Created"
          onClose={() => setCreatedAttendee(null)}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3.5 text-sm">
              <div className="text-xs text-zinc-400">Attendee</div>
              <div className="mt-0.5 font-semibold text-white">{createdAttendee.name}</div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Assigned Order ID
                  </div>
                  <code className="mt-1 block font-mono text-base font-bold text-white">
                    {createdAttendee.orderId}
                  </code>
                </div>
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs shrink-0"
                  onClick={() => {
                    navigator.clipboard.writeText(createdAttendee.orderId);
                    setCopiedCreatedOrderId(true);
                    toast("Order ID copied", "success");
                    setTimeout(() => setCopiedCreatedOrderId(false), 1600);
                  }}
                >
                  {copiedCreatedOrderId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#9ef587]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Order ID
                    </>
                  )}
                </button>
              </div>

              {createdAttendee.scanId && (
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Scan ID{" "}
                      <span className="font-normal text-zinc-500">
                        ({codeFormat === "QR" ? "QR check-in" : "Barcode check-in"})
                      </span>
                    </div>
                    <code className="mt-1 block font-mono text-sm font-semibold text-[#9ef587]">
                      {createdAttendee.scanId}
                    </code>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      className="btn py-1.5 px-2.5 text-xs"
                      onClick={() => copyScanId(createdAttendee.scanId!)}
                    >
                      {copiedScanId === createdAttendee.scanId ? (
                        <Check className="h-3.5 w-3.5 text-[#9ef587]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy
                    </button>
                    <button
                      type="button"
                      className="btn py-1.5 px-2.5 text-xs"
                      onClick={() => {
                        const target = createdAttendee;
                        setCreatedAttendee(null);
                        setPassAttendee(target);
                      }}
                    >
                      {codeFormat === "QR" ? (
                        <QrCode className="h-3.5 w-3.5 text-[#9ef587]" />
                      ) : (
                        <Barcode className="h-3.5 w-3.5 text-[#9ef587]" />
                      )}
                      {codeFormat === "QR" ? "QR Pass" : "Barcode"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setCreatedAttendee(null);
                  openAdd();
                }}
              >
                <Plus className="h-4 w-4" />
                Add Another
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setCreatedAttendee(null)}
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* EDIT ATTENDEE MODAL */}
      {editingAttendee && (
        <Modal
          title={`Edit Attendee · ${editingAttendee.name}`}
          onClose={() => {
            if (!editLoading) setEditingAttendee(null);
          }}
          wide
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="space-y-1">
                  <p>{editError}</p>
                  {editDetails.length > 0 && (
                    <ul className="list-inside list-disc text-xs text-rose-300">
                      {editDetails.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {editingAttendee.scanId && (
              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs">
                <span className="text-zinc-400">Immutable Scan ID</span>
                <code className="font-mono font-semibold text-[#9ef587]">{editingAttendee.scanId}</code>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="edit-att-order">
                  Order ID *
                </label>
                <input
                  id="edit-att-order"
                  className="input font-mono font-medium"
                  maxLength={100}
                  value={editOrderId}
                  onChange={(e) => setEditOrderId(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-att-name">
                  Full Name *
                </label>
                <input
                  id="edit-att-name"
                  className="input"
                  maxLength={255}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>

              {activeFields.map((field) => (
                <div
                  key={field.fieldKey}
                  className={field.dataType === "MULTI_SELECT" ? "sm:col-span-2" : undefined}
                >
                  <label className="label" htmlFor={`edit-fld-${field.fieldKey}`}>
                    {field.fieldName}
                    {field.isRequired ? " *" : ""}
                  </label>
                  <DynamicFieldControl
                    id={`edit-fld-${field.fieldKey}`}
                    field={field}
                    value={editCustom[field.fieldKey] ?? (field.dataType === "MULTI_SELECT" ? [] : "")}
                    onChange={(next) =>
                      setEditCustom((prev) => ({ ...prev, [field.fieldKey]: next }))
                    }
                    disabled={editLoading}
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={editLoading}
                onClick={() => setEditingAttendee(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={editLoading}>
                {editLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ARCHIVE ATTENDEE MODAL */}
      {archivingAttendee && (
        <Modal
          title={`Archive Attendee · ${archivingAttendee.name}`}
          onClose={() => {
            if (!archivingBusy) setArchivingAttendee(null);
          }}
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Archive <strong className="text-white">{archivingAttendee.name}</strong> (
              <code className="font-mono text-zinc-200">{archivingAttendee.orderId}</code>)? Custom values and scan history are preserved and can be restored later.
            </p>
            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={archivingBusy}
                onClick={() => setArchivingAttendee(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn border-amber-400/30 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                disabled={archivingBusy}
                onClick={() => void handleConfirmArchive()}
              >
                {archivingBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Archiving...
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    Archive Attendee
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* DETAILS & SCAN HISTORY MODAL */}
      {selectedAttendee && activeProfileData && (
        <Modal
          wide
          title={`${activeProfileData.name} (${activeProfileData.orderId})`}
          onClose={() => setSelectedAttendee(null)}
        >
          <div className="space-y-5">
            <div className="flex border-b border-white/[0.08]">
              <button
                type="button"
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  detailTab === "overview"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setDetailTab("overview")}
              >
                Attendee Profile
              </button>
              <button
                type="button"
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  detailTab === "entries"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setDetailTab("entries")}
              >
                Accepted Scans ({detailData?.entryStats?.totalEntries ?? 0})
              </button>
              <button
                type="button"
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  detailTab === "rejected"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setDetailTab("rejected")}
              >
                Rejected Attempts ({activityData?.rejectedAttempts?.length ?? 0})
              </button>
            </div>

            {detailLoading ? (
              <BrandLoader compact label="Loading attendee activity..." />
            ) : detailTab === "overview" ? (
              <div className="space-y-4">
                {activeProfileData.scanId && (
                  <ScanCodePreview
                    scanId={activeProfileData.scanId}
                    attendeeName={activeProfileData.name}
                    format={codeFormat}
                    compact
                  />
                )}

                <Detail
                  rows={[
                    [
                      "Order ID",
                      <code key="o" className="font-mono text-xs">
                        {activeProfileData.orderId}
                      </code>,
                    ],
                    [
                      "Scan ID (Immutable)",
                      activeProfileData.scanId ? (
                        <code key="sc" className="font-mono text-xs font-semibold text-[#9ef587]">
                          {activeProfileData.scanId}
                        </code>
                      ) : (
                        "—"
                      ),
                    ],
                    ["Full Name", activeProfileData.name],
                    [
                      "Record Status",
                      activeProfileData.archivedAt ? (
                        <div key="st" className="flex items-center gap-2">
                          <Badge value="Archived" />
                          <span className="text-xs text-zinc-400">
                            {fmtTime(activeProfileData.archivedAt)}
                          </span>
                        </div>
                      ) : (
                        <Badge key="st" value="Active" />
                      ),
                    ],
                    ...activeFields.map((field): [string, ReactNode] => [
                      field.fieldName,
                      formatCustomValue(
                        activeProfileData.customValues?.[field.fieldKey],
                        field
                      ),
                    ]),
                    ...archivedSavedEntries.map(([key, val]): [string, ReactNode] => {
                      const archivedField = allFieldByKey.get(key);
                      const label = `${archivedField?.fieldName || key} (Archived field)`;
                      return [
                        label,
                        formatCustomValue(val as AttendeeCustomValue, archivedField),
                      ];
                    }),
                    ["Registered On", fmtDate(activeProfileData.createdAt)],
                    [
                      "UUID",
                      <span key="u" className="font-mono text-xs text-zinc-400">
                        {activeProfileData.id}
                      </span>,
                    ],
                  ]}
                />

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Check-in Statistics
                  </h4>
                  <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <span className="text-xs text-zinc-500">Total Entries</span>
                      <p className="text-xl font-bold text-white tabular-nums">
                        {detailData?.entryStats?.totalEntries ?? 0}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-zinc-500">First Entry</span>
                      <p className="text-xs font-medium text-zinc-200 mt-1">
                        {detailData?.entryStats?.firstEntryAt
                          ? fmtTime(detailData.entryStats.firstEntryAt)
                          : "Never"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-zinc-500">Last Entry</span>
                      <p className="text-xs font-medium text-zinc-200 mt-1">
                        {detailData?.entryStats?.lastEntryAt
                          ? fmtTime(detailData.entryStats.lastEntryAt)
                          : "Never"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : detailTab === "entries" ? (
              <div className="max-h-72 overflow-y-auto rounded-2xl">
                <Table
                  rows={detailData?.recentEntries || activityData?.entries?.items || []}
                  rowKey={(e) => e.id}
                  collapsibleToolbar
                  headerTitle={
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Accepted Scans
                    </span>
                  }
                  empty="No accepted entries recorded for this attendee."
                  cols={[
                    { header: "Time", cell: (e) => fmtTime(e.scannedAt) },
                    {
                      header: "Event",
                      cell: (e) =>
                        e.eventName ||
                        (e.eventId ? eventNameById.get(e.eventId) : undefined) ||
                        "—",
                    },
                    { header: "Counter", cell: (e) => e.counterId },
                    { header: "Device", cell: (e) => e.deviceId },
                    { header: "Operator", cell: (e) => e.operator },
                  ]}
                />
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-2xl">
                <Table
                  rows={activityData?.rejectedAttempts || []}
                  rowKey={(a) => a.id}
                  collapsibleToolbar
                  headerTitle={
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Rejected Attempts
                    </span>
                  }
                  empty="No rejected attempts recorded for this attendee."
                  cols={[
                    { header: "Time", cell: (a) => fmtTime(a.attemptedAt) },
                    {
                      header: "Submitted Code",
                      cell: (a) => (
                        <code className="font-mono text-xs text-zinc-200">
                          {a.submittedScanId || a.scanId || a.submittedOrderId}
                        </code>
                      ),
                    },
                    { header: "Status", cell: (a) => <Badge value={a.status} /> },
                    { header: "Reason", cell: (a) => a.rejectionReason || "—" },
                    { header: "Counter", cell: (a) => a.counterId },
                    { header: "Device", cell: (a) => a.deviceId },
                  ]}
                />
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* QUICK SCAN ID PASS MODAL */}
      {passAttendee && passAttendee.scanId && (
        <Modal
          title={`Scan Pass · ${passAttendee.name}`}
          onClose={() => setPassAttendee(null)}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Order ID</span>
              <code className="font-mono text-zinc-200">{passAttendee.orderId}</code>
            </div>
            <ScanCodePreview
              scanId={passAttendee.scanId}
              attendeeName={passAttendee.name}
              format={codeFormat}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
