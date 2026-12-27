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
  const [editingCampaign, setEditingCampaign] = useState<MailCampaign | null>(null);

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
    setEditingCampaign(null);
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

  return (
    <div className="mail-page space-y-6 text-sm">
      <EventSelectorBar schemaVersion={null} />

      {!selectedEventId ? (
        eventLoading ? (
          <div className="card p-10">
            <BrandLoader compact label="Loading events..." />
          </div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-8">
            <div>
              <h2 className="text-xl font-semibold text-white">No event selected</h2>
              <p className="mt-1 text-sm text-zinc-400">
                {events.length === 0
                  ? "Create an event first before sending attendee emails."
                  : "Select an event above to manage email campaigns."}
              </p>
            </div>
            {canAccessEventsSection && events.length === 0 && (
              <Link href="/settings" className="btn btn-primary">
                Go to Events
              </Link>
            )}
          </div>
        )
      ) : (
        <>
          {/* Mail readiness */}
          {readinessLoading && !readiness ? (
            <div className="card p-5">
              <BrandLoader compact label="Checking mail readiness..." />
            </div>
          ) : readinessError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
              <span>{readinessError}</span>
              <button
                type="button"
                className="btn py-1.5 px-3"
                onClick={() => void loadReadiness()}
              >
                Retry
              </button>
            </div>
          ) : readiness ? (
            <div className="space-y-3" data-tour="mail-readiness">
              <div className="grid gap-4 lg:grid-cols-3">
                {/* Daily Quota */}
                <div className="card space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-zinc-300">Daily email quota</p>
                      <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                        {usedToday} <span className="text-zinc-500">/</span> {dailyLimit}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-sm font-medium text-emerald-200">
                      {quota?.remainingToday ?? 0} remaining
                    </span>
                  </div>
                  <div
                    className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
                    role="progressbar"
                    aria-label="Daily email quota used"
                    aria-valuenow={usedToday}
                    aria-valuemin={0}
                    aria-valuemax={dailyLimit}
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#4ade80] to-[#9ef587] transition-all duration-500 ease-out"
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                </div>

                {/* Eligible Recipients */}
                <div className="card flex items-center justify-between gap-4 p-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-300">Eligible recipients</p>
                    <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                      {readiness.summary.eligibleCount}
                    </p>
                    {readiness.summary.excludedCount > 0 && (
                      <p className="mt-1 text-sm text-amber-200">
                        {readiness.summary.excludedCount} excluded
                      </p>
                    )}
                  </div>
                  {canViewAttendees && (
                    <Link href="/attendees" className="btn">
                      Manage
                    </Link>
                  )}
                </div>

                {/* Mail Configuration */}
                <div className="card flex items-center justify-between gap-4 p-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-300">Email service</p>
                    <div className="mt-2 flex items-center gap-2 text-base font-semibold">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          readiness.smtpConfigured
                            ? "bg-[#9ef587] shadow-[0_0_8px_rgba(158,245,135,0.6)]"
                            : "bg-amber-400"
                        }`}
                      />
                      <span className={readiness.smtpConfigured ? "text-emerald-200" : "text-amber-200"}>
                        {readiness.smtpConfigured ? "Configured" : "Not configured"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={readinessLoading}
                    onClick={() => void loadReadiness()}
                  >
                    {readinessLoading ? "Checking..." : "Refresh"}
                  </button>
                </div>
              </div>

              {!readiness.canSend && readiness.blockingMessage && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                  <span>{readiness.blockingMessage}</span>
                  <Link href="/attendees" className="btn">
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
                className={`btn py-2 px-4 text-sm font-semibold transition-all ${
                  activeTab === "campaigns" ? "btn-primary" : "text-zinc-400 hover:text-white"
                }`}
              >
                Campaigns
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "compose"}
                onClick={() => {
                  setEditingCampaign(null);
                  setActiveTab("compose");
                }}
                className={`btn py-2 px-4 text-sm font-semibold transition-all ${
                  activeTab === "compose" ? "btn-primary" : "text-zinc-400 hover:text-white"
                }`}
              >
                {editingCampaign ? "Edit Campaign" : "Compose Campaign"}
              </button>
            </div>

          </div>

          {activeTab === "campaigns" ? (
            <MailCampaignsPanel
              key={selectedEventId}
              eventId={selectedEventId}
              pendingStartCampaign={
                pendingStart?.campaign.eventId === selectedEventId
                  ? pendingStart
                  : null
              }
              onClearPendingStart={() => setPendingStart(null)}
              onNewCampaignClick={() => {
                setEditingCampaign(null);
                setActiveTab("compose");
              }}
              onEditCampaign={(campaign) => {
                setEditingCampaign(campaign);
                setActiveTab("compose");
              }}
              onQuotaChanged={handleQuotaUpdate}
              toast={toast}
            />
          ) : (
            <MailComposerPanel
              key={`${selectedEventId}:${
                editingCampaign?.eventId === selectedEventId
                  ? editingCampaign.id
                  : "new"
              }`}
              eventId={selectedEventId}
              eventName={selectedEvent?.eventName}
              eventDate={selectedEvent?.eventDate}
              defaultEmail={admin?.email}
              fallbackCodeFormat={selectedEvent?.codeFormat ?? "BARCODE"}
              canViewAttendees={canViewAttendees}
              readiness={readiness}
              editingCampaign={
                editingCampaign?.eventId === selectedEventId
                  ? editingCampaign
                  : null
              }
              onCampaignCreated={(campaign, startImmediately) => {
                setEditingCampaign(null);
                setPendingStart({ campaign, startImmediately });
                setActiveTab("campaigns");
                void loadReadiness();
              }}
              onCampaignUpdated={(campaign, startImmediately) => {
                setEditingCampaign(null);
                setPendingStart({ campaign, startImmediately });
                setActiveTab("campaigns");
                void loadReadiness();
              }}
              onCancelEdit={() => {
                setEditingCampaign(null);
                setActiveTab("campaigns");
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
