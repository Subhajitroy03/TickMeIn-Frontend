"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, SkipForward, X, XCircle } from "lucide-react";
import { Badge, BrandLoader } from "@/components/ui";
import * as api from "@/lib/api";
import { fmtTimeIST } from "@/lib/format";
import type {
  MailRecipientDetailResponse,
  MailRecipientItem,
  ResolveUnknownRecipientInput,
  ResolveUnknownRecipientResponse,
} from "@/lib/types";

type ResolutionMode = "MARK_SENT" | "MARK_FAILED" | "MARK_SKIPPED" | "REQUEUE";

export default function UnknownRecipientDrawer({
  eventId,
  campaignId,
  recipient,
  onClose,
  onResolved,
  onRefreshProgress,
  toast,
}: {
  eventId: string;
  campaignId: string;
  recipient: MailRecipientItem | null;
  onClose: () => void;
  onResolved: (res: ResolveUnknownRecipientResponse) => void;
  onRefreshProgress?: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detail, setDetail] = useState<MailRecipientDetailResponse | null>(null);

  const [mode, setMode] = useState<ResolutionMode>("MARK_SENT");
  const [providerMessageId, setProviderMessageId] = useState("");
  const [releaseQuota, setReleaseQuota] = useState(false);
  const [confirmNotSent, setConfirmNotSent] = useState(false);
  const [autoStart, setAutoStart] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!recipient) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.getMailCampaignRecipientDetail(eventId, campaignId, recipient.id);
      setDetail(data);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : "Failed to load recipient details");
    } finally {
      setLoading(false);
    }
  }, [eventId, campaignId, recipient]);

  useEffect(() => {
    if (!recipient) {
      setDetail(null);
      return;
    }
    setMode("MARK_SENT");
    setProviderMessageId(recipient.providerMessageId ?? "");
    setReleaseQuota(false);
    setConfirmNotSent(false);
    setAutoStart(false);
    setNote("");
    setSubmitError(null);
    void loadDetail();
  }, [recipient, loadDetail]);

  useEffect(() => {
    if (!recipient) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [recipient, submitting, onClose]);

  if (!recipient) return null;

  const activeRecipient = detail?.recipient ?? recipient;
  const attemptHistory = detail?.attemptHistory ?? detail?.attempts ?? [];
  const quotaReservations = detail?.quotaReservations ?? detail?.reservations ?? [];
  const isUnknown = activeRecipient.status === "UNKNOWN";

  const handleModeChange = (nextMode: ResolutionMode) => {
    setMode(nextMode);
    setSubmitError(null);
    setReleaseQuota(false);
    setConfirmNotSent(false);
    setAutoStart(false);
  };

  const handleResolveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (mode === "REQUEUE" && !confirmNotSent) {
      setSubmitError("You must explicitly confirm that the email was not already sent before re-queuing.");
      return;
    }

    const trimmedNote = note.trim();
    const trimmedMsgId = providerMessageId.trim();

    let payload: ResolveUnknownRecipientInput;
    if (mode === "MARK_SENT") {
      payload = {
        resolution: "MARK_SENT",
        ...(trimmedMsgId ? { providerMessageId: trimmedMsgId } : {}),
        ...(trimmedNote ? { note: trimmedNote } : {}),
      };
    } else if (mode === "MARK_FAILED") {
      payload = {
        resolution: "MARK_FAILED",
        releaseQuota,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      };
    } else if (mode === "MARK_SKIPPED") {
      payload = {
        resolution: "MARK_SKIPPED",
        releaseQuota,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      };
    } else {
      payload = {
        resolution: "REQUEUE",
        confirmNotSent: true,
        autoStart,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      };
    }

    setSubmitting(true);
    try {
      const { result, message } = await api.resolveMailCampaignRecipient(
        eventId,
        campaignId,
        activeRecipient.id,
        payload
      );
      const nextStatus = result.campaign?.status;
      if (mode === "REQUEUE" && autoStart && nextStatus) {
        const msg =
          nextStatus === "SENDING"
            ? `${message || "Recipient re-queued"} — campaign is sending in background.`
            : `${message || "Recipient re-queued"} — campaign status is now ${nextStatus}.`;
        toast(msg, nextStatus === "FAILED" ? "error" : "success");
      } else if (nextStatus && nextStatus !== "SENDING" && (nextStatus === "COMPLETED" || nextStatus === "FAILED")) {
        toast(
          `${message || "Recipient resolved"} — campaign status is now ${nextStatus}.`,
          nextStatus === "FAILED" ? "error" : "success"
        );
      } else {
        toast(message || "Recipient resolved", "success");
      }
      onResolved(result);
      onClose();
    } catch (err: unknown) {
      const msg = api.formatMailActionError(err, "Failed to resolve recipient");
      setSubmitError(msg);
      toast(msg, "error");
      if (
        err instanceof api.ApiError &&
        (err.code === "SMTP_NOT_CONFIGURED" ||
          err.code === "DAILY_QUOTA_EXHAUSTED" ||
          err.status === 503 ||
          err.status === 409)
      ) {
        onRefreshProgress?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Inspect recipient ${activeRecipient.recipientName}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-white/12 bg-gradient-to-b from-[#121e16] via-[#0c140f] to-[#080d0a] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-white">
                {activeRecipient.recipientName}
              </h2>
              <Badge
                value={
                  activeRecipient.status === "SENT"
                    ? "Accepted by SMTP"
                    : activeRecipient.status
                }
              />
              {activeRecipient.failureType && activeRecipient.status !== "SENT" && (
                <Badge value={activeRecipient.failureType} />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>{activeRecipient.recipientEmail || "No email"}</span>
              <span>·</span>
              <span className="font-mono text-zinc-300">{activeRecipient.orderId}</span>
              {activeRecipient.scanId && (
                <>
                  <span>·</span>
                  <span className="font-mono text-[#9ef587]">{activeRecipient.scanId}</span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {loading && !detail ? (
            <div className="py-10">
              <BrandLoader compact label="Loading recipient inspection data..." />
            </div>
          ) : loadError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              <span>{loadError}</span>
              <button
                type="button"
                className="btn py-1 px-2.5 text-xs"
                onClick={() => void loadDetail()}
              >
                Retry
              </button>
            </div>
          ) : null}

          {/* Summary Metadata */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 text-xs">
            <div>
              <div className="text-zinc-400">Attempts</div>
              <div className="mt-0.5 font-mono font-semibold text-white tabular-nums">
                {activeRecipient.attempts}
              </div>
            </div>
            <div>
              <div className="text-zinc-400">Last Attempt</div>
              <div className="mt-0.5 text-zinc-200">
                {fmtTimeIST(activeRecipient.lastAttemptAt)}
              </div>
            </div>
            <div>
              <div className="text-zinc-400">Provider Message ID</div>
              <div className="mt-0.5 break-all font-mono text-zinc-200">
                {activeRecipient.providerMessageId || "—"}
              </div>
            </div>
            <div>
              <div className="text-zinc-400">Accepted At</div>
              <div className="mt-0.5 text-zinc-200">
                {fmtTimeIST(activeRecipient.sentAt)}
              </div>
            </div>
            {activeRecipient.lastError && (
              <div className="col-span-2 border-t border-white/[0.06] pt-2.5">
                <div className="text-zinc-400">Last Error</div>
                <div className="mt-0.5 break-words text-amber-200">
                  {activeRecipient.lastError}
                </div>
              </div>
            )}
          </div>

          {/* Attempt History */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Attempt History ({attemptHistory.length})
              </h3>
              <button
                type="button"
                className="btn py-1 px-2.5 text-[11px]"
                disabled={loading}
                onClick={() => void loadDetail()}
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {attemptHistory.length === 0 ? (
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-3 text-xs text-zinc-500">
                No attempt records returned.
              </div>
            ) : (
              <div className="space-y-2">
                {attemptHistory.map((att, idx) => (
                  <div
                    key={att.id ?? `attempt-${idx}`}
                    className="rounded-xl border border-white/[0.08] bg-black/30 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-zinc-200">
                          Attempt #{att.attemptNumber ?? idx + 1}
                        </span>
                        {(att.status || att.outcome) && (
                          <Badge value={String(att.status || att.outcome)} />
                        )}
                        {att.failureType && <Badge value={String(att.failureType)} />}
                      </div>
                      <span className="text-[11px] text-zinc-400">
                        {fmtTimeIST(att.attemptedAt ?? att.createdAt ?? att.completedAt)}
                      </span>
                    </div>
                    {(att.errorMessage || att.smtpResponse) && (
                      <div className="break-words text-zinc-300">
                        {att.errorMessage || att.smtpResponse}
                      </div>
                    )}
                    {att.providerMessageId && (
                      <div className="font-mono text-[11px] text-zinc-400 break-all">
                        Msg ID: {att.providerMessageId}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quota Reservations */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Quota Reservations ({quotaReservations.length})
            </h3>
            {quotaReservations.length === 0 ? (
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-3 text-xs text-zinc-500">
                No quota reservation records returned.
              </div>
            ) : (
              <div className="space-y-2">
                {quotaReservations.map((resv) => (
                  <div
                    key={resv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-black/30 px-3.5 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge value={resv.status} />
                        {resv.quotaDate && (
                          <span className="font-mono text-zinc-300">{resv.quotaDate}</span>
                        )}
                        {resv.kind && (
                          <span className="text-[11px] text-zinc-400">({resv.kind})</span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500">{resv.id}</div>
                    </div>
                    <div className="text-right text-[11px] text-zinc-400">
                      {fmtTimeIST(resv.updatedAt ?? resv.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* UNKNOWN Resolution Form */}
          {isUnknown && (
            <form
              onSubmit={handleResolveSubmit}
              className="space-y-4 rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-4"
            >
              <div className="flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <div className="font-semibold text-amber-100">Resolve UNKNOWN Delivery</div>
                  <p className="mt-0.5 text-amber-200/85">
                    SMTP connection dropped after submission. Verify SMTP provider logs before
                    choosing a resolution so attendees do not receive duplicate passes.
                  </p>
                </div>
              </div>

              {submitError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200">
                  {submitError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "MARK_SENT", label: "Confirm Sent", icon: CheckCircle2 },
                    { id: "MARK_FAILED", label: "Mark Failed", icon: XCircle },
                    { id: "MARK_SKIPPED", label: "Skip", icon: SkipForward },
                    { id: "REQUEUE", label: "Re-queue", icon: RotateCcw },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleModeChange(opt.id)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
                        active
                          ? "border-[#9ef587]/50 bg-[#9ef587]/15 text-white"
                          : "border-white/10 bg-black/30 text-zinc-300 hover:border-white/25"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {mode === "MARK_SENT" && (
                <div>
                  <label className="label" htmlFor="resolve-provider-msg-id">
                    Provider Message ID (Optional)
                  </label>
                  <input
                    id="resolve-provider-msg-id"
                    type="text"
                    className="input text-xs font-mono"
                    placeholder="e.g. <abc123@smtp.provider>"
                    value={providerMessageId}
                    onChange={(e) => setProviderMessageId(e.target.value)}
                  />
                </div>
              )}

              {(mode === "MARK_FAILED" || mode === "MARK_SKIPPED") && (
                <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[#9ef587]"
                    checked={releaseQuota}
                    onChange={(e) => setReleaseQuota(e.target.checked)}
                  />
                  <div>
                    <div className="font-medium text-white">
                      Release daily quota slot (releaseQuota)
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">
                      Leave unchecked (default: false) unless you confirmed the SMTP server did not
                      accept this email.
                    </div>
                  </div>
                </label>
              )}

              {mode === "REQUEUE" && (
                <div className="space-y-2.5">
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[#9ef587]"
                      checked={confirmNotSent}
                      onChange={(e) => setConfirmNotSent(e.target.checked)}
                    />
                    <div>
                      <div className="font-semibold">
                        I confirm this email was NOT sent (required)
                      </div>
                      <div className="mt-0.5 text-[11px] text-amber-200/80">
                        Re-queuing sends another email with the pass code. Only proceed if confirmed
                        unsent.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[#9ef587]"
                      checked={autoStart}
                      onChange={(e) => setAutoStart(e.target.checked)}
                    />
                    <div>
                      <div className="font-medium text-white">
                        Start sending immediately (autoStart)
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        Leave unchecked (default: false) to move the recipient to pending without
                        immediately starting the campaign.
                      </div>
                    </div>
                  </label>
                </div>
              )}

              <div>
                <label className="label" htmlFor="resolve-note">
                  Resolution Note (Optional)
                </label>
                <textarea
                  id="resolve-note"
                  rows={2}
                  className="input text-xs"
                  placeholder="Audit note (e.g. verified in SMTP logs)..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-3">
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  disabled={submitting}
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary py-1.5 px-4 text-xs"
                  disabled={submitting || (mode === "REQUEUE" && !confirmNotSent)}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Resolving...
                    </>
                  ) : mode === "MARK_SENT" ? (
                    "Confirm Sent"
                  ) : mode === "MARK_FAILED" ? (
                    "Mark Failed"
                  ) : mode === "MARK_SKIPPED" ? (
                    "Mark Skipped"
                  ) : (
                    "Re-queue Recipient"
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
