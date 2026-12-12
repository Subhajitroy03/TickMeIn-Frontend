"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import EventSelectorBar from "@/components/EventSelectorBar";
import MailCampaignsPanel from "@/components/mail/MailCampaignsPanel";
import MailComposerPanel from "@/components/mail/MailComposerPanel";
import { BrandLoader } from "@/components/ui";
import * as api from "@/lib/api";
import { fmtTime } from "@/lib/format";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import type { MailCampaign, MailQuotaStatus, MailReadinessResponse } from "@/lib/types";

type MailTab = "campaigns" | "compose";

export default function MailPage() {
  const {
    admin,
    events,
    eventLoading,
    selectedEventId,
    selectedEvent,
    toast,
  } = useApp();

  const canMail = hasPermission(admin, "attendees:mail");
  const canViewAttendees = hasPermission(admin, "attendees:view");
  const canAccessEventsSection = hasAnyPermission(admin, [
    "events:view",
    "events:create",
    "events:update",
    "events:manage",
  ]);

  const [activeTab, setActiveTab] = useState<MailTab>("campaigns");
  const [readiness, setReadiness] = useState<MailReadinessResponse | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [readinessError, setReadinessError] = useState<string | null>(null);
  const [pendingStart, setPendingStart] = useState<{
    campaign: MailCampaign;
    startImmediately: boolean;
  } | null>(null);

  const loadReadiness = useCallback(async () => {
    if (!selectedEventId || !canMail) {
      setReadiness(null);
      return;
    }
    setReadinessLoading(true);
    setReadinessError(null);
    try {
      const data = await api.getMailReadiness(selectedEventId);
      setReadiness(data);
    } catch (err: unknown) {
      setReadinessError(
        err instanceof Error ? err.message : "Failed to check mail readiness"
      );
    } finally {
      setReadinessLoading(false);
    }
  }, [selectedEventId, canMail]);

  useEffect(() => {
    setPendingStart(null);
    void loadReadiness();
  }, [loadReadiness]);

  const handleQuotaUpdate = useCallback(
    (nextQuota?: MailQuotaStatus) => {
      if (nextQuota) {
        setReadiness((prev) => (prev ? { ...prev, quota: nextQuota } : prev));
        return;
      }
      void loadReadiness();
    },
    [loadReadiness]
  );

  if (!canMail) {
    return (
      <AccessDenied
        sectionName="Mail Campaigns"
        message="Accessing bulk email campaigns requires the attendees:mail permission."
      />
    );
  }

  const quota = readiness?.quota;
  const dailyLimit = Math.max(1, quota?.dailyLimit ?? 500);
  const usedToday = quota?.usedToday ?? 0;
  const quotaPct = quota
    ? Math.min(100, Math.round((usedToday / dailyLimit) * 100))
    : 0;
  const campaignToday = quota?.campaignAcceptedToday ?? quota?.acceptedToday ?? 0;
  const testToday = quota?.testAcceptedToday ?? 0;
  const heldToday = (quota?.reservedToday ?? 0) + (quota?.unknownToday ?? 0);
  const pctFor = (n: number) => Math.min(100, (n / dailyLimit) * 100);
  const campaignQuotaPct = pctFor(campaignToday);
  const testQuotaPct = pctFor(testToday);
  const heldQuotaPct = pctFor(heldToday);

  return (
    <div className="space-y-5">
      <EventSelectorBar schemaVersion={null} />

      {!selectedEventId ? (
        eventLoading ? (
          <div className="card p-10">
            <BrandLoader compact label="Loading events..." />
          </div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-8">
            <div>
              <h2 className="text-lg font-semibold text-white">No Event Selected</h2>
              <p className="mt-1 text-xs text-zinc-400">
                {events.length === 0
                  ? "Create an event first before sending attendee emails."
                  : "Select an event above to manage email campaigns."}
              </p>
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
          {/* Compact Readiness & Daily Quota Strip */}
          {readinessLoading && !readiness ? (
            <div className="card p-5">
              <BrandLoader compact label="Checking mail readiness..." />
            </div>
          ) : readinessError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
              <span>{readinessError}</span>
              <button
                type="button"
                className="btn py-1.5 px-3 text-xs"
                onClick={() => void loadReadiness()}
              >
                Retry
              </button>
            </div>
          ) : readiness ? (
            <div className="space-y-3" data-tour="mail-readiness">
              <div className="grid gap-3.5 sm:grid-cols-3">
                {/* Daily Quota */}
                <div className="card flex flex-col justify-between p-4 space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Daily Quota ({quota?.quotaDate})</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          (quota?.remainingToday ?? 0) === 0
                            ? "text-rose-300"
                            : (quota?.remainingToday ?? 0) <= 50
                            ? "text-amber-300"
                            : "text-[#9ef587]"
                        }`}
                      >
                        {quota?.remainingToday ?? 0} left ({Math.max(0, 100 - quotaPct)}%)
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xl font-bold text-white tabular-nums">
                        {usedToday} / {quota?.dailyLimit ?? 500}
                      </span>
                      {quota?.nextResetAt && (
                        <span className="text-[11px] text-zinc-500">
                          Resets {fmtTime(quota.nextResetAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div
                      className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/[0.05] p-[1px] gap-[1px]"
                      role="progressbar"
                      aria-valuenow={usedToday}
                      aria-valuemin={0}
                      aria-valuemax={quota?.dailyLimit ?? 500}
                    >
                      {campaignToday > 0 && (
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#4ade80] to-[#9ef587] transition-all duration-500 ease-out"
                          style={{ width: `${campaignQuotaPct}%`, minWidth: "8px" }}
                          title={`Campaigns: ${campaignToday}`}
                        />
                      )}
                      {testToday > 0 && (
                        <div
                          className="h-full rounded-full bg-sky-400 transition-all duration-500 ease-out"
                          style={{ width: `${testQuotaPct}%`, minWidth: "6px" }}
                          title={`Tests: ${testToday}`}
                        />
                      )}
                      {heldToday > 0 && (
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all duration-500 ease-out"
                          style={{ width: `${heldQuotaPct}%`, minWidth: "6px" }}
                          title={`Reserved/Unknown: ${heldToday}`}
                        />
                      )}
                    </div>
                    {quota && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 tabular-nums">
                        <span>
                          Campaigns {campaignToday} · Tests {testToday}
                        </span>
                        {heldToday > 0 && (
                          <span className="text-amber-300/80">
                            {quota.reservedToday > 0 ? `Reserved ${quota.reservedToday}` : ""}
                            {quota.reservedToday > 0 && quota.unknownToday > 0 ? " · " : ""}
                            {quota.unknownToday > 0 ? `Unknown ${quota.unknownToday}` : ""}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Eligible Recipients */}
                <div className="card flex flex-col justify-between p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-zinc-400">Eligible Recipients</div>
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-white tabular-nums">
                          {readiness.summary.eligibleCount}
                        </span>
                        {readiness.summary.excludedCount > 0 && (
                          <span className="text-xs text-amber-300 tabular-nums">
                            {readiness.summary.excludedCount} excluded
                          </span>
                        )}
                      </div>
                    </div>
                    {canViewAttendees && (
                      <Link href="/attendees" className="btn py-1.5 px-3 text-xs">
                        Manage
                      </Link>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-500 tabular-nums">
                    {readiness.summary.totalSelected} active attendees selected by default
                  </div>
                </div>

                {/* SMTP Status */}
                <div className="card flex flex-col justify-between p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-zinc-400">SMTP Status</div>
                      <div className="mt-2 flex items-center gap-2 text-sm font-semibold">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            readiness.smtpConfigured
                              ? "bg-[#9ef587] shadow-[0_0_8px_rgba(158,245,135,0.6)]"
                              : "bg-amber-400"
                          }`}
                        />
                        <span className={readiness.smtpConfigured ? "text-white" : "text-amber-200"}>
                          {readiness.smtpConfigured ? "Connected" : "Not Configured"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn py-1.5 px-3 text-xs"
                      disabled={readinessLoading}
                      onClick={() => void loadReadiness()}
                    >
                      {readinessLoading ? "Checking..." : "Refresh"}
                    </button>
                  </div>
                  <div className="text-[11px] text-zinc-500 tabular-nums">
                    Rate limit: {quota?.rateLimitPerMinute ?? 60} emails/minute
                  </div>
                </div>
              </div>

              {!readiness.canSend && readiness.blockingMessage && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                  <span>{readiness.blockingMessage}</span>
                  <Link href="/attendees" className="btn py-1.5 px-3 text-xs">
                    Manage Attendees
                  </Link>
                </div>
              )}
            </div>
          ) : null}

          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Mail sections"
            data-tour="mail-tabs"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3"
          >
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "campaigns"}
                onClick={() => setActiveTab("campaigns")}
                className={`btn py-2 px-4 text-xs font-semibold transition-all ${
                  activeTab === "campaigns" ? "btn-primary" : "text-zinc-400 hover:text-white"
                }`}
              >
                Campaigns
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "compose"}
                onClick={() => setActiveTab("compose")}
                className={`btn py-2 px-4 text-xs font-semibold transition-all ${
                  activeTab === "compose" ? "btn-primary" : "text-zinc-400 hover:text-white"
                }`}
              >
                Compose Campaign
              </button>
            </div>

            {activeTab === "campaigns" && (
              <button
                type="button"
                className="btn btn-primary py-2 px-4 text-xs"
                onClick={() => setActiveTab("compose")}
              >
                + New Campaign
              </button>
            )}
          </div>

          {activeTab === "campaigns" ? (
            <MailCampaignsPanel
              eventId={selectedEventId}
              pendingStartCampaign={pendingStart}
              onClearPendingStart={() => setPendingStart(null)}
              onNewCampaignClick={() => setActiveTab("compose")}
              onQuotaChanged={handleQuotaUpdate}
              toast={toast}
            />
          ) : (
            <MailComposerPanel
              eventId={selectedEventId}
              eventName={selectedEvent?.eventName}
              eventDate={selectedEvent?.eventDate}
              defaultEmail={admin?.email}
              fallbackCodeFormat={selectedEvent?.codeFormat ?? "BARCODE"}
              canViewAttendees={canViewAttendees}
              readiness={readiness}
              onCampaignCreated={(campaign, startImmediately) => {
                setPendingStart({ campaign, startImmediately });
                setActiveTab("campaigns");
                void loadReadiness();
              }}
              onQuotaChanged={handleQuotaUpdate}
              toast={toast}
            />
          )}
        </>
      )}
    </div>
  );
}
