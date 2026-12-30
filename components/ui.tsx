"use client";
import { isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Eye,
  EyeOff,
  Filter,
  ListChecks,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { downloadCSV } from "@/lib/export";

const tones: Record<string, string> = {
  Accepted: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  Active: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  ACTIVE: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  ACCEPTED: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  REJECTED: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  NOT_PERMITTED: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  "Not Permitted": "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  Enabled: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  Invalid: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  Inactive: "bg-white/[0.06] text-zinc-300 ring-white/10",
  INACTIVE: "bg-white/[0.06] text-zinc-300 ring-white/10",
  Disabled: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  VEG: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  NON_VEG: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  Present: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  Absent: "bg-white/[0.06] text-zinc-400 ring-white/10",
  Upcoming: "bg-sky-500/15 text-sky-300 ring-sky-400/25",
  Completed: "bg-white/[0.06] text-zinc-300 ring-white/10",
  System: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  Owner: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  RESERVED: "bg-sky-500/15 text-sky-300 ring-sky-400/25",
  ASSIGNED: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  VOID: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  Archived: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  ARCHIVED: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  COMPLETED: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  CONFIRMED: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  FAILED: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  EXPIRED: "bg-white/[0.06] text-zinc-400 ring-white/10",
  PENDING: "bg-sky-500/15 text-sky-300 ring-sky-400/25",
  PARTIAL: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  DRAFT: "bg-white/[0.06] text-zinc-300 ring-white/10",
  READY: "bg-sky-500/15 text-sky-300 ring-sky-400/25",
  SENDING: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  PROCESSING: "bg-sky-500/15 text-sky-300 ring-sky-400/25",
  PAUSED: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  PAUSED_DAILY_LIMIT: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  CANCELLED: "bg-white/[0.06] text-zinc-400 ring-white/10",
  SENT: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  "Accepted by SMTP": "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  SKIPPED: "bg-white/[0.06] text-zinc-400 ring-white/10",
  UNKNOWN: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  TEMPORARY: "bg-amber-500/15 text-amber-300 ring-amber-400/25",
  PERMANENT: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  AUTHENTICATION: "bg-rose-500/15 text-rose-300 ring-rose-400/25",
  Yes: "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25",
  No: "bg-white/[0.06] text-zinc-400 ring-white/10",
};
export function Badge({ value }: { value: string }) {
  return (
    <span className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[value] ?? tones.Inactive}`}>
      {value}
    </span>
  );
}

export function BrandLoader({ label = "Loading...", compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center ${compact ? "gap-2.5 py-6" : "gap-3.5"}`}>
      <div className={`relative ${compact ? "h-8 w-8" : "h-10 w-10"}`}>
        <div className="absolute inset-0 rounded-full bg-[#9ef587]/15 blur-md" aria-hidden="true" />
        <div
          className="relative h-full w-full rounded-full border-[2.5px] border-white/[0.08] border-t-[#9ef587] animate-spin"
          aria-hidden="true"
        />
      </div>
      {label ? (
        <span className="text-xs font-medium tracking-wide text-zinc-400">{label}</span>
      ) : null}
    </div>
  );
}

export function PageIntro({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-sm text-zinc-400">{children}</p><div className="flex gap-2">{actions}</div></div>;
}
export const Notice = ({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) => (
  <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${tone === "warn" ? "border-amber-500/25 bg-amber-500/10 text-amber-200" : "border-[#9ef587]/25 bg-[#9ef587]/10 text-[#c9fcb8]"}`}>{children}</div>
);

export function useDelay(ms = 350) {
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), ms); return () => clearTimeout(t); }, [ms]);
  return loading;
}

export interface Col<T> {
  key?: string;
  header: string;
  cell: (r: T) => ReactNode;
  className?: string;
  sortable?: boolean;
  filterable?: boolean;
  sortValue?: (r: T) => string | number;
  filterValue?: (r: T) => string;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseFormattedDate(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})(?:,\s*(\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const mon = MONTHS[m[2].toLowerCase()];
  if (mon === undefined) return null;
  return new Date(Number(m[3]), mon, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0)).getTime();
}

function extractCellText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractCellText).filter(Boolean).join(" ").trim();
  if (isValidElement(node)) {
    const props = node.props as Record<string, unknown>;
    // For form selects/inputs or Badge components, prefer explicit value without scanning <option> children
    if (node.type === "select" || node.type === "input") {
      return props.value != null ? String(props.value) : "";
    }
    const parts: string[] = [];
    if (props.value !== undefined && typeof props.value !== "object") {
      parts.push(String(props.value));
    }
    if (props.children !== undefined) {
      const childText = extractCellText(props.children as ReactNode);
      if (childText) parts.push(childText);
    }
    return parts.join(" ").trim();
  }
  return "";
}

function compareCellValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const sa = String(a).trim();
  const sb = String(b).trim();
  if (!sa && !sb) return 0;
  if (!sa || sa === "—") return 1;
  if (!sb || sb === "—") return -1;

  const numA = Number(sa.replace(/,/g, ""));
  const numB = Number(sb.replace(/,/g, ""));
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && /^-?[\d,]+(\.\d+)?$/.test(sa) && /^-?[\d,]+(\.\d+)?$/.test(sb)) {
    return numA - numB;
  }

  const da = parseFormattedDate(sa);
  const db = parseFormattedDate(sb);
  if (da !== null && db !== null) return da - db;

  return sa.localeCompare(sb, undefined, { numeric: true, sensitivity: "base" });
}

export function Table<T>({
  cols,
  rows,
  rowKey,
  loading,
  empty = "No records match your filters.",
  className = "",
  containerClassName = "",
  searchPlaceholder,
  showSearch = true,
  showExport = true,
  showCount = true,
  collapsibleToolbar = false,
  headerTitle,
  headerAction,
}: {
  cols: Col<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  loading?: boolean;
  empty?: string;
  className?: string;
  containerClassName?: string;
  searchPlaceholder?: string;
  showSearch?: boolean;
  showExport?: boolean;
  showCount?: boolean;
  collapsibleToolbar?: boolean;
  headerTitle?: ReactNode;
  headerAction?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"include" | "exclude">("include");
  const [showColFilters, setShowColFilters] = useState(false);
  const [colFilters, setColFilters] = useState<Record<string, string>>({});
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => new Set());
  const [sortConfig, setSortConfig] = useState<{ header: string; dir: "asc" | "desc" } | null>(null);
  const [compact, setCompact] = useState(false);
  const [pickMode, setPickMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [toolsOpen, setToolsOpen] = useState(false);
  const [colsMenuOpen, setColsMenuOpen] = useState(false);
  const [colsMenuPos, setColsMenuPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const colsBtnRef = useRef<HTMLButtonElement>(null);
  const colsPopoverRef = useRef<HTMLDivElement>(null);

  const updateColsMenuPos = () => {
    const btn = colsBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 232;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(rect.left, vw - menuWidth - 8));
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    if (spaceBelow >= 240 || spaceBelow >= spaceAbove) {
      setColsMenuPos({
        left,
        top: rect.bottom + 6,
        maxHeight: Math.max(140, Math.min(340, spaceBelow)),
      });
    } else {
      setColsMenuPos({
        left,
        bottom: vh - rect.top + 6,
        maxHeight: Math.max(140, Math.min(340, spaceAbove)),
      });
    }
  };

  useEffect(() => {
    if (!colsMenuOpen) {
      setColsMenuPos(null);
      return;
    }
    updateColsMenuPos();
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        colsBtnRef.current?.contains(target) ||
        colsPopoverRef.current?.contains(target)
      ) {
        return;
      }
      setColsMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setColsMenuOpen(false);
      }
    };
    window.addEventListener("resize", updateColsMenuPos);
    window.addEventListener("scroll", updateColsMenuPos, true);
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("resize", updateColsMenuPos);
      window.removeEventListener("scroll", updateColsMenuPos, true);
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [colsMenuOpen]);

  const isActionHeader = (header: string) => /^(action|actions)$/i.test(header.trim());

  // Extract string values for every row x column once per rows/cols update
  const colId = (c: Col<T>) => c.key ?? c.header;
  const rowCache = useMemo(() => {
    return rows.map((row) => {
      const key = rowKey(row);
      const textByHeader: Record<string, string> = {};
      const sortByHeader: Record<string, string | number> = {};
      for (const col of cols) {
        const cid = colId(col);
        if (isActionHeader(col.header)) {
          textByHeader[cid] = "";
          sortByHeader[cid] = "";
          continue;
        }
        const extracted = col.filterValue ? col.filterValue(row) : extractCellText(col.cell(row));
        textByHeader[cid] = extracted;
        sortByHeader[cid] = col.sortValue ? col.sortValue(row) : extracted;
      }
      return { row, key, textByHeader, sortByHeader };
    });
  }, [rows, cols, rowKey]);

  // Unique dropdown values for low-cardinality columns
  const colUniqueValues = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const col of cols) {
      const cid = colId(col);
      if (isActionHeader(col.header) || col.filterable === false) continue;
      const set = new Set<string>();
      for (const item of rowCache) {
        const val = (item.textByHeader[cid] || "").trim();
        if (val && val !== "—") set.add(val);
        if (set.size > 14) break;
      }
      if (set.size >= 2 && set.size <= 14) {
        map[cid] = Array.from(set).sort((a, b) => a.localeCompare(b));
      }
    }
    return map;
  }, [rowCache, cols]);

  const validHeaders = useMemo(() => new Set(cols.map((c) => colId(c))), [cols]);

  const visibleCols = useMemo(() => {
    const active = cols.filter((c) => !hiddenCols.has(colId(c)));
    return active.length > 0 ? active : cols;
  }, [cols, hiddenCols]);

  const processedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeColFilters = Object.entries(colFilters).filter(
      ([cid, v]) => validHeaders.has(cid) && v.trim() !== ""
    );

    let filtered = rowCache.filter((item) => {
      if (hiddenKeys.has(item.key)) return false;

      if (q) {
        const rowHaystack = visibleCols
          .filter((c) => !isActionHeader(c.header))
          .map((c) => item.textByHeader[colId(c)] || "")
          .join(" ")
          .toLowerCase();
        const matches = rowHaystack.includes(q);
        if (filterMode === "include" && !matches) return false;
        if (filterMode === "exclude" && matches) return false;
      }

      for (const [cid, filterVal] of activeColFilters) {
        const cellVal = (item.textByHeader[cid] || "").trim().toLowerCase();
        const target = filterVal.trim().toLowerCase();
        if (colUniqueValues[cid]) {
          if (cellVal !== target) return false;
        } else if (!cellVal.includes(target)) {
          return false;
        }
      }

      return true;
    });

    if (sortConfig && validHeaders.has(sortConfig.header)) {
      const { header, dir } = sortConfig;
      filtered = [...filtered].sort((a, b) => {
        const cmp = compareCellValues(a.sortByHeader[header] ?? "", b.sortByHeader[header] ?? "");
        return dir === "asc" ? cmp : -cmp;
      });
    }

    return filtered;
  }, [rowCache, visibleCols, validHeaders, query, filterMode, colFilters, hiddenKeys, sortConfig, colUniqueValues]);

  const activeColFilterCount = Object.entries(colFilters).filter(
    ([header, v]) => validHeaders.has(header) && v.trim() !== ""
  ).length;
  const hasActiveModifications =
    query.trim() !== "" ||
    activeColFilterCount > 0 ||
    hiddenCols.size > 0 ||
    hiddenKeys.size > 0 ||
    (sortConfig !== null && validHeaders.has(sortConfig.header));

  const resetAll = () => {
    setQuery("");
    setFilterMode("include");
    setColFilters({});
    setHiddenCols(new Set());
    setHiddenKeys(new Set());
    setSelectedKeys(new Set());
    setSortConfig(null);
  };

  const toggleCol = (cid: string) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) {
        next.delete(cid);
      } else {
        const remaining = cols.filter((c) => !next.has(colId(c)) && colId(c) !== cid);
        if (remaining.length > 0) next.add(cid);
      }
      return next;
    });
  };

  const toggleSort = (header: string) => {
    setSortConfig((prev) => {
      if (!prev || prev.header !== header) return { header, dir: "asc" };
      if (prev.dir === "asc") return { header, dir: "desc" };
      return null;
    });
  };

  const allVisibleSelected =
    processedItems.length > 0 && processedItems.every((item) => selectedKeys.has(item.key));

  const toggleSelectAll = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        processedItems.forEach((item) => next.delete(item.key));
      } else {
        processedItems.forEach((item) => next.add(item.key));
      }
      return next;
    });
  };

  const toggleSelectRow = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const hideSelectedRows = () => {
    if (selectedKeys.size === 0) return;
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      selectedKeys.forEach((k) => next.add(k));
      return next;
    });
    setSelectedKeys(new Set());
  };

  const keepOnlySelectedRows = () => {
    if (selectedKeys.size === 0) return;
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      for (const item of rowCache) {
        if (!selectedKeys.has(item.key)) next.add(item.key);
      }
      return next;
    });
    setSelectedKeys(new Set());
  };

  const exportVisibleCSV = () => {
    const exportCols = visibleCols.filter((c) => !isActionHeader(c.header));
    const headers = exportCols.map((c) => c.header);
    const csvRows = processedItems.map((item) => {
      const out: Record<string, string> = {};
      for (const col of exportCols) {
        out[col.header] = item.textByHeader[colId(col)] || "";
      }
      return out;
    });
    downloadCSV(csvRows, "table-export.csv", headers);
  };

  const showToolbarBar = !collapsibleToolbar || toolsOpen;
  const isRowFiltered = processedItems.length !== rows.length;

  const renderRowSearchInput = (placeholderText: string) => (
    <div className="relative flex items-center flex-1 max-w-xs min-w-[175px]">
      <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-400" />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={filterMode === "include" ? placeholderText : "Exclude rows matching..."}
        className="w-full rounded-xl border border-white/10 bg-black/40 py-1.5 pl-8 pr-16 text-xs text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-[#9ef587]/60 focus:outline-none"
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery("")}
          className="absolute right-14 rounded p-0.5 text-zinc-400 hover:text-white"
          aria-label="Clear filter"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      <button
        type="button"
        onClick={() => setFilterMode((m) => (m === "include" ? "exclude" : "include"))}
        className={`absolute right-1.5 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
          filterMode === "exclude"
            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/30"
            : "bg-white/[0.07] text-zinc-300 hover:bg-white/[0.12]"
        }`}
        title={filterMode === "include" ? "Showing matching rows (click to exclude)" : "Hiding matching rows (click to include)"}
      >
        {filterMode === "include" ? "Show" : "Hide"}
      </button>
    </div>
  );

  return (
    <div className="tmi-table-root overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a130d]/60">
      {/* Optional Integrated Card Header */}
      {(headerTitle || headerAction || collapsibleToolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-3.5">
          <div className="flex items-center gap-2.5">{headerTitle}</div>
          <div className="flex items-center gap-2">
            {collapsibleToolbar && (
              <button
                type="button"
                onClick={() => setToolsOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  toolsOpen || hasActiveModifications
                    ? "border-[#9ef587]/40 bg-[#9ef587]/15 text-[#9ef587]"
                    : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                }`}
                title="Filter, hide rows, choose columns, export"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Table Tools</span>
                {hasActiveModifications && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#9ef587]" />
                )}
              </button>
            )}
            {headerAction}
          </div>
        </div>
      )}

      {/* Interactive Table Toolbar */}
      {showToolbarBar && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 ${
            showSearch ? "bg-white/[0.02] py-2.5" : "bg-white/[0.015] py-2"
          }`}
        >
          <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[200px]">
            {showSearch && renderRowSearchInput(searchPlaceholder || "Filter rows...")}

            <button
            type="button"
            onClick={() => setShowColFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showColFilters || activeColFilterCount > 0
                ? "border-[#9ef587]/40 bg-[#9ef587]/15 text-[#9ef587]"
                : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            }`}
            title="Toggle column data filters"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{showSearch ? "Filters" : "Column Filters"}</span>
            {activeColFilterCount > 0 && (
              <span className="rounded-full bg-[#9ef587] px-1.5 text-[10px] font-bold text-[#07130a]">
                {activeColFilterCount}
              </span>
            )}
          </button>

          <div className="relative">
            <button
              ref={colsBtnRef}
              type="button"
              onClick={() => setColsMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                hiddenCols.size > 0 || colsMenuOpen
                  ? "border-[#9ef587]/40 bg-[#9ef587]/15 text-[#9ef587]"
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
              }`}
              title="Choose visible columns"
              aria-expanded={colsMenuOpen}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>
                Columns {visibleCols.length}/{cols.length}
              </span>
            </button>

            {colsMenuOpen &&
              colsMenuPos &&
              typeof document !== "undefined" &&
              createPortal(
                <div
                  ref={colsPopoverRef}
                  style={{
                    position: "fixed",
                    left: colsMenuPos.left,
                    top: colsMenuPos.top,
                    bottom: colsMenuPos.bottom,
                    maxHeight: colsMenuPos.maxHeight,
                  }}
                  className="z-[70] flex w-[232px] flex-col rounded-2xl border border-white/15 bg-[#0c1610]/95 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_0_1px_rgba(158,245,135,0.08)] backdrop-blur-xl"
                >
                  <div className="mb-1.5 flex shrink-0 items-center justify-between border-b border-white/[0.08] px-2 pb-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Visible Columns
                    </span>
                    {hiddenCols.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setHiddenCols(new Set())}
                        className="text-[11px] font-semibold text-[#9ef587] hover:underline"
                      >
                        All
                      </button>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto overflow-x-hidden space-y-0.5 pr-0.5">
                    {cols.map((col) => {
                      const cid = colId(col);
                      const isVisible = !hiddenCols.has(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => toggleCol(cid)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.07]"
                        >
                          <span className="truncate">{col.header}</span>
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              isVisible
                                ? "border-[#9ef587] bg-[#9ef587] text-[#07130a]"
                                : "border-white/25 bg-black/30"
                            }`}
                          >
                            {isVisible && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>,
                document.body
              )}
          </div>

          <button
            type="button"
            onClick={() => {
              setPickMode((v) => !v);
              setSelectedKeys(new Set());
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              pickMode || hiddenKeys.size > 0
                ? "border-[#9ef587]/40 bg-[#9ef587]/15 text-[#9ef587]"
                : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            }`}
            title="Select rows to keep or hide"
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>Rows</span>
          </button>

          {pickMode && selectedKeys.size > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={keepOnlySelectedRows}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-[#9ef587] hover:bg-emerald-500/25"
              >
                <Eye className="h-3 w-3" />
                Keep ({selectedKeys.size})
              </button>
              <button
                type="button"
                onClick={hideSelectedRows}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
              >
                <EyeOff className="h-3 w-3" />
                Hide ({selectedKeys.size})
              </button>
            </div>
          )}

          {hiddenKeys.size > 0 && (
            <button
              type="button"
              onClick={() => setHiddenKeys(new Set())}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
            >
              <Eye className="h-3 w-3" />
              Restore {hiddenKeys.size} hidden
            </button>
          )}
        </div>

          <div className="flex items-center gap-2">
            {(showCount || isRowFiltered) && (
              <span className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-400 tabular-nums">
                {!isRowFiltered
                  ? `${rows.length} ${rows.length === 1 ? "row" : "rows"}`
                  : `${processedItems.length} / ${rows.length} shown`}
              </span>
            )}

            {hasActiveModifications && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                title="Reset table filters, sorting & columns"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setCompact((v) => !v)}
              className={`inline-flex items-center justify-center rounded-xl border p-1.5 transition-colors ${
                compact
                  ? "border-[#9ef587]/40 bg-[#9ef587]/15 text-[#9ef587]"
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
              }`}
              title={compact ? "Switch to comfortable density" : "Switch to compact density"}
              aria-label="Toggle table density"
            >
              {compact ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
            </button>

            {showExport && (
              <button
                type="button"
                onClick={exportVisibleCSV}
                disabled={processedItems.length === 0}
                className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-1.5 text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
                title="Export visible rows as CSV"
                aria-label="Export visible rows as CSV"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Show/Hide Row Text Drawer when primary toolbar omits search */}
      {!showSearch && (showColFilters || query.trim() !== "") && (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-white/[0.06] bg-black/25 px-3.5 py-2">
          {renderRowSearchInput("Include or exclude visible rows...")}
        </div>
      )}

      {/* Scrollable Data Table */}
      <div className={`overflow-x-auto table-container ${compact ? "tmi-compact" : ""} ${containerClassName}`}>
        <table className={`w-full min-w-full border-collapse ${className}`}>
          <thead>
            <tr>
              {pickMode && (
                <th className="th w-10 text-center" scope="col">
                  <input
                    type="checkbox"
                    className="accent-[#9ef587] cursor-pointer"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all visible rows"
                  />
                </th>
              )}
              {visibleCols.map((c) => {
                const cid = colId(c);
                const canSort = c.sortable !== false && !isActionHeader(c.header);
                const sorted = sortConfig?.header === cid ? sortConfig.dir : null;
                return (
                  <th key={cid} className={`th ${c.className ?? ""}`} scope="col">
                    {canSort ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(cid)}
                        className={`inline-flex items-center gap-1.5 rounded-md py-0.5 transition-colors ${
                          sorted ? "text-[#9ef587]" : "text-zinc-400 hover:text-zinc-100"
                        }`}
                        title={`Sort by ${c.header}`}
                      >
                        <span>{c.header}</span>
                        {sorted === "asc" ? (
                          <ArrowUp className="h-3 w-3 text-[#9ef587]" />
                        ) : sorted === "desc" ? (
                          <ArrowDown className="h-3 w-3 text-[#9ef587]" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>

            {showColFilters && (
              <tr className="bg-black/25">
                {pickMode && <th className="border-b border-white/[0.07] px-2 py-2" />}
                {visibleCols.map((c) => {
                  const cid = colId(c);
                  const canFilter = c.filterable !== false && !isActionHeader(c.header);
                  const uniqueVals = colUniqueValues[cid];
                  const currentVal = colFilters[cid] || "";
                  return (
                    <th key={`${cid}-filter`} className="border-b border-white/[0.07] px-3 py-2 font-normal">
                      {!canFilter ? null : uniqueVals ? (
                        <select
                          value={currentVal}
                          onChange={(e) =>
                            setColFilters((prev) => ({ ...prev, [cid]: e.target.value }))
                          }
                          className="w-full min-w-[90px] rounded-lg border border-white/10 bg-black/45 px-2 py-1 text-xs text-zinc-200 focus:border-[#9ef587]/60 focus:outline-none"
                          aria-label={`Filter ${c.header}`}
                        >
                          <option value="">All</option>
                          {uniqueVals.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={currentVal}
                          onChange={(e) =>
                            setColFilters((prev) => ({ ...prev, [cid]: e.target.value }))
                          }
                          placeholder="Filter..."
                          className="w-full min-w-[90px] rounded-lg border border-white/10 bg-black/45 px-2.5 py-1 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-[#9ef587]/60 focus:outline-none"
                          aria-label={`Filter ${c.header}`}
                        />
                      )}
                    </th>
                  );
                })}
              </tr>
            )}
          </thead>

          <tbody>
            {loading ? (
              Array.from({ length: 6 }, (_, i) => (
                <tr key={i}>
                  {pickMode && (
                    <td className="td w-10">
                      <div className="mx-auto h-3.5 w-3.5 animate-pulse rounded bg-white/10" />
                    </td>
                  )}
                  {visibleCols.map((c) => (
                    <td key={colId(c)} className={`td ${c.className ?? ""}`}>
                      <div className="h-3.5 w-full max-w-24 animate-pulse rounded-md bg-gradient-to-r from-white/[0.05] via-emerald-300/10 to-white/[0.05]" />
                    </td>
                  ))}
                </tr>
              ))
            ) : processedItems.length === 0 ? (
              <tr>
                <td
                  className="px-4 py-12 text-center text-sm text-zinc-400"
                  colSpan={visibleCols.length + (pickMode ? 1 : 0)}
                >
                  {rows.length > 0 && hasActiveModifications ? (
                    <div className="flex flex-col items-center gap-2.5">
                      <span>No rows match the active table filters.</span>
                      <button type="button" onClick={resetAll} className="btn py-1 px-3 text-xs">
                        <RotateCcw className="h-3 w-3" />
                        Reset filters
                      </button>
                    </div>
                  ) : (
                    empty
                  )}
                </td>
              </tr>
            ) : (
              processedItems.map(({ row, key }) => {
                const isSelected = selectedKeys.has(key);
                return (
                  <tr
                    key={key}
                    className={`transition-colors ${
                      isSelected ? "bg-[#9ef587]/[0.09]" : "hover:bg-[#9ef587]/[0.04]"
                    }`}
                  >
                    {pickMode && (
                      <td className="td w-10 text-center">
                        <input
                          type="checkbox"
                          className="accent-[#9ef587] cursor-pointer"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(key)}
                          aria-label="Select row"
                        />
                      </td>
                    )}
                    {visibleCols.map((c) => (
                      <td key={colId(c)} className={`td ${c.className ?? ""}`}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Pagination({ total, page, size, onPage, onSize }: { total: number; page: number; size: number; onPage: (p: number) => void; onSize?: (s: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1, to = Math.min(total, page * size);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-3 text-sm text-zinc-400">
      <span>{from}–{to} of {total}</span>
      <div className="flex items-center gap-2">
        {onSize && <label className="flex items-center gap-2">Rows <select className="input !w-auto !py-1" value={size} onChange={(e) => onSize(+e.target.value)}>{[10, 20, 50].map((n) => <option key={n}>{n}</option>)}</select></label>}
        <button className="btn !px-2" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <span>Page {page} of {pages}</span>
        <button className="btn !px-2" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
  open,
  subtitle,
  headerExtra,
  ariaLabel,
  className = "",
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  open?: boolean;
  subtitle?: ReactNode;
  headerExtra?: ReactNode;
  ariaLabel?: string;
  className?: string;
}) {
  const isOpen = open ?? true;
  const [rendered, setRendered] = useState(isOpen);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      return;
    }
    const timer = window.setTimeout(() => setRendered(false), 170);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!rendered || !mounted || typeof document === "undefined") return null;

  const dialogLabel = ariaLabel ?? (typeof title === "string" ? title : "Dialog");

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        aria-hidden="true"
        className={`fixed inset-0 bg-black/75 backdrop-blur-sm ${
          isOpen
            ? "animate-tmi-modal-backdrop-in"
            : "animate-tmi-modal-backdrop-out pointer-events-none"
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={dialogLabel}
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-white/[0.11] bg-[#0c1510] shadow-[0_28px_72px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.09)] ${
          wide ? "max-w-2xl" : "max-w-lg"
        } ${
          isOpen
            ? "animate-tmi-modal-panel-in"
            : "animate-tmi-modal-panel-out pointer-events-none"
        } ${className}`}
      >
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-white/[0.08] bg-[#0e1912] px-6 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold tracking-tight text-white">{title}</h2>
              {headerExtra}
            </div>
            {subtitle && <div className="mt-1 text-xs text-zinc-400">{subtitle}</div>}
          </div>
          <button
            type="button"
            className="shrink-0 rounded-xl border border-transparent p-1.5 text-zinc-400 transition-all duration-150 hover:border-white/10 hover:bg-white/[0.08] hover:text-white active:scale-95"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#0c1510] p-6">
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-white/[0.08] bg-[#0b140f] px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
export const Detail = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k}><dt className="text-xs text-zinc-400">{k}</dt><dd className="mt-0.5 break-words text-sm text-zinc-100">{v}</dd></div>)}</dl>
);
export const Stat = ({ label, value, hint, className = "" }: { label: string; value: ReactNode; hint?: string; className?: string }) => (
  <div className={`card transition-all duration-200 hover:border-[#9ef587]/25 hover:shadow-[0_14px_38px_-12px_rgba(158,245,135,0.12),inset_0_1px_0_rgba(255,255,255,0.12)] ${className || "p-5"}`}>
    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{label}</div>
    <div className="mt-2.5 text-4xl font-bold tracking-tight text-white tabular-nums">{value}</div>
    {hint && (
      <div className="mt-3 inline-flex items-center rounded-lg border border-white/[0.07] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300">
        {hint}
      </div>
    )}
  </div>
);
