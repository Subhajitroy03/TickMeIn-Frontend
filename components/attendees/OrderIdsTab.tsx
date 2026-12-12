"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Badge, Table } from "@/components/ui";
import { downloadCSV, downloadXLSX } from "@/lib/export";
import * as api from "@/lib/api";
import type { EventAttendeeConfig, OrderIdState } from "@/lib/types";

interface GeneratedOrderIdRow {
  orderId: string;
  state: OrderIdState;
  generatedAt: string;
}

export default function OrderIdsTab({
  eventId,
  eventName,
  config,
  toast,
}: {
  eventId: string;
  eventName?: string;
  config: EventAttendeeConfig | null;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const [count, setCount] = useState("25");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [generatedRowsByEvent, setGeneratedRowsByEvent] = useState<
    Record<string, GeneratedOrderIdRow[]>
  >({});

  const [voidInput, setVoidInput] = useState("");
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentBatch = generatedRowsByEvent[eventId] ?? [];

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setGenError(null);

    const parsed = Number(count);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
      setGenError("Count must be a whole number between 1 and 500.");
      return;
    }

    setGenerating(true);
    try {
      const { result, message } = await api.generateEventOrderIds(eventId, parsed);
      const now = new Date().toISOString();
      const newRows: GeneratedOrderIdRow[] = result.orderIds.map((id) => ({
        orderId: id,
        state: result.state || "RESERVED",
        generatedAt: now,
      }));
      setGeneratedRowsByEvent((prev) => ({
        ...prev,
        [eventId]: [...newRows, ...(prev[eventId] ?? [])],
      }));
      toast(
        message || `Generated ${result.orderIds.length} reserved Order IDs`,
        "success"
      );
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.code === "ORDER_ID_SPACE_TOO_SMALL") {
          setGenError(
            "Order ID format space is too small for the requested count. Increase length or enable more character groups in Configuration."
          );
        } else if (err.code === "ORDER_ID_SPACE_EXHAUSTED") {
          setGenError(
            "Sequential Order ID space is exhausted. Increase length or change prefix in Configuration."
          );
        } else if (err.code === "ORDER_ID_COLLISION") {
          setGenError(
            "Random generation encountered collisions. Try generating a smaller batch or increasing Order ID length."
          );
        } else {
          setGenError(err.message);
        }
      } else {
        setGenError(err instanceof Error ? err.message : "Failed to generate Order IDs");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleVoidOrderId = async (targetOrderId: string, fromManualForm = false) => {
    const trimmed = targetOrderId.trim();
    if (!trimmed) {
      if (fromManualForm) setVoidError("Please enter a reserved Order ID to void.");
      return;
    }
    if (fromManualForm) setVoidError(null);
    setVoidingId(trimmed);
    try {
      const { message } = await api.voidEventOrderId(eventId, trimmed);
      setGeneratedRowsByEvent((prev) => ({
        ...prev,
        [eventId]: (prev[eventId] ?? []).map((row) =>
          row.orderId === trimmed ? { ...row, state: "VOID" } : row
        ),
      }));
      if (fromManualForm) setVoidInput("");
      toast(message || `Order ID ${trimmed} voided`, "success");
    } catch (err: unknown) {
      let msg = err instanceof Error ? err.message : "Failed to void Order ID";
      if (err instanceof api.ApiError) {
        if (err.code === "ORDER_ID_NOT_RESERVED") {
          msg = `Order ID "${trimmed}" is not in RESERVED state (assigned or already voided IDs cannot be voided).`;
        } else if (err.status === 404) {
          msg = `Order ID "${trimmed}" was not found for this event.`;
        }
      }
      if (fromManualForm) setVoidError(msg);
      toast(msg, "error");
    } finally {
      setVoidingId(null);
    }
  };

  const handleCopy = (value: string, label?: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(label ?? value);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleExportBatch = async (format: "csv" | "xlsx") => {
    const exportRows = currentBatch.map((r) => ({
      "Order ID": r.orderId,
      State: r.state,
    }));
    const slug = (eventName || "event")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const filename = `${slug || "event"}-reserved-order-ids.${format}`;
    if (format === "xlsx") {
      await downloadXLSX(exportRows, filename, "Reserved Order IDs", ["Order ID", "State"]);
    } else {
      downloadCSV(exportRows, filename, ["Order ID", "State"]);
    }
    toast(`Downloaded ${currentBatch.length} Order IDs as ${format.toUpperCase()}`, "success");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2" data-tour="order-ids-actions">
        {/* Generate Batch Card */}
        <div className="card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#9ef587]" />
                Generate Reserved Order IDs
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Optional pre-allocation: reserve 1–500 persistent Order IDs ahead of time (blank Order IDs auto-generate on attendee add/import).
              </p>
            </div>
          </div>

          {config?.orderIdConfig && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Preset: <strong className="text-white">{config.orderIdConfig.preset}</strong>
              </span>
              <span>
                Method: <strong className="text-white">{config.orderIdConfig.method}</strong>
              </span>
              <span>
                Length: <strong className="text-white">{config.orderIdConfig.length}</strong>
              </span>
              {config.orderIdConfig.prefix && (
                <span>
                  Prefix:{" "}
                  <code className="font-mono text-[#9ef587]">
                    {config.orderIdConfig.prefix}
                    {config.orderIdConfig.separator}
                  </code>
                </span>
              )}
            </div>
          )}

          {genError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{genError}</span>
            </div>
          )}

          <form onSubmit={handleGenerate} className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[140px]">
              <label className="label" htmlFor="gen-count">
                Batch Count (1–500)
              </label>
              <input
                id="gen-count"
                type="number"
                min={1}
                max={500}
                step={1}
                className="input tabular-nums"
                value={count}
                onChange={(e) => setCount(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={generating}>
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Generate IDs
                </>
              )}
            </button>
          </form>
        </div>

        {/* Void Reserved ID Card */}
        <div className="card p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Ban className="h-4 w-4 text-rose-400" />
              Void Reserved Order ID
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Void an unused <code className="text-zinc-300">RESERVED</code> ID permanently.
            </p>
          </div>

          {voidError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{voidError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleVoidOrderId(voidInput, true);
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[180px]">
              <label className="label" htmlFor="void-order-id">
                Reserved Order ID
              </label>
              <input
                id="void-order-id"
                type="text"
                className="input font-mono"
                placeholder="e.g. EVT-00000001"
                maxLength={100}
                value={voidInput}
                onChange={(e) => setVoidInput(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="btn border-rose-500/25 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
              disabled={voidingId !== null}
            >
              {voidingId && voidingId === voidInput.trim() ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Voiding...
                </>
              ) : (
                <>
                  <Ban className="h-4 w-4" />
                  Void ID
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Generated IDs Batch Table */}
      <div className="card overflow-hidden">
        <Table
          rows={currentBatch}
          rowKey={(r) => r.orderId}
          showExport={false}
          empty="No Order IDs generated in this session yet."
          headerTitle={
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[#9ef587]" />
              <h3 className="text-base font-semibold text-white">Generated Reserved IDs</h3>
              <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-xs font-medium text-zinc-300 tabular-nums">
                {currentBatch.length}
              </span>
            </div>
          }
          headerAction={
            currentBatch.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  onClick={() =>
                    handleCopy(
                      currentBatch
                        .filter((r) => r.state === "RESERVED")
                        .map((r) => r.orderId)
                        .join("\n"),
                      "__all__"
                    )
                  }
                >
                  {copiedId === "__all__" ? (
                    <Check className="h-3.5 w-3.5 text-[#9ef587]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy Reserved
                </button>
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  onClick={() => void handleExportBatch("csv")}
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  className="btn btn-primary py-1.5 px-3 text-xs"
                  onClick={() => void handleExportBatch("xlsx")}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Excel
                </button>
              </div>
            ) : undefined
          }
          cols={[
            {
              header: "Order ID",
              filterValue: (r) => r.orderId,
              sortValue: (r) => r.orderId,
              cell: (r) => (
                <div className="flex items-center gap-2">
                  <code className="rounded-lg border border-white/[0.08] bg-white/[0.06] px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-100">
                    {r.orderId}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(r.orderId)}
                    className="text-zinc-400 hover:text-white"
                    title="Copy Order ID"
                  >
                    {copiedId === r.orderId ? (
                      <Check className="h-3.5 w-3.5 text-[#9ef587]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ),
            },
            {
              header: "Reservation State",
              filterValue: (r) => r.state,
              cell: (r) => <Badge value={r.state} />,
            },
            {
              header: "Actions",
              cell: (r) =>
                r.state === "RESERVED" ? (
                  <button
                    type="button"
                    disabled={voidingId === r.orderId}
                    onClick={() => void handleVoidOrderId(r.orderId)}
                    className="btn py-1 px-2.5 text-xs border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                  >
                    {voidingId === r.orderId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Ban className="h-3.5 w-3.5" />
                    )}
                    Void
                  </button>
                ) : (
                  <span className="text-xs text-zinc-500">Voided</span>
                ),
            },
          ]}
        />
      </div>
    </div>
  );
}
