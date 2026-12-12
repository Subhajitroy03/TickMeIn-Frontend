"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Badge, BrandLoader, Modal, Pagination, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import * as api from "@/lib/api";
import type {
  MailCampaign,
  MailCampaignStatus,
  MailQuotaStatus,
  MailRecipientItem,
  MailRecipientStatus,
  ProcessMailBatchResponse,
} from "@/lib/types";

const CAMPAIGN_STATUS_OPTIONS: { value: MailCampaignStatus | ""; label: string }[] = [
  { value: "", label: "All Statuses" },
  { value: "SENDING", label: "Sending" },
  { value: "PAUSED_DAILY_LIMIT", label: "Paused (Daily Limit)" },
  { value: "PAUSED", label: "Paused" },
  { value: "READY", label: "Ready" },
  { value: "DRAFT", label: "Draft" },
  { value: "COMPLETED", label: "Completed" },
  { value: "FAILED", label: "Failed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const RECIPIENT_STATUS_OPTIONS: { value: MailRecipientStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "SENT", label: "Accepted" },
  { value: "PENDING", label: "Pending" },
  { value: "FAILED", label: "Failed" },
  { value: "SKIPPED", label: "Skipped" },
  { value: "UNKNOWN", label: "Unknown" },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function MailCampaignsPanel({
  eventId,
  pendingStartCampaign,
  onClearPendingStart,
  onNewCampaignClick,
  onQuotaChanged,
  toast,
}: {
  eventId: string;
  pendingStartCampaign: { campaign: MailCampaign; startImmediately: boolean } | null;
  onClearPendingStart: () => void;
  onNewCampaignClick: () => void;
  onQuotaChanged: (quota?: MailQuotaStatus) => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  // Campaigns list
  const [campaigns, setCampaigns] = useState<MailCampaign[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<MailCampaignStatus | "">("");
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(10);
  const [listTotal, setListTotal] = useState(0);

  // Selected campaign detail + live runner
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [selectedCampaign, setSelectedCampaign] = useState<MailCampaign | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [batchNote, setBatchNote] = useState<string | null>(null);
  const loopCancelRef = useRef<{ cancelled: boolean; campaignId: string | null }>({
    cancelled: false,
    campaignId: null,
  });

  // Recipients log
  const [recipients, setRecipients] = useState<MailRecipientItem[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recStatus, setRecStatus] = useState<MailRecipientStatus | "">("");
  const [recSearchDraft, setRecSearchDraft] = useState("");
  const [recSearchApplied, setRecSearchApplied] = useState("");
  const [recPage, setRecPage] = useState(1);
  const [recPageSize, setRecPageSize] = useState(25);
  const [recTotal, setRecTotal] = useState(0);

  // Confirm Resume modal, Cancel confirm & Template detail modal
  const [resumePrompt, setResumePrompt] = useState<{
    campaign: MailCampaign;
    quota?: MailQuotaStatus;
  } | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState<MailCampaign | null>(null);
  const [templatePreviewCampaign, setTemplatePreviewCampaign] = useState<MailCampaign | null>(null);

  const stopBatchLoop = useCallback(() => {
    loopCancelRef.current.cancelled = true;
    setProcessingId(null);
    setBatchNote(null);
  }, []);

  useEffect(() => {
    return () => {
      loopCancelRef.current.cancelled = true;
    };
  }, []);

  const loadCampaigns = useCallback(
    async (targetPage = listPage) => {
      setListLoading(true);
      setListError(null);
      try {
        const res = await api.listMailCampaigns(eventId, {
          page: targetPage,
          pageSize: listPageSize,
          status: statusFilter,
        });
        setCampaigns(res.items);
        setListTotal(res.pagination.total);
        setSelectedCampaignId((prev) => {
          if (prev && res.items.some((c) => c.id === prev)) return prev;
          return res.items[0]?.id ?? null;
        });
      } catch (err: unknown) {
        setListError(err instanceof Error ? err.message : "Failed to load campaigns");
      } finally {
        setListLoading(false);
      }
    },
    [eventId, listPage, listPageSize, statusFilter]
  );

  const loadSelectedDetail = useCallback(
    async (cid: string | null) => {
      if (!cid) {
        setSelectedCampaign(null);
        return;
      }
      setDetailLoading(true);
      try {
        const detail = await api.getMailCampaign(eventId, cid);
        setSelectedCampaign(detail);
        if (detail.quota) onQuotaChanged(detail.quota);
      } catch {
        // fallback cleanly to list row if detail fails
      } finally {
        setDetailLoading(false);
      }
    },
    [eventId, onQuotaChanged]
  );

  const loadRecipients = useCallback(
    async (cid: string | null, targetPage = recPage) => {
      if (!cid) {
        setRecipients([]);
        setRecTotal(0);
        return;
      }
      setRecLoading(true);
      try {
        const res = await api.listMailCampaignRecipients(eventId, cid, {
          page: targetPage,
          pageSize: recPageSize,
          status: recStatus,
          q: recSearchApplied,
        });
        setRecipients(res.items);
        setRecTotal(res.pagination.total);
      } catch {
        setRecipients([]);
      } finally {
        setRecLoading(false);
      }
    },
    [eventId, recPage, recPageSize, recStatus, recSearchApplied]
  );

  useEffect(() => {
    stopBatchLoop();
    setSelectedCampaignId(null);
    setSelectedCampaign(null);
    setListPage(1);
    setRecPage(1);
    setRecStatus("");
    setRecSearchDraft("");
    setRecSearchApplied("");
  }, [eventId, stopBatchLoop]);

  useEffect(() => {
    void loadCampaigns(listPage);
  }, [loadCampaigns, listPage]);

  useEffect(() => {
    setRecPage(1);
    void loadSelectedDetail(selectedCampaignId);
  }, [selectedCampaignId, loadSelectedDetail]);

  useEffect(() => {
    void loadRecipients(selectedCampaignId, recPage);
  }, [selectedCampaignId, recPage, loadRecipients]);

  const applyBatchSnapshot = useCallback(
    (cid: string, batch: ProcessMailBatchResponse) => {
      setSelectedCampaign((prev) =>
        prev && prev.id === cid
          ? {
              ...prev,
              ...(batch.campaign ?? {}),
              status: batch.status,
              pauseReason:
                batch.pauseReason !== undefined
                  ? batch.pauseReason
                  : batch.campaign?.pauseReason ?? prev.pauseReason,
              stoppedReason:
                batch.stoppedReason !== undefined
                  ? batch.stoppedReason
                  : batch.campaign?.stoppedReason ?? prev.stoppedReason,
              totalAccepted: batch.totalAccepted,
              totalPending: batch.totalPending,
              totalFailed: batch.totalFailed,
              totalUnknown: batch.totalUnknown,
              totalSkipped: batch.totalSkipped,
              quota:
                batch.quota ??
                (prev.quota
                  ? {
                      ...prev.quota,
                      dailyLimit: batch.dailyLimit,
                      acceptedToday: batch.acceptedToday,
                      remainingToday: batch.remainingToday,
                      nextResetAt: batch.nextResetAt ?? prev.quota.nextResetAt,
                    }
                  : undefined),
            }
          : prev
      );
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === cid
            ? {
                ...c,
                ...(batch.campaign ?? {}),
                status: batch.status,
                pauseReason:
                  batch.pauseReason !== undefined
                    ? batch.pauseReason
                    : batch.campaign?.pauseReason ?? c.pauseReason,
                stoppedReason:
                  batch.stoppedReason !== undefined
                    ? batch.stoppedReason
                    : batch.campaign?.stoppedReason ?? c.stoppedReason,
                totalAccepted: batch.totalAccepted,
                totalPending: batch.totalPending,
                totalFailed: batch.totalFailed,
                totalUnknown: batch.totalUnknown,
                totalSkipped: batch.totalSkipped,
              }
            : c
        )
      );
    },
    []
  );

  const runBatchLoop = useCallback(
    async (campaignId: string) => {
      loopCancelRef.current = { cancelled: false, campaignId };
      setProcessingId(campaignId);
      setBatchNote("Processing batch...");

      try {
        while (
          !loopCancelRef.current.cancelled &&
          loopCancelRef.current.campaignId === campaignId
        ) {
          try {
            const { result, message } = await api.processMailCampaignBatch(
              eventId,
              campaignId,
              10
            );
            if (loopCancelRef.current.cancelled) break;

            applyBatchSnapshot(campaignId, result);
            onQuotaChanged(result.quota);
            void loadRecipients(campaignId, recPage);

            if (result.status === "PAUSED_DAILY_LIMIT") {
              setBatchNote(null);
              toast(
                result.pauseReason ||
                  result.stoppedReason ||
                  message ||
                  "Daily sending limit reached. Resume manually when today's quota is available.",
                "info"
              );
              break;
            }
            if (result.status === "PAUSED") {
              setBatchNote(null);
              const reason = result.pauseReason || result.stoppedReason || message;
              toast(reason || "Campaign paused", reason ? "error" : "info");
              break;
            }
            if (!result.hasMore || result.status !== "SENDING") {
              setBatchNote(null);
              if (result.status === "COMPLETED") {
                toast("Campaign completed", "success");
              } else if (result.status === "FAILED") {
                toast(
                  result.stoppedReason ||
                    result.pauseReason ||
                    message ||
                    "Campaign finished with failures",
                  "error"
                );
              } else if (result.stoppedReason || result.pauseReason) {
                toast(result.stoppedReason || result.pauseReason || message, "info");
              }
              break;
            }
            if (result.rateLimited && result.retryAfterMs) {
              const sec = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
              setBatchNote(`Rate limit reached — resuming in ${sec}s...`);
              await sleep(result.retryAfterMs);
              setBatchNote("Processing next batch...");
            }
          } catch (err: unknown) {
            if (loopCancelRef.current.cancelled) break;
            if (err instanceof api.ApiError && err.code === "CAMPAIGN_PROCESSING_ACTIVE") {
              setBatchNote("Another worker is active — waiting to sync...");
              await sleep(4000);
              const refreshed = await api.getMailCampaign(eventId, campaignId).catch(() => null);
              if (refreshed) {
                setSelectedCampaign(refreshed);
                if (refreshed.status !== "SENDING") break;
              }
              continue;
            }
            const msg = err instanceof Error ? err.message : "Batch processing interrupted";
            toast(msg, "error");
            break;
          }
        }
      } finally {
        if (loopCancelRef.current.campaignId === campaignId) {
          setProcessingId(null);
          setBatchNote(null);
        }
        void loadSelectedDetail(campaignId);
        void loadRecipients(campaignId, recPage);
        void loadCampaigns(listPage);
      }
    },
    [
      eventId,
      applyBatchSnapshot,
      onQuotaChanged,
      toast,
      loadSelectedDetail,
      loadRecipients,
      loadCampaigns,
      recPage,
      listPage,
    ]
  );

  const handleStart = useCallback(
    async (c: MailCampaign) => {
      setActionBusy(true);
      try {
        const { campaign: updated, message } = await api.startMailCampaign(eventId, c.id);
        setSelectedCampaignId(updated.id);
        setSelectedCampaign(updated);
        toast(message || "Campaign started", "success");
        onQuotaChanged();
        void runBatchLoop(updated.id);
      } catch (err: unknown) {
        toast(err instanceof Error ? err.message : "Failed to start campaign", "error");
      } finally {
        setActionBusy(false);
      }
    },
    [eventId, onQuotaChanged, runBatchLoop, toast]
  );

  // Triggered when coming from Composer ("Create & Start" or "Save Draft")
  useEffect(() => {
    if (!pendingStartCampaign) return;
    const { campaign, startImmediately } = pendingStartCampaign;
    onClearPendingStart();
    setSelectedCampaignId(campaign.id);
    setSelectedCampaign(campaign);
    void loadCampaigns(1);
    if (startImmediately) {
      void handleStart(campaign);
    }
  }, [pendingStartCampaign, onClearPendingStart, loadCampaigns, handleStart]);

  const handlePause = async (c: MailCampaign) => {
    setActionBusy(true);
    stopBatchLoop();
    try {
      const { campaign: updated, message } = await api.pauseMailCampaign(eventId, c.id);
      setSelectedCampaign(updated);
      toast(message || "Campaign paused", "info");
      await loadCampaigns(listPage);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to pause campaign", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenResume = async (c: MailCampaign) => {
    if (c.status === "PAUSED_DAILY_LIMIT") {
      try {
        const fresh = await api.getMailCampaign(eventId, c.id);
        setResumePrompt({ campaign: fresh, quota: fresh.quota });
      } catch {
        setResumePrompt({ campaign: c, quota: c.quota });
      }
      return;
    }
    await executeResume(c);
  };

  const executeResume = async (c: MailCampaign) => {
    setActionBusy(true);
    try {
      const { campaign: updated, message } = await api.resumeMailCampaign(eventId, c.id);
      setResumePrompt(null);
      setSelectedCampaign(updated);
      toast(message || "Campaign resumed", "success");
      onQuotaChanged(updated.quota);
      void runBatchLoop(updated.id);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.code === "DAILY_QUOTA_EXHAUSTED") {
        const nextReset = (err.details as { nextResetAt?: string } | undefined)?.nextResetAt;
        toast(
          nextReset
            ? `${err.message} Resets at ${fmtTime(nextReset)}.`
            : err.message,
          "error"
        );
      } else {
        toast(err instanceof Error ? err.message : "Failed to resume campaign", "error");
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleRetryFailed = async (c: MailCampaign) => {
    setActionBusy(true);
    try {
      const { campaign: updated, message } = await api.retryMailCampaign(eventId, c.id);
      setSelectedCampaign(updated);
      toast(message || "Failed recipients queued for retry", "success");
      await Promise.all([loadCampaigns(listPage), loadRecipients(c.id, 1)]);
      setRecPage(1);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to retry failed recipients", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelConfirm) return;
    setActionBusy(true);
    if (processingId === cancelConfirm.id) stopBatchLoop();
    try {
      const { campaign: updated, message } = await api.cancelMailCampaign(
        eventId,
        cancelConfirm.id
      );
      setCancelConfirm(null);
      setSelectedCampaign(updated);
      toast(message || "Campaign cancelled", "info");
      await Promise.all([loadCampaigns(listPage), loadRecipients(updated.id, recPage)]);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to cancel campaign", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const eligibleTotal = selectedCampaign
    ? selectedCampaign.totalEligible ||
      selectedCampaign.totalAccepted +
        selectedCampaign.totalPending +
        selectedCampaign.totalFailed +
        selectedCampaign.totalUnknown
    : 0;
  const completedCount = selectedCampaign
    ? selectedCampaign.totalAccepted +
      selectedCampaign.totalFailed +
      selectedCampaign.totalUnknown
    : 0;
  const pct =
    eligibleTotal > 0 ? Math.min(100, Math.round((completedCount / eligibleTotal) * 100)) : 0;
  const totalSelectedCount = selectedCampaign
    ? Math.max(
        selectedCampaign.totalSelected ?? 0,
        completedCount + selectedCampaign.totalPending + selectedCampaign.totalSkipped
      )
    : 0;
  const acceptedBarPct =
    selectedCampaign && totalSelectedCount > 0
      ? Math.min(100, (selectedCampaign.totalAccepted / totalSelectedCount) * 100)
      : 0;
  const unknownBarPct =
    selectedCampaign && totalSelectedCount > 0
      ? Math.min(100, (selectedCampaign.totalUnknown / totalSelectedCount) * 100)
      : 0;
  const failedBarPct =
    selectedCampaign && totalSelectedCount > 0
      ? Math.min(100, (selectedCampaign.totalFailed / totalSelectedCount) * 100)
      : 0;
  const skippedBarPct =
    selectedCampaign && totalSelectedCount > 0
      ? Math.min(100, (selectedCampaign.totalSkipped / totalSelectedCount) * 100)
      : 0;

  const toggleRecStatusFilter = (target: MailRecipientStatus) => {
    setRecStatus((prev) => (prev === target ? "" : target));
    setRecPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Campaigns Toolbar */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-semibold text-white">Campaigns</h2>
          <select
            className="input !w-auto text-xs"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as MailCampaignStatus | "");
              setListPage(1);
            }}
            aria-label="Filter campaigns by status"
          >
            {CAMPAIGN_STATUS_OPTIONS.map((o) => (
              <option key={o.value || "all"} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn py-1.5 px-3 text-xs"
            onClick={() => {
              void loadCampaigns(listPage);
              void loadSelectedDetail(selectedCampaignId);
              onQuotaChanged();
            }}
            disabled={listLoading}
            title="Refresh campaigns"
          >
            {listLoading ? "Refreshing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="btn btn-primary py-1.5 px-3.5 text-xs"
            onClick={onNewCampaignClick}
          >
            + New Campaign
          </button>
        </div>
      </div>

      {listError && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
          {listError}
        </div>
      )}

      {/* Campaigns List */}
      <div className="card overflow-hidden">
        {listLoading ? (
          <div className="p-8">
            <BrandLoader compact label="Loading campaigns..." />
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-zinc-400">No email campaigns found for this event.</p>
            <button type="button" className="btn btn-primary text-xs" onClick={onNewCampaignClick}>
              Create First Campaign
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-white/[0.06]">
              {campaigns.map((c) => {
                const isSelected = selectedCampaignId === c.id;
                const total =
                  c.totalEligible ??
                  c.totalAccepted + c.totalPending + c.totalFailed + c.totalUnknown;
                const rowDenom = Math.max(1, total);
                const rowAcceptedPct = Math.min(100, (c.totalAccepted / rowDenom) * 100);
                const rowFailedPct = Math.min(100, (c.totalFailed / rowDenom) * 100);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCampaignId(c.id)}
                    className={`flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition-all duration-150 ${
                      isSelected
                        ? "bg-[#9ef587]/[0.09] shadow-[inset_3px_0_0_#9ef587]"
                        : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">{c.name}</span>
                        <Badge value={c.status} />
                        {processingId === c.id && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9ef587]" />
                        )}
                      </div>
                      <div className="truncate text-xs text-zinc-400">{c.subject}</div>
                    </div>

                    <div className="flex items-center gap-5 text-xs">
                      <div className="text-right space-y-1.5">
                        <div className="font-mono font-semibold text-zinc-200 tabular-nums">
                          {c.totalAccepted} / {total} accepted
                        </div>
                        <div className="ml-auto flex h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.06]">
                          {c.totalAccepted > 0 && (
                            <div
                              className="h-full bg-[#9ef587] transition-all duration-300"
                              style={{ width: `${rowAcceptedPct}%` }}
                            />
                          )}
                          {c.totalFailed > 0 && (
                            <div
                              className="h-full bg-rose-400 transition-all duration-300"
                              style={{ width: `${rowFailedPct}%` }}
                            />
                          )}
                        </div>
                      </div>
                      <div className="text-right hidden sm:block">
                        <div className="text-zinc-300">{fmtTime(c.createdAt)}</div>
                        <div className="text-[11px] text-zinc-500">Created</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <Pagination
              total={listTotal}
              page={listPage}
              size={listPageSize}
              onPage={setListPage}
              onSize={(s) => {
                setListPageSize(s);
                setListPage(1);
              }}
            />
          </>
        )}
      </div>

      {/* Selected Campaign Monitor */}
      {selectedCampaign && (
        <div className="card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-lg font-bold text-white">{selectedCampaign.name}</h3>
                <Badge value={selectedCampaign.status} />
                <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                  {selectedCampaign.codeFormat}
                </span>
                {detailLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />}
              </div>
              <p className="text-xs text-zinc-400">{selectedCampaign.subject}</p>
            </div>

            {/* Action Matrix */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn py-1.5 px-3 text-xs"
                onClick={() => setTemplatePreviewCampaign(selectedCampaign)}
              >
                View Details
              </button>

              {(selectedCampaign.status === "DRAFT" || selectedCampaign.status === "READY") && (
                <button
                  type="button"
                  className="btn btn-primary py-1.5 px-3.5 text-xs"
                  disabled={actionBusy}
                  onClick={() => void handleStart(selectedCampaign)}
                >
                  Start &amp; Send
                </button>
              )}

              {selectedCampaign.status === "READY" && (
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  disabled={actionBusy}
                  onClick={() => void handlePause(selectedCampaign)}
                >
                  Pause
                </button>
              )}

              {selectedCampaign.status === "SENDING" && processingId !== selectedCampaign.id && (
                <button
                  type="button"
                  className="btn btn-primary py-1.5 px-3.5 text-xs"
                  disabled={actionBusy}
                  onClick={() => void runBatchLoop(selectedCampaign.id)}
                >
                  Process Batches
                </button>
              )}

              {selectedCampaign.status === "SENDING" && (
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  disabled={actionBusy}
                  onClick={() => void handlePause(selectedCampaign)}
                >
                  Pause
                </button>
              )}

              {(selectedCampaign.status === "PAUSED" ||
                selectedCampaign.status === "PAUSED_DAILY_LIMIT" ||
                selectedCampaign.status === "FAILED") && (
                <button
                  type="button"
                  className="btn btn-primary py-1.5 px-3.5 text-xs"
                  disabled={actionBusy}
                  onClick={() => void handleOpenResume(selectedCampaign)}
                >
                  Resume
                </button>
              )}

              {(selectedCampaign.status === "PAUSED" ||
                selectedCampaign.status === "PAUSED_DAILY_LIMIT" ||
                selectedCampaign.status === "COMPLETED" ||
                selectedCampaign.status === "FAILED") &&
                selectedCampaign.totalFailed > 0 && (
                  <button
                    type="button"
                    className="btn py-1.5 px-3 text-xs"
                    disabled={actionBusy}
                    title="Re-queues FAILED recipients only (never UNKNOWN or Accepted by SMTP)"
                    onClick={() => void handleRetryFailed(selectedCampaign)}
                  >
                    Retry Failed ({selectedCampaign.totalFailed})
                  </button>
                )}

              {selectedCampaign.status !== "COMPLETED" &&
                selectedCampaign.status !== "CANCELLED" && (
                  <button
                    type="button"
                    className="btn py-1.5 px-3 text-xs border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                    disabled={actionBusy}
                    onClick={() => setCancelConfirm(selectedCampaign)}
                  >
                    Cancel
                  </button>
                )}
            </div>
          </div>

          {batchNote && processingId === selectedCampaign.id && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-[#b5f9a3]">
              <div className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9ef587]" />
                <span>{batchNote}</span>
              </div>
              {selectedCampaign.quota && (
                <span className="font-mono tabular-nums">
                  Today: {selectedCampaign.quota.usedToday}/{selectedCampaign.quota.dailyLimit}
                </span>
              )}
            </div>
          )}

          {(selectedCampaign.pauseReason ||
            selectedCampaign.stoppedReason ||
            selectedCampaign.status === "PAUSED") &&
            selectedCampaign.status !== "PAUSED_DAILY_LIMIT" && (
              <div
                role="alert"
                className={`rounded-xl border px-4 py-3 text-xs ${
                  selectedCampaign.status === "FAILED" ||
                  selectedCampaign.pauseReason ||
                  selectedCampaign.stoppedReason
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                    : "border-amber-400/25 bg-amber-500/10 text-amber-200"
                }`}
              >
                <div className="font-semibold">
                  {selectedCampaign.status === "PAUSED"
                    ? "Campaign Paused"
                    : selectedCampaign.status === "FAILED"
                    ? "Campaign Stopped"
                    : "Processing Stopped"}
                </div>
                <div className="mt-0.5">
                  {selectedCampaign.pauseReason ||
                    selectedCampaign.stoppedReason ||
                    "Paused by admin. Click Resume to continue sending."}
                </div>
              </div>
            )}

          {selectedCampaign.status === "PAUSED_DAILY_LIMIT" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <span>
                Daily sending limit reached. Resume manually when today&apos;s quota is available.
              </span>
              {selectedCampaign.quota?.nextResetAt && (
                <span className="font-mono text-amber-100">
                  Reset: {fmtTime(selectedCampaign.quota.nextResetAt)}
                </span>
              )}
            </div>
          )}

          {/* Segmented Progress Bar + Interactive 5 Filter Cards */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-medium text-zinc-300">Progress</span>
                <span className="text-[11px] text-zinc-400 tabular-nums">
                  {completedCount} of {eligibleTotal} eligible processed
                  {selectedCampaign.totalSkipped > 0
                    ? ` · ${selectedCampaign.totalSkipped} skipped`
                    : ""}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedCampaign.status === "SENDING" && (
                  <span className="rounded-md bg-[#9ef587]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#9ef587]">
                    Live
                  </span>
                )}
                <span className="font-mono font-bold text-white tabular-nums">{pct}%</span>
              </div>
            </div>

            <div
              className="relative flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/[0.06] p-[1px] gap-[2px]"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              {selectedCampaign.totalAccepted > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4ade80] to-[#9ef587] transition-all duration-500 ease-out"
                  style={{ width: `${acceptedBarPct}%`, minWidth: "6px" }}
                  title={`Accepted by SMTP: ${selectedCampaign.totalAccepted}`}
                />
              )}
              {selectedCampaign.totalUnknown > 0 && (
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-500 ease-out"
                  style={{ width: `${unknownBarPct}%`, minWidth: "6px" }}
                  title={`Unknown: ${selectedCampaign.totalUnknown}`}
                />
              )}
              {selectedCampaign.totalFailed > 0 && (
                <div
                  className="h-full rounded-full bg-rose-400 transition-all duration-500 ease-out"
                  style={{ width: `${failedBarPct}%`, minWidth: "6px" }}
                  title={`Failed: ${selectedCampaign.totalFailed}`}
                />
              )}
              {selectedCampaign.totalSkipped > 0 && (
                <div
                  className="h-full rounded-full bg-zinc-500/45 transition-all duration-500 ease-out"
                  style={{ width: `${skippedBarPct}%`, minWidth: "6px" }}
                  title={`Skipped: ${selectedCampaign.totalSkipped}`}
                />
              )}
              {(selectedCampaign.status === "SENDING" ||
                processingId === selectedCampaign.id) && (
                <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-tmi-progress" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {(
                [
                  {
                    status: "SENT" as MailRecipientStatus,
                    label: "Accepted by SMTP",
                    count: selectedCampaign.totalAccepted,
                    base: "border-emerald-400/20 bg-emerald-500/10 hover:border-emerald-400/40",
                    active: "ring-2 ring-[#9ef587]/65 border-[#9ef587]/50",
                    titleClass: "text-zinc-300",
                    numClass: "text-[#9ef587]",
                  },
                  {
                    status: "PENDING" as MailRecipientStatus,
                    label: "Pending",
                    count: selectedCampaign.totalPending,
                    base: "border-sky-400/20 bg-sky-500/10 hover:border-sky-400/40",
                    active: "ring-2 ring-sky-400/65 border-sky-400/50",
                    titleClass: "text-sky-200",
                    numClass: "text-sky-300",
                  },
                  {
                    status: "FAILED" as MailRecipientStatus,
                    label: "Failed",
                    count: selectedCampaign.totalFailed,
                    base: "border-rose-400/20 bg-rose-500/10 hover:border-rose-400/40",
                    active: "ring-2 ring-rose-400/65 border-rose-400/50",
                    titleClass: "text-rose-200",
                    numClass: "text-rose-300",
                  },
                  {
                    status: "SKIPPED" as MailRecipientStatus,
                    label: "Skipped",
                    count: selectedCampaign.totalSkipped,
                    base: "border-white/10 bg-white/[0.03] hover:border-white/25",
                    active: "ring-2 ring-white/45 border-white/35",
                    titleClass: "text-zinc-400",
                    numClass: "text-zinc-200",
                  },
                  {
                    status: "UNKNOWN" as MailRecipientStatus,
                    label: "Unknown",
                    count: selectedCampaign.totalUnknown,
                    base: "border-amber-400/20 bg-amber-500/10 hover:border-amber-400/40",
                    active: "ring-2 ring-amber-400/65 border-amber-400/50",
                    titleClass: "text-amber-200",
                    numClass: "text-amber-300",
                  },
                ]
              ).map((card) => {
                const isSelected = recStatus === card.status;
                return (
                  <button
                    key={card.status}
                    type="button"
                    onClick={() => toggleRecStatusFilter(card.status)}
                    title={`Click to filter by ${card.label}`}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 ${card.base} ${
                      isSelected ? card.active : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[11px] ${card.titleClass}`}>{card.label}</span>
                      {isSelected && (
                        <span className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-white/10 text-white">
                          Active
                        </span>
                      )}
                    </div>
                    <div className={`mt-0.5 text-xl font-bold tabular-nums ${card.numClass}`}>
                      {card.count}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recipients Delivery Log */}
          <div className="space-y-3 border-t border-white/[0.08] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="text-sm font-semibold text-white">Recipients ({recTotal})</h4>
                {(selectedCampaign.totalFailed > 0 || selectedCampaign.totalUnknown > 0) && (
                  <p className="text-[11px] text-zinc-400">
                    Retry Failed only re-queues FAILED recipients — never UNKNOWN or Accepted by SMTP.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    setRecSearchApplied(recSearchDraft);
                    setRecPage(1);
                    if (recSearchDraft === recSearchApplied && recPage === 1) {
                      void loadRecipients(selectedCampaign.id, 1);
                    }
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    className="input !w-48 text-xs"
                    placeholder="Name, email, Order/Scan ID"
                    value={recSearchDraft}
                    onChange={(e) => setRecSearchDraft(e.target.value)}
                  />
                  <button type="submit" className="btn py-1.5 px-3 text-xs">
                    Find
                  </button>
                </form>

                {(recStatus !== "" || recSearchApplied !== "") && (
                  <button
                    type="button"
                    className="btn py-1.5 px-3 text-xs text-zinc-300"
                    onClick={() => {
                      setRecStatus("");
                      setRecSearchDraft("");
                      setRecSearchApplied("");
                      setRecPage(1);
                    }}
                  >
                    Clear Filters
                  </button>
                )}

                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  disabled={recLoading}
                  onClick={() => void loadRecipients(selectedCampaign.id, recPage)}
                >
                  {recLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {RECIPIENT_STATUS_OPTIONS.map((o) => {
                const active = recStatus === o.value;
                return (
                  <button
                    key={o.value || "all"}
                    type="button"
                    onClick={() => {
                      setRecStatus(o.value);
                      setRecPage(1);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150 ${
                      active
                        ? "border-[#9ef587]/50 bg-[#9ef587]/15 text-[#9ef587]"
                        : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-xl border border-white/[0.08]">
              <Table<MailRecipientItem>
                loading={recLoading}
                rows={recipients}
                rowKey={(r) => r.id}
                collapsibleToolbar
                showSearch={false}
                showExport={false}
                showCount={false}
                empty="No recipients match this filter."
                cols={[
                  {
                    header: "Recipient",
                    cell: (r) => (
                      <div>
                        <div className="font-medium text-zinc-100">{r.recipientName}</div>
                        <div className="text-xs text-zinc-400">{r.recipientEmail || "—"}</div>
                      </div>
                    ),
                  },
                  {
                    header: "Order / Scan ID",
                    cell: (r) => (
                      <div className="space-y-0.5 font-mono text-xs">
                        <div className="text-zinc-200">{r.orderId}</div>
                        {r.scanId && <div className="text-[#9ef587]">{r.scanId}</div>}
                      </div>
                    ),
                  },
                  {
                    header: "Status",
                    cell: (r) => (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge value={r.status === "SENT" ? "Accepted by SMTP" : r.status} />
                        {r.failureType && r.status !== "SENT" && (
                          <Badge value={r.failureType} />
                        )}
                      </div>
                    ),
                  },
                  {
                    header: "Attempts",
                    cell: (r) => (
                      <span className="font-mono text-xs text-zinc-300 tabular-nums">
                        {r.attempts}
                      </span>
                    ),
                  },
                  {
                    header: "SMTP Result",
                    cell: (r) => {
                      if (r.status === "SENT" || r.sentAt) {
                        return (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs text-zinc-300"
                            title={r.providerMessageId ?? undefined}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-[#9ef587]" />
                            {r.sentAt ? fmtTime(r.sentAt) : "Accepted by SMTP"}
                          </span>
                        );
                      }
                      if (r.status === "UNKNOWN" || r.failureType === "UNKNOWN") {
                        return (
                          <div className="space-y-0.5 text-xs text-amber-200">
                            <div>
                              Connection lost after SMTP submission — may already be sent. Not auto-retried to avoid duplicate codes.
                            </div>
                            {r.lastError && <div className="text-amber-300/80">{r.lastError}</div>}
                          </div>
                        );
                      }
                      if (r.lastError || r.failureType) {
                        return (
                          <div className="space-y-0.5 text-xs">
                            {r.lastError && <div className="text-rose-300">{r.lastError}</div>}
                            {r.failureType === "TEMPORARY" || r.retryable ? (
                              <div className="text-[11px] text-zinc-400">
                                Temporary — auto-retrying (up to 3 attempts)
                                {r.nextAttemptAt ? ` · Next ${fmtTime(r.nextAttemptAt)}` : ""}
                              </div>
                            ) : r.failureType === "AUTHENTICATION" ? (
                              <div className="text-[11px] text-zinc-400">
                                SMTP auth error — check server credentials and Resume
                              </div>
                            ) : r.failureType === "PERMANENT" || r.status === "FAILED" ? (
                              <div className="text-[11px] text-zinc-400">
                                Permanent 5xx rejection — will not auto-retry
                              </div>
                            ) : null}
                          </div>
                        );
                      }
                      if (r.lastAttemptAt) {
                        return (
                          <span className="text-xs text-zinc-400">{fmtTime(r.lastAttemptAt)}</span>
                        );
                      }
                      return <span className="text-xs text-zinc-500">—</span>;
                    },
                  },
                ]}
              />

              <Pagination
                total={recTotal}
                page={recPage}
                size={recPageSize}
                onPage={setRecPage}
                onSize={(s) => {
                  setRecPageSize(s);
                  setRecPage(1);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* RESUME DAILY LIMIT CONFIRM MODAL */}
      {resumePrompt && (
        <Modal
          title="Resume Campaign"
          onClose={() => {
            if (!actionBusy) setResumePrompt(null);
          }}
        >
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
              <div>
                <div className="text-xs text-zinc-400">Remaining Today (IST)</div>
                <div className="mt-1 text-xl font-bold text-[#9ef587] tabular-nums">
                  {resumePrompt.quota?.remainingToday ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">Next Reset</div>
                <div className="mt-1 text-xs font-mono text-zinc-200">
                  {resumePrompt.quota?.nextResetAt
                    ? fmtTime(resumePrompt.quota.nextResetAt)
                    : "—"}
                </div>
              </div>
            </div>

            {resumePrompt.quota && resumePrompt.quota.remainingToday === 0 && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                Today&apos;s daily quota is still exhausted. Wait until after reset to resume.
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={actionBusy}
                onClick={() => setResumePrompt(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={
                  actionBusy ||
                  Boolean(resumePrompt.quota && resumePrompt.quota.remainingToday === 0)
                }
                onClick={() => void executeResume(resumePrompt.campaign)}
              >
                {actionBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Resuming...
                  </>
                ) : (
                  "Resume Sending"
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* CAMPAIGN DETAILS MODAL */}
      {templatePreviewCampaign && (
        <Modal
          wide
          title={`Campaign Details · ${templatePreviewCampaign.name}`}
          onClose={() => setTemplatePreviewCampaign(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
              <div>
                <div className="text-zinc-400">Subject</div>
                <div className="mt-1 font-medium text-white">{templatePreviewCampaign.subject}</div>
              </div>
              <div>
                <div className="text-zinc-400">Pass Format &amp; Created</div>
                <div className="mt-1 text-zinc-200">
                  {templatePreviewCampaign.codeFormat} · {fmtTime(templatePreviewCampaign.createdAt)}
                </div>
              </div>
            </div>

            {templatePreviewCampaign.htmlBody ? (
              <div className="space-y-1.5">
                <div className="font-medium text-zinc-300">HTML Template</div>
                <pre className="max-h-64 overflow-auto rounded-xl border border-white/10 bg-black/45 p-3.5 font-mono text-xs text-zinc-200 whitespace-pre-wrap">
                  {templatePreviewCampaign.htmlBody}
                </pre>
              </div>
            ) : (
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3.5 text-zinc-400">
                Full message body is not included in the summary payload for this campaign.
              </div>
            )}

            <div className="flex justify-end border-t border-white/[0.08] pt-3">
              <button
                type="button"
                className="btn py-1.5 px-4 text-xs"
                onClick={() => setTemplatePreviewCampaign(null)}
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* CANCEL CAMPAIGN CONFIRM MODAL */}
      {cancelConfirm && (
        <Modal
          title="Cancel Campaign"
          onClose={() => {
            if (!actionBusy) setCancelConfirm(null);
          }}
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Cancel <strong className="text-white">{cancelConfirm.name}</strong>? Remaining pending recipients will be marked skipped. Sent emails are preserved.
            </p>
            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={actionBusy}
                onClick={() => setCancelConfirm(null)}
              >
                Keep Campaign
              </button>
              <button
                type="button"
                className="btn border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                disabled={actionBusy}
                onClick={() => void handleConfirmCancel()}
              >
                {actionBusy ? "Cancelling..." : "Cancel Campaign"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
