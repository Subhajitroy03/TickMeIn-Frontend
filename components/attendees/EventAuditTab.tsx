"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Eye, History, RefreshCw, Search, X } from "lucide-react";
import { Modal, Pagination, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import * as api from "@/lib/api";
import type { EventAuditItem } from "@/lib/types";

const ENTITY_TYPE_LABELS: Record<string, string> = {
  attendee: "Attendee",
  attendee_field: "Dynamic Field",
  attendee_config: "Event Settings",
  event: "Event Settings",
  attendee_import: "Spreadsheet Import",
  attendee_export: "Excel Export",
  order_id_batch: "Order ID Batch",
  order_id: "Order ID",
  counter: "Counter",
};

const ACTION_LABELS: Record<string, { label: string; tone: "good" | "warn" | "neutral" }> = {
  "attendee.created": { label: "Added attendee", tone: "good" },
  "attendee.updated": { label: "Updated attendee", tone: "neutral" },
  "attendee.archived": { label: "Archived attendee", tone: "warn" },
  "attendee.restored": { label: "Restored attendee", tone: "good" },
  "attendee_field.created": { label: "Added field", tone: "good" },
  "attendee_field.updated": { label: "Updated field", tone: "neutral" },
  "attendee_field.reordered": { label: "Reordered fields", tone: "neutral" },
  "attendee_field.archived": { label: "Archived field", tone: "warn" },
  "attendee_field.restored": { label: "Restored field", tone: "good" },
  "attendee_config.updated": { label: "Updated event settings", tone: "neutral" },
  "attendee_import.previewed": { label: "Uploaded import file", tone: "neutral" },
  "attendee_import.confirmed": { label: "Completed import", tone: "good" },
  "attendee_export.downloaded": { label: "Downloaded Excel export", tone: "neutral" },
  "attendee_export.legacy_downloaded": { label: "Downloaded legacy export", tone: "neutral" },
  "order_ids.generated": { label: "Generated Order IDs", tone: "neutral" },
  "order_ids.voided": { label: "Voided Order ID", tone: "warn" },
  "order_id.voided": { label: "Voided Order ID", tone: "warn" },
};

const PRESET_ENTITY_FILTERS: { value: string; label: string }[] = [
  { value: "attendee", label: "Attendees" },
  { value: "attendee_field", label: "Dynamic Fields" },
  { value: "attendee_config", label: "Event Settings" },
  { value: "attendee_import", label: "Spreadsheet Imports" },
  { value: "attendee_export", label: "Excel Exports" },
];

const PRESET_ACTION_FILTERS: { value: string; label: string }[] = [
  { value: "attendee.created", label: "Added attendee" },
  { value: "attendee.updated", label: "Updated attendee" },
  { value: "attendee.archived", label: "Archived attendee" },
  { value: "attendee.restored", label: "Restored attendee" },
  { value: "attendee_field.created", label: "Added field" },
  { value: "attendee_field.updated", label: "Updated field" },
  { value: "attendee_field.archived", label: "Archived field" },
  { value: "attendee_field.restored", label: "Restored field" },
  { value: "attendee_config.updated", label: "Updated event settings" },
  { value: "attendee_import.previewed", label: "Uploaded import file" },
  { value: "attendee_import.confirmed", label: "Completed import" },
  { value: "attendee_export.downloaded", label: "Downloaded Excel export" },
];

function humanizeCode(raw: string): string {
  return raw
    .replace(/[._]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getEntityLabel(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] || humanizeCode(entityType);
}

function getActionMeta(action: string): { label: string; tone: "good" | "warn" | "neutral" } {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const lower = action.toLowerCase();
  const tone =
    lower.includes("archiv") || lower.includes("void") || lower.includes("delet")
      ? "warn"
      : lower.includes("creat") || lower.includes("restor") || lower.includes("confirm")
      ? "good"
      : "neutral";
  return { label: humanizeCode(action), tone };
}

function formatKeyLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bId\b/g, "ID");
}

function formatFieldVal(val: unknown): string {
  if (val === null || val === undefined || val === "") return "None";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.length > 0 ? val.join(", ") : "None";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

function buildPlainSummary(item: EventAuditItem): string {
  const after = item.after ?? {};
  const before = item.before ?? {};
  const data = Object.keys(after).length > 0 ? after : before;

  const parts: string[] = [];
  if (typeof data.orderId === "string" && data.orderId) {
    parts.push(`Order ID ${data.orderId}`);
  }
  if (typeof data.fieldName === "string" && data.fieldName) {
    parts.push(`Field "${data.fieldName}"`);
  } else if (typeof data.fieldKey === "string" && data.fieldKey) {
    parts.push(`Field "${data.fieldKey}"`);
  }
  if (typeof data.fileName === "string" && data.fileName) {
    parts.push(data.fileName);
  }
  if (typeof data.imported === "number") {
    parts.push(`${data.imported} imported`);
  } else if (typeof data.rowCount === "number") {
    parts.push(`${data.rowCount} rows`);
  } else if (typeof data.totalRows === "number") {
    parts.push(`${data.totalRows} rows`);
  } else if (typeof data.count === "number") {
    parts.push(`${data.count} items`);
  }
  if (typeof data.codeFormat === "string" && data.codeFormat) {
    parts.push(`Pass format: ${data.codeFormat}`);
  }

  if (parts.length > 0) return parts.join(" · ");
  if (item.entityId) {
    return item.entityId.length > 18 ? `Ref ${item.entityId.slice(0, 8)}…` : `Ref ${item.entityId}`;
  }
  return "—";
}

function collectReadableChanges(item: EventAuditItem): { field: string; before?: string; after?: string }[] {
  const before = item.before ?? {};
  const after = item.after ?? {};
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  return keys.map((k) => ({
    field: formatKeyLabel(k),
    before: k in before ? formatFieldVal(before[k]) : undefined,
    after: k in after ? formatFieldVal(after[k]) : undefined,
  }));
}

export default function EventAuditTab({ eventId }: { eventId: string }) {
  const [items, setItems] = useState<EventAuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionFilter, setActionFilter] = useState("");
  const [entityTypeFilter, setEntityTypeFilter] = useState("");
  const [entityIdDraft, setEntityIdDraft] = useState("");
  const [entityIdFilter, setEntityIdFilter] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);

  const [selectedItem, setSelectedItem] = useState<EventAuditItem | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const loadAudit = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.listEventAudit(eventId, {
          page: targetPage,
          pageSize,
          action: actionFilter.trim() || undefined,
          entityType: entityTypeFilter.trim() || undefined,
          entityId: entityIdFilter.trim() || undefined,
        });
        setItems(res.items);
        setTotal(res.pagination.total);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load activity history");
      } finally {
        setLoading(false);
      }
    },
    [eventId, page, pageSize, actionFilter, entityTypeFilter, entityIdFilter]
  );

  useEffect(() => {
    setPage(1);
    setActionFilter("");
    setEntityTypeFilter("");
    setEntityIdDraft("");
    setEntityIdFilter("");
    setSelectedItem(null);
  }, [eventId]);

  useEffect(() => {
    void loadAudit(page);
  }, [loadAudit, page]);

  const handleFilterSubmit = (e: FormEvent) => {
    e.preventDefault();
    const same = entityIdDraft === entityIdFilter;
    setEntityIdFilter(entityIdDraft);
    setPage(1);
    if (same && page === 1) {
      void loadAudit(1);
    }
  };

  const clearFilters = () => {
    setActionFilter("");
    setEntityTypeFilter("");
    setEntityIdDraft("");
    setEntityIdFilter("");
    setPage(1);
  };

  const hasFilters =
    actionFilter.trim() !== "" ||
    entityTypeFilter.trim() !== "" ||
    entityIdDraft.trim() !== "" ||
    entityIdFilter.trim() !== "";

  const entityOptions = useMemo(() => {
    const map = new Map<string, string>(PRESET_ENTITY_FILTERS.map((o) => [o.value, o.label]));
    for (const item of items) {
      if (item.entityType && !map.has(item.entityType)) {
        map.set(item.entityType, getEntityLabel(item.entityType));
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [items]);

  const actionOptions = useMemo(() => {
    const map = new Map<string, string>(PRESET_ACTION_FILTERS.map((o) => [o.value, o.label]));
    for (const item of items) {
      if (item.action && !map.has(item.action)) {
        map.set(item.action, getActionMeta(item.action).label);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [items]);

  const openDetails = (item: EventAuditItem) => {
    setShowRawJson(false);
    setSelectedItem(item);
  };

  const selectedChanges = useMemo(
    () => (selectedItem ? collectReadableChanges(selectedItem) : []),
    [selectedItem]
  );
  const selectedHasBefore = Boolean(
    selectedItem?.before && Object.keys(selectedItem.before).length > 0
  );

  return (
    <div className="space-y-4">
      <div className="card p-4" data-tour="audit-toolbar">
        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label className="label" htmlFor="audit-entity-type">
              Category
            </label>
            <select
              id="audit-entity-type"
              className="input text-xs"
              value={entityTypeFilter}
              onChange={(e) => {
                setEntityTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {entityOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[200px] flex-1">
            <label className="label" htmlFor="audit-action">
              Activity Type
            </label>
            <select
              id="audit-action"
              className="input text-xs"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All activities</option>
              {actionOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[180px] flex-1">
            <label className="label" htmlFor="audit-entity-id">
              Reference ID (optional)
            </label>
            <input
              id="audit-entity-id"
              type="text"
              className="input text-xs"
              placeholder="Exact ID..."
              maxLength={100}
              value={entityIdDraft}
              onChange={(e) => setEntityIdDraft(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <button type="submit" className="btn btn-primary py-2 text-xs">
              <Search className="h-3.5 w-3.5" />
              Search
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn py-2 text-xs"
                title="Reset filters"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAudit(page)}
              disabled={loading}
              className="btn py-2 text-xs"
              title="Refresh activity history"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="card overflow-hidden">
        <Table
          loading={loading}
          rows={items}
          rowKey={(r) => r.id}
          collapsibleToolbar
          showSearch={false}
          showExport={false}
          showCount={false}
          headerTitle={
            <div className="flex items-center gap-2.5">
              <History className="h-4 w-4 text-[#9ef587]" />
              <h3 className="text-base font-semibold text-white">Event Activity History</h3>
              <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-xs font-medium text-zinc-300 tabular-nums">
                {total}
              </span>
            </div>
          }
          empty="No activity recorded matching this filter."
          cols={[
            {
              header: "When",
              cell: (r) => (
                <span className="text-xs text-zinc-300 whitespace-nowrap">{fmtTime(r.createdAt)}</span>
              ),
            },
            {
              header: "Done By",
              cell: (r) => (
                <span className="text-xs font-medium text-zinc-200">
                  {r.actorIdentifier || r.actorId || "System"}
                </span>
              ),
            },
            {
              header: "Activity",
              cell: (r) => {
                const meta = getActionMeta(r.action);
                const pillCls =
                  meta.tone === "good"
                    ? "border-emerald-400/25 bg-emerald-500/10 text-[#9ef587]"
                    : meta.tone === "warn"
                    ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
                    : "border-white/[0.1] bg-white/[0.05] text-zinc-200";
                return (
                  <span className={`inline-flex rounded-lg border px-2.5 py-0.5 text-xs font-medium ${pillCls}`}>
                    {meta.label}
                  </span>
                );
              },
            },
            {
              header: "Area",
              cell: (r) => (
                <span className="text-xs text-zinc-300">{getEntityLabel(r.entityType)}</span>
              ),
            },
            {
              header: "Summary",
              cell: (r) => (
                <span className="text-xs text-zinc-400">{buildPlainSummary(r)}</span>
              ),
            },
            {
              header: "Actions",
              cell: (r) => (
                <button
                  type="button"
                  className="btn py-1 px-2.5 text-xs"
                  onClick={() => openDetails(r)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  View
                </button>
              ),
            },
          ]}
        />

        <Pagination
          total={total}
          page={page}
          size={pageSize}
          onPage={setPage}
          onSize={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      </div>

      {selectedItem && (
        <Modal
          wide
          title={`Activity Details · ${getActionMeta(selectedItem.action).label}`}
          onClose={() => setSelectedItem(null)}
        >
          <div className="space-y-4">
            <div className="grid gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-zinc-400">When</span>
                <p className="mt-0.5 font-medium text-zinc-100">{fmtTime(selectedItem.createdAt)}</p>
              </div>
              <div>
                <span className="text-zinc-400">Done By</span>
                <p className="mt-0.5 font-medium text-zinc-100">
                  {selectedItem.actorIdentifier || selectedItem.actorId || "System"}
                </p>
              </div>
              <div>
                <span className="text-zinc-400">Area</span>
                <p className="mt-0.5 font-medium text-zinc-100">
                  {getEntityLabel(selectedItem.entityType)}
                </p>
              </div>
              <div>
                <span className="text-zinc-400">Reference ID</span>
                <p className="mt-0.5 font-mono text-zinc-200 break-all">
                  {selectedItem.entityId || "—"}
                </p>
              </div>
            </div>

            {selectedChanges.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-white/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/[0.04] text-zinc-400">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Detail</th>
                      {selectedHasBefore && <th className="px-3.5 py-2.5 font-semibold">Before</th>}
                      <th className="px-3.5 py-2.5 font-semibold">
                        {selectedHasBefore ? "After" : "Value"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {selectedChanges.map((row) => (
                      <tr key={row.field} className="bg-black/20">
                        <td className="px-3.5 py-2.5 font-medium text-zinc-200">{row.field}</td>
                        {selectedHasBefore && (
                          <td className="px-3.5 py-2.5 text-zinc-400">{row.before ?? "—"}</td>
                        )}
                        <td className="px-3.5 py-2.5 text-[#9ef587] font-medium">
                          {row.after ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
                No additional details were recorded for this activity.
              </div>
            )}

            <div className="border-t border-white/[0.08] pt-3">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                onClick={() => setShowRawJson((v) => !v)}
              >
                {showRawJson ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                Technical details ({selectedItem.action})
              </button>

              {showRawJson && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="label">Before (JSON)</div>
                    <pre className="max-h-48 overflow-auto rounded-xl border border-white/10 bg-black/45 p-3 font-mono text-xs text-zinc-200">
                      {selectedItem.before ? JSON.stringify(selectedItem.before, null, 2) : "null"}
                    </pre>
                  </div>
                  <div>
                    <div className="label">After (JSON)</div>
                    <pre className="max-h-48 overflow-auto rounded-xl border border-white/10 bg-black/45 p-3 font-mono text-xs text-[#b5f9a3]">
                      {selectedItem.after ? JSON.stringify(selectedItem.after, null, 2) : "null"}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
