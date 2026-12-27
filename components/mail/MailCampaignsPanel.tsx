"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, RefreshCw, Wrench } from "lucide-react";
import UnknownRecipientDrawer from "@/components/mail/UnknownRecipientDrawer";
import { Badge, BrandLoader, Modal, Pagination, Table } from "@/components/ui";
import { fmtTimeIST } from "@/lib/format";
import * as api from "@/lib/api";
import type {
  MailCampaign,
  MailCampaignProgressResponse,
  MailCampaignStatus,
  MailQuotaStatus,
  MailRecipientItem,
  MailRecipientStatus,
  RetryMailCampaignInput,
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
  { value: "SENT", label: "Accepted by SMTP" },
  { value: "PENDING", label: "Pending" },
  { value: "PROCESSING", label: "Processing" },
  { value: "FAILED", label: "Failed" },
  { value: "SKIPPED", label: "Skipped" },
  { value: "UNKNOWN", label: "Unknown" },
];

const POLL_INTERVAL_MS = 4000;

export default function MailCampaignsPanel({
  eventId,
  pendingStartCampaign,
  onClearPendingStart,
  onNewCampaignClick,
  onEditCampaign,
  onQuotaChanged,
  toast,
}: {
  eventId: string;
  pendingStartCampaign: { campaign: MailCampaign; startImmediately: boolean } | null;
  onClearPendingStart: () => void;
  onNewCampaignClick: () => void;
  onEditCampaign: (campaign: MailCampaign) => void;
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

  // Selected campaign detail + progress monitor
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [selectedCampaign, setSelectedCampaign] = useState<MailCampaign | null>(null);
  const [progress, setProgress] = useState<MailCampaignProgressResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [dispatchingOutbox, setDispatchingOutbox] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [fallbackBusy, setFallbackBusy] = useState(false);

  // Recipients log
  const [recipients, setRecipients] = useState<MailRecipientItem[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recStatus, setRecStatus] = useState<MailRecipientStatus | "">("");
  const [recSearchDraft, setRecSearchDraft] = useState("");
  const [recSearchApplied, setRecSearchApplied] = useState("");
  const [recPage, setRecPage] = useState(1);
  const [recPageSize, setRecPageSize] = useState(25);
  const [recTotal, setRecTotal] = useState(0);

  // Modals & Inspection drawer
  const [resumePrompt, setResumePrompt] = useState<{
    campaign: MailCampaign;
    quota?: MailQuotaStatus;
  } | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState<MailCampaign | null>(null);
  const [templatePreviewCampaign, setTemplatePreviewCampaign] = useState<MailCampaign | null>(null);
  const [retryModalCampaign, setRetryModalCampaign] = useState<MailCampaign | null>(null);
  const [retryIncludePermanent, setRetryIncludePermanent] = useState(false);
  const [retryAutoStart, setRetryAutoStart] = useState(true);
  const [inspectingRecipient, setInspectingRecipient] = useState<MailRecipientItem | null>(null);

  const recipientsSectionRef = useRef<HTMLDivElement>(null);
  const lastProgressFingerprintRef = useRef<string>("");
  const activeEventIdRef = useRef<string>(eventId);
  activeEventIdRef.current = eventId;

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

  const applyProgressToCampaigns = useCallback(
    (cid: string, prog: MailCampaignProgressResponse) => {
      setSelectedCampaign((prev) =>
        prev && prev.id === cid
          ? {
              ...prev,
              status: prog.status,
              pauseReason:
                prog.pauseReason !== undefined ? prog.pauseReason : prev.pauseReason,
              stoppedReason:
                prog.stoppedReason !== undefined ? prog.stoppedReason : prev.stoppedReason,
              totalSelected: prog.counts.totalRecipients,
              totalPending: prog.counts.pending,
              totalAccepted: prog.counts.acceptedBySmtp,
              totalFailed: prog.counts.failed,
              totalUnknown: prog.counts.unknown,
              totalSkipped: prog.counts.skipped,
              startedAt: prog.timestamps.startedAt ?? prev.startedAt,
              pausedAt: prog.timestamps.pausedAt ?? prev.pausedAt,
              lastProcessedAt: prog.timestamps.lastProcessedAt ?? prev.lastProcessedAt,
              completedAt: prog.timestamps.completedAt ?? prev.completedAt,
              cancelledAt: prog.timestamps.cancelledAt ?? prev.cancelledAt,
              failedAt: prog.timestamps.failedAt ?? prev.failedAt,
              quota: prog.quota,
            }
          : prev
      );
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === cid
            ? {
                ...c,
                status: prog.status,
                pauseReason:
                  prog.pauseReason !== undefined ? prog.pauseReason : c.pauseReason,
                stoppedReason:
                  prog.stoppedReason !== undefined ? prog.stoppedReason : c.stoppedReason,
                totalSelected: prog.counts.totalRecipients,
                totalPending: prog.counts.pending,
                totalAccepted: prog.counts.acceptedBySmtp,
                totalFailed: prog.counts.failed,
                totalUnknown: prog.counts.unknown,
                totalSkipped: prog.counts.skipped,
              }
            : c
        )
      );
    },
    []
  );

  const loadProgress = useCallback(
    async (cid: string | null) => {
      if (!cid) {
        setProgress(null);
        return null;
      }
      try {
        const prog = await api.getMailCampaignProgress(eventId, cid);
        if (activeEventIdRef.current !== eventId) return null;
        setProgress(prog);
        applyProgressToCampaigns(cid, prog);
        if (prog.quota) onQuotaChanged(prog.quota);
        return prog;
      } catch {
        return null;
      }
    },
    [eventId, applyProgressToCampaigns, onQuotaChanged]
  );

  const loadSelectedDetail = useCallback(
    async (cid: string | null) => {
      if (!cid) {
        setSelectedCampaign(null);
        setProgress(null);
        return;
      }
      setDetailLoading(true);
      try {
        const [detail, prog] = await Promise.all([
          api.getMailCampaign(eventId, cid),
          api.getMailCampaignProgress(eventId, cid).catch(() => null),
        ]);
        setSelectedCampaign(detail);
        if (prog) {
          setProgress(prog);
          applyProgressToCampaigns(cid, prog);
          if (prog.quota) onQuotaChanged(prog.quota);
        } else {
          setProgress(null);
          if (detail.quota) onQuotaChanged(detail.quota);
        }
      } catch {
        // fallback cleanly to list row if detail fails
      } finally {
        setDetailLoading(false);
      }
    },
    [eventId, applyProgressToCampaigns, onQuotaChanged]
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
    setSelectedCampaignId(null);
    setSelectedCampaign(null);
    setProgress(null);
    setInspectingRecipient(null);
    setRetryModalCampaign(null);
    setResumePrompt(null);
    setCancelConfirm(null);
    setTemplatePreviewCampaign(null);
    setListPage(1);
    setRecPage(1);
    setRecStatus("");
    setRecSearchDraft("");
    setRecSearchApplied("");
  }, [eventId]);

  useEffect(() => {
    void loadCampaigns(listPage);
  }, [loadCampaigns, listPage]);

  useEffect(() => {
    setRecPage(1);
    setInspectingRecipient(null);
    lastProgressFingerprintRef.current = "";
    void loadSelectedDetail(selectedCampaignId);
  }, [selectedCampaignId, loadSelectedDetail]);

  useEffect(() => {
    void loadRecipients(selectedCampaignId, recPage);
  }, [selectedCampaignId, recPage, loadRecipients]);

  const activeStatus = progress?.status ?? selectedCampaign?.status;

  // Poll GET /campaigns/:campaignId/progress every 4s ONLY while status === "SENDING"
  useEffect(() => {
    if (!selectedCampaignId || activeStatus !== "SENDING") return;

    let cancelled = false;
    let inFlight = false;
    let timerId: ReturnType<typeof setInterval> | null = null;

    const tick = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const prog = await api.getMailCampaignProgress(eventId, selectedCampaignId);
        if (cancelled) return;

        setProgress(prog);
        applyProgressToCampaigns(selectedCampaignId, prog);
        if (prog.quota) onQuotaChanged(prog.quota);

        const fp = `${prog.status}:${prog.counts.acceptedBySmtp}:${prog.counts.pending}:${prog.counts.processing}:${prog.counts.failed}:${prog.counts.unknown}:${prog.counts.skipped}`;
        const changed = lastProgressFingerprintRef.current !== fp;
        lastProgressFingerprintRef.current = fp;

        if (changed) {
          void loadRecipients(selectedCampaignId, recPage);
        }

        if (prog.status !== "SENDING") {
          if (timerId) {
            clearInterval(timerId);
            timerId = null;
          }
          void loadSelectedDetail(selectedCampaignId);
          void loadCampaigns(listPage);
          void loadRecipients(selectedCampaignId, recPage);

          if (prog.status === "COMPLETED") {
            toast("Campaign completed", "success");
          } else if (prog.status === "PAUSED_DAILY_LIMIT") {
            toast(
              prog.pauseReason ||
                "Daily sending limit reached. Resume manually when today's quota is available.",
              "info"
            );
          } else if (prog.status === "PAUSED") {
            const reason = prog.pauseReason || prog.stoppedReason;
            toast(reason || "Campaign paused", reason ? "error" : "info");
          } else if (prog.status === "FAILED") {
            toast(
              prog.pauseReason || prog.stoppedReason || "Campaign failed",
              "error"
            );
          } else if (prog.status === "CANCELLED") {
            toast("Campaign cancelled", "info");
          }
        }
      } catch {
        // Transient network error while polling; next interval will retry
      } finally {
        inFlight = false;
      }
    };

    timerId = setInterval(() => {
      void tick();
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
    };
  }, [
    eventId,
    selectedCampaignId,
    activeStatus,
    applyProgressToCampaigns,
    onQuotaChanged,
    loadRecipients,
    loadSelectedDetail,
    loadCampaigns,
    recPage,
    listPage,
    toast,
  ]);

  const handleStart = useCallback(
    async (c: MailCampaign) => {
      setActionBusy(true);
      try {
        const { campaign: updated, message } = await api.startMailCampaign(eventId, c.id);
        setSelectedCampaignId(updated.id);
        setSelectedCampaign(updated);
        toast(
          `${message || "Campaign started"} — sending in background, you can safely close this tab.`,
          "success"
        );
        onQuotaChanged(updated.quota);
        await Promise.all([loadProgress(updated.id), loadCampaigns(listPage)]);
      } catch (err: unknown) {
        toast(api.formatMailActionError(err, "Failed to start campaign"), "error");
        await loadProgress(c.id);
      } finally {
        setActionBusy(false);
      }
    },
    [eventId, onQuotaChanged, loadProgress, loadCampaigns, listPage, toast]
  );

  // Triggered when coming from Composer ("Create & Start" / "Save Draft" / "Save & Start")
  useEffect(() => {
    if (!pendingStartCampaign) return;
    const { campaign, startImmediately } = pendingStartCampaign;
    onClearPendingStart();
    setSelectedCampaignId(campaign.id);
    setSelectedCampaign(campaign);
    void loadCampaigns(1);
    if (startImmediately) {
      void handleStart(campaign);
    } else {
      void loadSelectedDetail(campaign.id);
    }
  }, [pendingStartCampaign, onClearPendingStart, loadCampaigns, loadSelectedDetail, handleStart]);

  const handleEditClick = async (c: MailCampaign) => {
    setEditLoading(true);
    try {
      const fresh = await api.getMailCampaign(eventId, c.id);
      onEditCampaign(fresh);
    } catch {
      onEditCampaign(c);
    } finally {
      setEditLoading(false);
    }
  };

  const handlePause = async (c: MailCampaign) => {
    setActionBusy(true);
    try {
      const { campaign: updated, message } = await api.pauseMailCampaign(eventId, c.id);
      setSelectedCampaign(updated);
      toast(message || "Campaign paused", "info");
      await Promise.all([loadProgress(updated.id), loadCampaigns(listPage)]);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to pause campaign", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenResume = async (c: MailCampaign) => {
    if (activeStatus === "PAUSED_DAILY_LIMIT" || c.status === "PAUSED_DAILY_LIMIT") {
      try {
        const fresh = await api.getMailCampaign(eventId, c.id);
        setResumePrompt({ campaign: fresh, quota: progress?.quota ?? fresh.quota });
      } catch {
        setResumePrompt({ campaign: c, quota: progress?.quota ?? c.quota });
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
      toast(
        `${message || "Campaign resumed"} — sending in background, you can safely close this tab.`,
        "success"
      );
      onQuotaChanged(updated.quota);
      await Promise.all([loadProgress(updated.id), loadCampaigns(listPage)]);
    } catch (err: unknown) {
      toast(api.formatMailActionError(err, "Failed to resume campaign"), "error");
      await loadProgress(c.id);
    } finally {
      setActionBusy(false);
    }
  };

  const executeRetry = async (
    c: MailCampaign,
    payload: RetryMailCampaignInput
  ) => {
    setActionBusy(true);
    try {
      const { campaign: updated, message } = await api.retryMailCampaign(eventId, c.id, payload);
      const targetId = updated?.id ?? c.id;
      setRetryModalCampaign(null);
      if (updated) {
        setSelectedCampaign(updated);
      }
      const nextStatus = updated?.status;
      toast(
        nextStatus === "SENDING"
          ? `${message || "Retry started"} — sending in background, you can safely close this tab.`
          : nextStatus
          ? `${message || "Retry complete"} — campaign status is now ${nextStatus}.`
          : message || "Failed recipients queued for retry",
        nextStatus === "FAILED" ? "error" : "success"
      );
      await Promise.all([
        loadProgress(targetId),
        loadCampaigns(listPage),
        loadRecipients(targetId, 1),
      ]);
      setRecPage(1);
    } catch (err: unknown) {
      toast(api.formatMailActionError(err, "Failed to retry failed recipients"), "error");
      await loadProgress(c.id);
    } finally {
      setActionBusy(false);
    }
  };

  const handleManualProcessFallback = async (c: MailCampaign) => {
    setFallbackBusy(true);
    try {
      const { result, message } = await api.processMailCampaignBatch(eventId, c.id, 10);
      const used = result.usedToday ?? result.quota?.usedToday;
      const quotaSummary =
        used !== undefined
          ? ` (Used today: ${used}/${result.dailyLimit}, Remaining: ${result.remainingToday})`
          : "";
      toast(
        `${message || `Processed ${result.processedInBatch} in batch`}${quotaSummary}`,
        "info"
      );
      if (result.quota) onQuotaChanged(result.quota);
      await Promise.all([
        loadProgress(c.id),
        loadSelectedDetail(c.id),
        loadCampaigns(listPage),
        loadRecipients(c.id, recPage),
      ]);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Manual batch run failed", "error");
    } finally {
      setFallbackBusy(false);
    }
  };

  const handleReconcile = async (c: MailCampaign) => {
    setReconciling(true);
    try {
      const { message } = await api.reconcileMailCampaign(eventId, c.id);
      toast(message || "Campaign locks reconciled", "success");
      await Promise.all([
        loadProgress(c.id),
        loadSelectedDetail(c.id),
        loadCampaigns(listPage),
        loadRecipients(c.id, recPage),
      ]);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 404) {
        toast("Campaign not found for the selected event. Refreshing campaigns list.", "error");
        setSelectedCampaignId(null);
        setSelectedCampaign(null);
        setProgress(null);
        await loadCampaigns(1);
      } else {
        toast(err instanceof Error ? err.message : "Failed to reconcile campaign", "error");
      }
    } finally {
      setReconciling(false);
    }
  };

  const handleRetryOutboxDispatch = async () => {
    if (!selectedCampaignId) return;
    setDispatchingOutbox(true);
    try {
      const includeFailed = Boolean(progress?.outbox && progress.outbox.failed > 0);
      const { message } = await api.dispatchMailOutbox(eventId, {
        includeFailed,
      });
      toast(message || "Outbox dispatch triggered", "success");
      await Promise.all([
        loadProgress(selectedCampaignId),
        loadCampaigns(listPage),
      ]);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to dispatch outbox", "error");
    } finally {
      setDispatchingOutbox(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelConfirm) return;
    setActionBusy(true);
    try {
      const { campaign: updated, message } = await api.cancelMailCampaign(
        eventId,
        cancelConfirm.id
      );
      setCancelConfirm(null);
      setSelectedCampaign(updated);
      toast(message || "Campaign cancelled", "info");
      await Promise.all([
        loadProgress(updated.id),
        loadCampaigns(listPage),
        loadRecipients(updated.id, recPage),
      ]);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to cancel campaign", "error");
    } finally {
      setActionBusy(false);
    }
  };

  // Monitor derived metrics from GET /progress (with graceful fallback to selectedCampaign)
  const counts = progress?.counts ?? {
    totalRecipients:
      selectedCampaign?.totalSelected ??
      (selectedCampaign
        ? selectedCampaign.totalAccepted +
          selectedCampaign.totalPending +
          selectedCampaign.totalFailed +
          selectedCampaign.totalUnknown +
          selectedCampaign.totalSkipped
        : 0),
    pending: selectedCampaign?.totalPending ?? 0,
    processing: 0,
    acceptedBySmtp: selectedCampaign?.totalAccepted ?? 0,
    failed: selectedCampaign?.totalFailed ?? 0,
    skipped: selectedCampaign?.totalSkipped ?? 0,
    unknown: selectedCampaign?.totalUnknown ?? 0,
  };

  const eligibleTotal = Math.max(
    0,
    counts.acceptedBySmtp + counts.pending + counts.processing + counts.failed + counts.unknown
  );
  const completedCount = counts.acceptedBySmtp + counts.failed + counts.unknown;
  const pct =
    eligibleTotal > 0 ? Math.min(100, Math.round((completedCount / eligibleTotal) * 100)) : 0;

  const totalBarDenom = Math.max(
    1,
    counts.totalRecipients,
    completedCount + counts.pending + counts.processing + counts.skipped
  );
  const acceptedBarPct = Math.min(100, (counts.acceptedBySmtp / totalBarDenom) * 100);
  const processingBarPct = Math.min(100, (counts.processing / totalBarDenom) * 100);
  const unknownBarPct = Math.min(100, (counts.unknown / totalBarDenom) * 100);
  const failedBarPct = Math.min(100, (counts.failed / totalBarDenom) * 100);
  const skippedBarPct = Math.min(100, (counts.skipped / totalBarDenom) * 100);

  const monitorQuota = progress?.quota ?? selectedCampaign?.quota;
  const monitorPauseReason = progress?.pauseReason ?? selectedCampaign?.pauseReason;
  const monitorStoppedReason = progress?.stoppedReason ?? selectedCampaign?.stoppedReason;
  const outbox = progress?.outbox;

  const jumpToUnknownRecipients = () => {
    setRecStatus("UNKNOWN");
    setRecPage(1);
    recipientsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const canRetryFailed =
    activeStatus === "PAUSED" ||
    activeStatus === "PAUSED_DAILY_LIMIT" ||
    activeStatus === "COMPLETED" ||
    activeStatus === "FAILED";

  return (
    <div className="space-y-5">
      {/* Campaigns Toolbar */}
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <select
            className="input !w-auto"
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
            className="btn"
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
            className="btn btn-primary"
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
                        {c.status === "SENDING" && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9ef587]" />
                        )}
                      </div>
                      <div className="truncate text-sm text-zinc-400">{c.subject}</div>
                    </div>

                    <div className="flex items-center gap-5 text-sm">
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
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-lg font-bold text-white">{selectedCampaign.name}</h3>
                <Badge value={activeStatus ?? selectedCampaign.status} />
                {detailLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />}
              </div>
              <p className="text-sm text-zinc-400">{selectedCampaign.subject}</p>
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

              {(activeStatus === "DRAFT" || activeStatus === "READY") && (
                <>
                  <button
                    type="button"
                    className="btn py-1.5 px-3 text-xs"
                    disabled={actionBusy || editLoading}
                    onClick={() => void handleEditClick(selectedCampaign)}
                  >
                    {editLoading ? "Loading..." : "Edit"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary py-1.5 px-3.5 text-xs"
                    disabled={actionBusy}
                    onClick={() => void handleStart(selectedCampaign)}
                  >
                    Start &amp; Send
                  </button>
                </>
              )}

              {activeStatus === "READY" && (
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs"
                  disabled={actionBusy}
                  onClick={() => void handlePause(selectedCampaign)}
                >
                  Pause
                </button>
              )}

              {activeStatus === "SENDING" && (
                <>
                  <button
                    type="button"
                    className="btn py-1.5 px-3 text-xs"
                    disabled={actionBusy || fallbackBusy}
                    title="Optional manual fallback: process a single batch now"
                    onClick={() => void handleManualProcessFallback(selectedCampaign)}
                  >
                    {fallbackBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      "Run Batch Fallback"
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn py-1.5 px-3 text-xs"
                    disabled={actionBusy}
                    onClick={() => void handlePause(selectedCampaign)}
                  >
                    Pause
                  </button>
                </>
              )}

              {(activeStatus === "PAUSED" ||
                activeStatus === "PAUSED_DAILY_LIMIT" ||
                activeStatus === "FAILED") && (
                <button
                  type="button"
                  className="btn btn-primary py-1.5 px-3.5 text-xs"
                  disabled={actionBusy}
                  onClick={() => void handleOpenResume(selectedCampaign)}
                >
                  Resume
                </button>
              )}

              {canRetryFailed && counts.failed > 0 && (
                <div className="inline-flex items-center">
                  <button
                    type="button"
                    className="btn rounded-r-none border-r-0 py-1.5 px-3 text-xs"
                    disabled={actionBusy}
                    title="Re-queues temporary/auth FAILED recipients with autoStart=true"
                    onClick={() =>
                      void executeRetry(selectedCampaign, {
                        includePermanent: false,
                        autoStart: true,
                      })
                    }
                  >
                    Retry Failed ({counts.failed})
                  </button>
                  <button
                    type="button"
                    className="btn rounded-l-none py-1.5 px-2 text-xs text-zinc-300"
                    disabled={actionBusy}
                    title="Advanced retry options (permanent 5xx bounces / autoStart)"
                    onClick={() => {
                      setRetryIncludePermanent(false);
                      setRetryAutoStart(true);
                      setRetryModalCampaign(selectedCampaign);
                    }}
                  >
                    Options
                  </button>
                </div>
              )}

              {(activeStatus === "SENDING" ||
                activeStatus === "PAUSED" ||
                activeStatus === "FAILED" ||
                counts.processing > 0) && (
                <button
                  type="button"
                  className="btn py-1.5 px-3 text-xs text-zinc-300"
                  disabled={actionBusy || reconciling}
                  title="Recover stale processing leases or locks for this campaign"
                  onClick={() => void handleReconcile(selectedCampaign)}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  {reconciling ? "Reconciling..." : "Reconcile"}
                </button>
              )}

              {activeStatus !== "COMPLETED" && activeStatus !== "CANCELLED" && (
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

          {/* Background Sending Banner */}
          {activeStatus === "SENDING" && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-[#b5f9a3]">
              <div className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9ef587]" />
                <span>Sending in the background. You can leave this page.</span>
              </div>
            </div>
          )}

          {/* Outbox Health Warning */}
          {outbox && (outbox.pending > 0 || outbox.failed > 0) && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Some emails need another delivery attempt:{" "}
                  <strong className="text-white">{outbox.pending}</strong> pending,{" "}
                  <strong className="text-rose-200">{outbox.failed}</strong> failed.
                </span>
              </div>
              <button
                type="button"
                className="btn border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25"
                disabled={dispatchingOutbox}
                onClick={() => void handleRetryOutboxDispatch()}
              >
                <RefreshCw className={`h-3 w-3 ${dispatchingOutbox ? "animate-spin" : ""}`} />
                {dispatchingOutbox ? "Dispatching..." : "Retry Dispatch"}
              </button>
            </div>
          )}

          {/* Unknown Recipients Warning Banner */}
          {counts.unknown > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  <strong className="text-white">{counts.unknown}</strong> recipient
                  {counts.unknown === 1 ? " has" : "s have"} an uncertain delivery status. Check
                  these recipients before retrying.
                </span>
              </div>
              <button
                type="button"
                className="btn border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25"
                onClick={jumpToUnknownRecipients}
              >
                Review recipients
              </button>
            </div>
          )}

          {/* Pause / Stop Reason Banners */}
          {(monitorPauseReason ||
            monitorStoppedReason ||
            activeStatus === "PAUSED") &&
            activeStatus !== "PAUSED_DAILY_LIMIT" && (
              <div
                role="alert"
                className={`rounded-xl border px-4 py-3 text-sm ${
                  activeStatus === "FAILED" || monitorPauseReason || monitorStoppedReason
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                    : "border-amber-400/25 bg-amber-500/10 text-amber-200"
                }`}
              >
                <div className="font-semibold">
                  {activeStatus === "PAUSED"
                    ? "Campaign Paused"
                    : activeStatus === "FAILED"
                    ? "Campaign Failed"
                    : "Processing Notice"}
                </div>
                <div className="mt-0.5">
                  {monitorPauseReason ||
                    monitorStoppedReason ||
                    "Paused by admin. Click Resume to continue sending."}
                </div>
              </div>
            )}

          {activeStatus === "PAUSED_DAILY_LIMIT" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              <span>
                {monitorPauseReason ||
                  "Daily sending limit reached. Resume manually when today's quota is available."}
              </span>
              {monitorQuota?.nextResetAt && (
                <span className="font-mono text-amber-100">
                  Reset: {fmtTimeIST(monitorQuota.nextResetAt)}
                </span>
              )}
            </div>
          )}

          {/* Campaign delivery progress */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-medium text-zinc-200">Delivery progress</span>
                <span className="text-sm text-zinc-400 tabular-nums">
                  {completedCount} of {eligibleTotal} recipients processed
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-base font-semibold text-white tabular-nums">{pct}%</span>
              </div>
            </div>

            <div
              className="relative flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/[0.06] p-[1px] gap-[2px]"
              role="progressbar"
              aria-label="Campaign delivery progress"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              {counts.acceptedBySmtp > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4ade80] to-[#9ef587] transition-all duration-500 ease-out"
                  style={{ width: `${acceptedBarPct}%`, minWidth: "6px" }}
                  title={`Accepted by SMTP: ${counts.acceptedBySmtp}`}
                />
              )}
              {counts.processing > 0 && (
                <div
                  className="h-full rounded-full bg-sky-400 transition-all duration-500 ease-out"
                  style={{ width: `${processingBarPct}%`, minWidth: "6px" }}
                  title={`Processing: ${counts.processing}`}
                />
              )}
              {counts.unknown > 0 && (
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-500 ease-out"
                  style={{ width: `${unknownBarPct}%`, minWidth: "6px" }}
                  title={`Unknown: ${counts.unknown}`}
                />
              )}
              {counts.failed > 0 && (
                <div
                  className="h-full rounded-full bg-rose-400 transition-all duration-500 ease-out"
                  style={{ width: `${failedBarPct}%`, minWidth: "6px" }}
                  title={`Failed: ${counts.failed}`}
                />
              )}
              {counts.skipped > 0 && (
                <div
                  className="h-full rounded-full bg-zinc-500/45 transition-all duration-500 ease-out"
                  style={{ width: `${skippedBarPct}%`, minWidth: "6px" }}
                  title={`Skipped: ${counts.skipped}`}
                />
              )}
              {activeStatus === "SENDING" && (
                <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-tmi-progress" />
              )}
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-white/[0.08] pt-3 text-sm">
              <span className="text-zinc-300">
                Sent <strong className="ml-1 text-emerald-200 tabular-nums">{counts.acceptedBySmtp}</strong>
              </span>
              <span className="text-zinc-300">
                In progress <strong className="ml-1 text-sky-200 tabular-nums">{counts.pending + counts.processing}</strong>
              </span>
              <span className="text-zinc-300">
                Needs attention <strong className="ml-1 text-amber-200 tabular-nums">{counts.failed + counts.unknown}</strong>
              </span>
            </div>
          </div>

          {/* Recipients Delivery Log */}
          <div ref={recipientsSectionRef} className="space-y-3 border-t border-white/[0.08] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="text-sm font-semibold text-white">Recipients ({recTotal})</h4>
                {(counts.failed > 0 || counts.unknown > 0) && (
                  <p className="text-sm text-zinc-400">
                    Check uncertain deliveries before retrying recipients.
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
                    className="input !w-52"
                    placeholder="Search name, email or ID"
                    value={recSearchDraft}
                    onChange={(e) => setRecSearchDraft(e.target.value)}
                  />
                  <button type="submit" className="btn">
                    Search
                  </button>
                </form>

                <select
                  className="input !w-auto"
                  aria-label="Filter recipients by status"
                  value={recStatus}
                  onChange={(e) => {
                    setRecStatus(e.target.value as MailRecipientStatus | "");
                    setRecPage(1);
                  }}
                >
                  {RECIPIENT_STATUS_OPTIONS.map((option) => (
                    <option key={option.value || "all"} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                {(recStatus !== "" || recSearchApplied !== "") && (
                  <button
                    type="button"
                    className="btn text-zinc-300"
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
                  className="btn"
                  disabled={recLoading}
                  onClick={() => void loadRecipients(selectedCampaign.id, recPage)}
                >
                  {recLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>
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
                        <div className="text-sm text-zinc-400">{r.recipientEmail || "—"}</div>
                      </div>
                    ),
                  },
                  {
                    header: "Status",
                    cell: (r) => (
                      <Badge value={r.status === "SENT" ? "Sent" : r.status} />
                    ),
                  },
                  {
                    header: "Last update",
                    cell: (r) => {
                      if (r.status === "SENT" || r.sentAt) {
                        return (
                          <span className="text-sm text-zinc-300">
                            {r.sentAt ? fmtTimeIST(r.sentAt) : "Sent"}
                          </span>
                        );
                      }
                      if (r.status === "UNKNOWN" || r.failureType === "UNKNOWN") {
                        return <span className="text-sm text-amber-200">Needs review</span>;
                      }
                      if (r.status === "FAILED") {
                        return <span className="text-sm text-rose-200">Check delivery details</span>;
                      }
                      if (r.lastAttemptAt) {
                        return (
                          <span className="text-sm text-zinc-400">{fmtTimeIST(r.lastAttemptAt)}</span>
                        );
                      }
                      return <span className="text-sm text-zinc-500">—</span>;
                    },
                  },
                  {
                    header: "Actions",
                    cell: (r) => (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectingRecipient(r)}
                          className={`btn ${
                            r.status === "UNKNOWN"
                              ? "border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25"
                              : "text-zinc-300"
                          }`}
                        >
                          {r.status === "UNKNOWN" ? "Review" : "Details"}
                        </button>
                        {r.status === "FAILED" && canRetryFailed && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void executeRetry(selectedCampaign, {
                                recipientIds: [r.id],
                                includePermanent: r.failureType === "PERMANENT",
                                autoStart: true,
                              })
                            }
                            className="btn"
                            title="Retry this recipient"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    ),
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

      {/* UNKNOWN / RECIPIENT INSPECTION & RESOLUTION DRAWER */}
      <UnknownRecipientDrawer
        eventId={eventId}
        campaignId={selectedCampaign?.id ?? ""}
        recipient={inspectingRecipient}
        onClose={() => setInspectingRecipient(null)}
        onResolved={(res) => {
          if (res.quota) onQuotaChanged(res.quota);
          if (res.campaign) {
            setSelectedCampaign((prev) =>
              prev && prev.id === res.campaign!.id ? { ...prev, ...res.campaign } : prev
            );
            setCampaigns((prev) =>
              prev.map((c) => (c.id === res.campaign!.id ? { ...c, ...res.campaign } : c))
            );
          }
          const targetId = res.campaign?.id ?? selectedCampaignId;
          if (targetId) {
            void loadProgress(targetId);
            void loadSelectedDetail(targetId);
            void loadRecipients(targetId, recPage);
            void loadCampaigns(listPage);
          }
        }}
        onRefreshProgress={() => {
          if (selectedCampaignId) {
            void loadProgress(selectedCampaignId);
            void loadCampaigns(listPage);
          }
        }}
        toast={toast}
      />

      {/* RETRY FAILED OPTIONS MODAL */}
      {retryModalCampaign && (
        <Modal
          title="Retry Failed Recipients"
          onClose={() => {
            if (!actionBusy) setRetryModalCampaign(null);
          }}
        >
          <div className="space-y-4 text-xs">
            <p className="text-sm text-zinc-300">
              Configure how failed recipients in{" "}
              <strong className="text-white">{retryModalCampaign.name}</strong> should be re-queued.
            </p>

            <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 accent-[#9ef587]"
                checked={retryAutoStart}
                onChange={(e) => setRetryAutoStart(e.target.checked)}
              />
              <div>
                <div className="font-medium text-white">Start sending immediately (autoStart)</div>
                <div className="mt-0.5 text-zinc-400">
                  Uncheck to move the campaign to READY first without starting immediately.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 accent-[#9ef587]"
                checked={retryIncludePermanent}
                onChange={(e) => setRetryIncludePermanent(e.target.checked)}
              />
              <div>
                <div className="font-medium text-amber-100">
                  Include permanent 5xx bounces (includePermanent)
                </div>
                <div className="mt-0.5 text-amber-200/80">
                  By default only temporary and auth failures are retried. Enable this only if
                  recipient addresses or domain rules were fixed.
                </div>
              </div>
            </label>

            <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={actionBusy}
                onClick={() => setRetryModalCampaign(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={actionBusy}
                onClick={() =>
                  void executeRetry(retryModalCampaign, {
                    includePermanent: retryIncludePermanent,
                    autoStart: retryAutoStart,
                  })
                }
              >
                {actionBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Retrying...
                  </>
                ) : retryAutoStart ? (
                  "Retry & Start"
                ) : (
                  "Queue to READY"
                )}
              </button>
            </div>
          </div>
        </Modal>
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
                    ? fmtTimeIST(resumePrompt.quota.nextResetAt)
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
                  {templatePreviewCampaign.codeFormat} · {fmtTimeIST(templatePreviewCampaign.createdAt)}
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
