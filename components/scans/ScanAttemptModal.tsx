"use client";

import { useEffect, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Fingerprint,
  Loader2,
  MonitorSmartphone,
  QrCode,
  ShieldAlert,
  User,
  XCircle,
} from "lucide-react";
import { Badge, Modal } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import type { ScanAttemptItem } from "@/lib/types";

interface ScanAttemptModalProps {
  attempt: ScanAttemptItem | null;
  eventName?: string;
  canUpdate: boolean;
  isUpdating: boolean;
  onClose: () => void;
  onStatusChange: (attempt: ScanAttemptItem, nextResult: "ACCEPTED" | "REJECTED") => void;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy ${label}`}
      aria-label={`Copy ${label}`}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-all duration-150 active:scale-90 ${
        copied
          ? "border-emerald-400/35 bg-emerald-500/15 text-[#9ef587]"
          : "border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:border-white/20 hover:bg-white/[0.09] hover:text-white"
      }`}
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

export default function ScanAttemptModal({
  attempt,
  eventName,
  canUpdate,
  isUpdating,
  onClose,
  onStatusChange,
}: ScanAttemptModalProps) {
  const [cachedAttempt, setCachedAttempt] = useState<ScanAttemptItem | null>(attempt);

  useEffect(() => {
    if (attempt) {
      setCachedAttempt(attempt);
    }
  }, [attempt]);

  const data = attempt ?? cachedAttempt;
  if (!data) return null;

  const isAccepted = data.result === "ACCEPTED";
  const scanCode = data.submittedScanId || data.scanId;
  const formattedStatus =
    data.status === "NOT_PERMITTED" ? "NOT_PERMITTED (Not Permitted)" : data.status;

  return (
    <Modal
      open={Boolean(attempt)}
      onClose={onClose}
      wide
      ariaLabel={`Scan Attempt · ${data.submittedOrderId}`}
      title="Scan Attempt"
      headerExtra={
        <code className="rounded-lg border border-white/[0.09] bg-white/[0.06] px-2 py-0.5 font-mono text-xs font-semibold text-zinc-100">
          {data.submittedOrderId}
        </code>
      }
      subtitle={
        <span className="inline-flex items-center gap-1.5 text-zinc-400">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          Attempted {fmtTime(data.attemptedAt)}
        </span>
      }
    >
      <div className="space-y-4">
        {/* Outcome Hero Banner */}
        <div
          className={`rounded-xl border p-4 transition-all duration-300 ${
            isAccepted
              ? "border-emerald-400/20 bg-gradient-to-br from-emerald-500/[0.12] via-emerald-500/[0.05] to-transparent"
              : "border-rose-400/25 bg-gradient-to-br from-rose-500/[0.14] via-rose-500/[0.05] to-transparent"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-300 ${
                  isAccepted
                    ? "border-emerald-400/25 bg-emerald-500/15 text-[#9ef587] shadow-[0_0_20px_rgba(158,245,135,0.16)]"
                    : "border-rose-400/25 bg-rose-500/15 text-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.16)]"
                }`}
              >
                {isAccepted ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <XCircle className="h-5 w-5" />
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset transition-colors duration-300 ${
                      isAccepted
                        ? "bg-emerald-500/15 text-[#9ef587] ring-emerald-400/25"
                        : "bg-rose-500/15 text-rose-300 ring-rose-400/25"
                    }`}
                  >
                    {isAccepted ? "ACCEPTED" : "REJECTED"}
                  </span>
                  <span className="rounded-md border border-white/[0.08] bg-black/30 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200">
                    {formattedStatus}
                  </span>
                </div>

                <div className="text-xs text-zinc-400">
                  {isAccepted ? (
                    <span>
                      Rejection Reason:{" "}
                      <span className="text-zinc-300">None (Accepted)</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-rose-200/90">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span>
                        {data.rejectionReason || "Rejected without a specified reason"}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Attempted At
              </div>
              <div className="mt-0.5 text-xs font-semibold text-zinc-100 tabular-nums">
                {fmtTime(data.attemptedAt)}
              </div>
            </div>
          </div>
        </div>

        {/* Submitted Identifiers */}
        <div
          className={`grid gap-3 ${
            scanCode ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
          }`}
        >
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 transition-colors hover:border-white/[0.12]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                <QrCode className="h-3 w-3 text-zinc-500" />
                Submitted Order ID
              </div>
              <code className="mt-0.5 block truncate font-mono text-xs font-semibold text-zinc-100">
                {data.submittedOrderId}
              </code>
            </div>
            <CopyButton value={data.submittedOrderId} label="Submitted Order ID" />
          </div>

          {scanCode && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.05] px-3.5 py-2.5 transition-colors hover:border-emerald-400/25">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <QrCode className="h-3 w-3 text-[#9ef587]/80" />
                  Submitted Scan ID
                </div>
                <code className="mt-0.5 block truncate font-mono text-xs font-semibold text-[#9ef587]">
                  {scanCode}
                </code>
              </div>
              <CopyButton value={scanCode} label="Submitted Scan ID" />
            </div>
          )}
        </div>

        {/* Attendee & Terminal Sections */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Attendee & Event */}
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <User className="h-3.5 w-3.5 text-[#9ef587]/80" />
              Attendee & Event
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="text-[11px] text-zinc-400">Attendee Name</div>
                <div className="mt-0.5 text-sm font-semibold text-white">
                  {data.attendeeName || (
                    <span className="font-normal italic text-zinc-400">
                      Not found / Null
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-3 border-t border-white/[0.06] pt-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[11px] text-zinc-400">
                    <Calendar className="h-3 w-3 text-zinc-500" />
                    Event
                  </div>
                  <div className="mt-0.5 truncate text-sm font-medium text-zinc-100">
                    {eventName || "—"}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-[11px] text-zinc-400">Status At Attempt</div>
                  <div className="mt-1">
                    {data.eventStatusAtAttempt ? (
                      <Badge value={data.eventStatusAtAttempt} />
                    ) : (
                      <span className="text-xs text-zinc-400">—</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Counter & Operator */}
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <MonitorSmartphone className="h-3.5 w-3.5 text-[#9ef587]/80" />
              Counter & Operator
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-zinc-400">Counter ID</div>
                  <div className="mt-0.5 text-sm font-semibold text-zinc-100">
                    {data.counterId || "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400">Operator</div>
                  <div className="mt-0.5 truncate text-sm font-medium text-zinc-100">
                    {data.operator || "—"}
                  </div>
                </div>
              </div>

              <div className="border-t border-white/[0.06] pt-2.5">
                <div className="text-[11px] text-zinc-400">Device ID</div>
                <div className="mt-0.5 font-mono text-xs text-zinc-300">
                  {data.deviceId || "—"}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Trace & Audit IDs */}
        <div className="rounded-xl border border-white/[0.07] bg-black/25 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Fingerprint className="h-3.5 w-3.5 text-zinc-500" />
            Trace & Audit IDs
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-400">Linked Entry ID</div>
                {data.entryId ? (
                  <div className="mt-0.5 truncate font-mono text-xs text-zinc-200" title={data.entryId}>
                    {data.entryId}
                  </div>
                ) : (
                  <div className="mt-0.5 text-xs italic text-zinc-500">None</div>
                )}
              </div>
              {data.entryId && <CopyButton value={data.entryId} label="Linked Entry ID" />}
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-400">Attempt UUID</div>
                <div className="mt-0.5 truncate font-mono text-xs text-zinc-300" title={data.attemptId}>
                  {data.attemptId}
                </div>
              </div>
              <CopyButton value={data.attemptId} label="Attempt UUID" />
            </div>
          </div>
        </div>

        {/* Action Footer */}
        {canUpdate && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
            <p className="text-xs text-zinc-400">
              {isAccepted
                ? "Override this attempt if the scan should not have been permitted."
                : "Restore this attempt if the scan should be marked as accepted."}
            </p>

            {isAccepted ? (
              <button
                type="button"
                className="btn text-xs border-rose-500/30 bg-rose-500/15 text-rose-200 hover:border-rose-400/50 hover:bg-rose-500/25 hover:text-white"
                disabled={isUpdating}
                onClick={() => onStatusChange(data, "REJECTED")}
              >
                {isUpdating ? (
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
                disabled={isUpdating}
                onClick={() => onStatusChange(data, "ACCEPTED")}
              >
                {isUpdating ? (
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
  );
}
