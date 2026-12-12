"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import EventSelectorBar from "@/components/EventSelectorBar";
import AttendeeConfigTab from "@/components/attendees/AttendeeConfigTab";
import AttendeeFieldsTab from "@/components/attendees/AttendeeFieldsTab";
import AttendeesListTab from "@/components/attendees/AttendeesListTab";
import EventAuditTab from "@/components/attendees/EventAuditTab";
import { BrandLoader } from "@/components/ui";
import * as api from "@/lib/api";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import type { AttendeeFieldDefinition, EventAttendeeConfig } from "@/lib/types";

type AttendeeTabId = "attendees" | "fields" | "config" | "audit";

export default function AttendeesPage() {
  const {
    admin,
    events,
    eventLoading,
    selectedEventId,
    selectedEvent,
    refreshEvents,
    refreshTotalAttendees,
    toast,
  } = useApp();

  const canView = hasPermission(admin, "attendees:view");
  const canCreate = hasPermission(admin, "attendees:create");
  const canUpdate = hasPermission(admin, "attendees:update");
  const canRestore = hasPermission(admin, "attendees:restore");
  const canDelete = hasPermission(admin, "attendees:delete");
  const canConfigure = hasPermission(admin, "attendees:configure");
  const canManageFields = hasPermission(admin, "attendees:manage_fields");
  const canImport = hasPermission(admin, "attendees:import");
  const canExport = hasPermission(admin, "attendees:export");

  const canAccessEventsSection = hasAnyPermission(admin, [
    "events:view",
    "events:create",
    "events:update",
    "events:manage",
  ]);

  const availableTabs = useMemo(() => {
    const tabs: { id: AttendeeTabId; label: string }[] = [];
    if (canView || canCreate || canExport) {
      tabs.push({ id: "attendees", label: "Attendees" });
    }
    if (canManageFields || canView) {
      tabs.push({ id: "fields", label: "Dynamic Fields" });
    }
    if (canConfigure || canView) {
      tabs.push({ id: "config", label: "Configuration" });
    }
    if (canView) {
      tabs.push({ id: "audit", label: "Audit History" });
    }
    return tabs;
  }, [canView, canCreate, canExport, canManageFields, canConfigure]);

  const [activeTab, setActiveTab] = useState<AttendeeTabId>(
    () => availableTabs[0]?.id ?? "attendees"
  );

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  // Event-scoped schema (config + fields)
  const [config, setConfig] = useState<EventAttendeeConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [activeFields, setActiveFields] = useState<AttendeeFieldDefinition[]>([]);
  const [allFields, setAllFields] = useState<AttendeeFieldDefinition[]>([]);

  const loadSchema = useCallback(async () => {
    if (!selectedEventId || !canView) {
      setConfig(null);
      setActiveFields([]);
      setAllFields([]);
      return;
    }
    setConfigLoading(true);
    try {
      const [cfgRes, activeFieldsRes] = await Promise.all([
        api.getEventAttendeeConfig(selectedEventId),
        api.listAttendeeFields(selectedEventId, false),
      ]);
      setConfig(cfgRes);
      setActiveFields(activeFieldsRes);
      setAllFields(activeFieldsRes);

      // Load archived fields opportunistically for profile history display
      api
        .listAttendeeFields(selectedEventId, true)
        .then((all) => setAllFields(all))
        .catch(() => {
          // Keep activeFields as fallback
        });
    } catch {
      // Child tabs handle explicit error/permission states cleanly
    } finally {
      setConfigLoading(false);
    }
  }, [selectedEventId, canView]);

  useEffect(() => {
    void loadSchema();
  }, [loadSchema]);

  if (availableTabs.length === 0) {
    return (
      <AccessDenied
        sectionName="Attendees"
        message="You do not have permission to access attendee management or configuration."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Selected Event Selector Bar */}
      <EventSelectorBar schemaVersion={config?.attendeeSchemaVersion ?? null} />

      {!selectedEventId ? (
        eventLoading ? (
          <div className="card p-10">
            <BrandLoader compact label="Loading events..." />
          </div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-8">
            <div className="flex items-center gap-3">
              <CalendarPlus className="h-6 w-6 text-[#9ef587]" />
              <div>
                <h2 className="text-lg font-semibold text-white">No Event Selected</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {events.length === 0
                    ? "Create an event first before configuring attendee fields or registering attendees."
                    : "Select an event above to manage its attendee configuration, fields, and directory."}
                </p>
              </div>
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
          {/* Section Tab Switcher */}
          <div
            role="tablist"
            aria-label="Attendee management sections"
            data-tour="attendee-tabs"
            className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3"
          >
            {availableTabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`btn py-2 px-4 text-xs font-semibold transition-all ${
                    isSelected ? "btn-primary" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === "attendees" && (
            <AttendeesListTab
              eventId={selectedEventId}
              activeFields={activeFields}
              allFields={allFields}
              events={events}
              codeFormat={config?.codeFormat ?? selectedEvent?.codeFormat ?? "BARCODE"}
              canView={canView}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canRestore={canRestore}
              canDelete={canDelete}
              canImport={canImport}
              canExport={canExport}
              onTotalChange={() => void refreshTotalAttendees(selectedEventId)}
              toast={toast}
            />
          )}

          {activeTab === "fields" && (
            <AttendeeFieldsTab
              eventId={selectedEventId}
              canView={canView}
              canManageFields={canManageFields}
              onSchemaChanged={loadSchema}
              toast={toast}
            />
          )}

          {activeTab === "config" && (
            <AttendeeConfigTab
              eventId={selectedEventId}
              config={config}
              loading={configLoading}
              canView={canView}
              canConfigure={canConfigure}
              onConfigUpdated={(updated) => {
                setConfig(updated);
                void refreshEvents();
              }}
              toast={toast}
            />
          )}

          {activeTab === "audit" && <EventAuditTab eventId={selectedEventId} />}
        </>
      )}
    </div>
  );
}
