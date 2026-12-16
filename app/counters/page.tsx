"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, BrandLoader, Detail, Modal, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import type {
  ApiCounter,
  CounterActivityResponse,
  CreateCounterInput,
  UpdateCounterInput,
} from "@/lib/types";
import * as api from "@/lib/api";

export default function CountersPage() {
  const {
    admin,
    events,
    event: activeEvent,
    selectedEventId,
    counters,
    counterSummary,
    counterPagination,
    countersLoading,
    countersError,
    countersForbidden,
    fetchCounters,
    createCounter,
    updateCounter,
    setCounterStatus,
    resetCounterPassword,
  } = useApp();

  const canView = hasPermission(admin, "counters:view");
  const canCreate = hasPermission(admin, "counters:create");
  const canUpdate = hasPermission(admin, "counters:update");
  const canManage = hasPermission(admin, "counters:manage");
  const canViewEvents = hasPermission(admin, "events:view");
  const eventNameById = new Map(events.map((ev) => [ev.id, ev.eventName]));
  const resolveEventLabel = (item: {
    eventId?: string | null;
    eventName?: string | null;
    event?: { id: string; eventName?: string; name?: string } | null;
  }): string => {
    return (
      item.event?.eventName ||
      item.event?.name ||
      item.eventName ||
      (item.eventId ? eventNameById.get(item.eventId) : undefined) ||
      item.eventId ||
      "Unassigned"
    );
  };

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [enabledFilter, setEnabledFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const getCounterEventKey = (item: {
    eventId?: string | null;
    event?: { id: string } | null;
  }): string => item.event?.id || item.eventId || "";

  const eventOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const ev of events) {
      seen.set(
        ev.id,
        `${ev.eventName}${ev.status === "ACTIVE" ? " (Active)" : ""}`
      );
    }
    let hasUnassigned = false;
    for (const c of counters) {
      const key = getCounterEventKey(c);
      if (!key) {
        hasUnassigned = true;
      } else if (!seen.has(key)) {
        seen.set(key, resolveEventLabel(c));
      }
    }
    const list = Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
    if (hasUnassigned) {
      list.push({ id: "__unassigned__", label: "Unassigned" });
    }
    return list;
  }, [events, counters]);

  const filteredCounters = useMemo(() => {
    if (!eventFilter) return counters;
    if (eventFilter === "__unassigned__") {
      return counters.filter((c) => !getCounterEventKey(c));
    }
    return counters.filter((c) => getCounterEventKey(c) === eventFilter);
  }, [counters, eventFilter]);

  // Selected counter for Details & Activity Modal
  const [selectedCounter, setSelectedCounter] = useState<ApiCounter | null>(null);
  const [activityData, setActivityData] = useState<CounterActivityResponse | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityTab, setActivityTab] = useState<"overview" | "sessions" | "entries" | "attempts">("overview");

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateCounterInput>({
    counterId: "",
    deviceId: "",
    loginId: "",
    password: "",
    assignedOperator: "",
    eventId: "",
    isEnabled: true,
    allowMultipleSessions: false,
  });
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Modal State
  const [editingCounter, setEditingCounter] = useState<ApiCounter | null>(null);
  const [editForm, setEditForm] = useState<UpdateCounterInput>({});
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Reset Password Modal State
  const [resetCounter, setResetCounter] = useState<ApiCounter | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Toggling status per counter
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Load counters with filters
  const loadCounters = (targetPage = page) => {
    if (!canView) return;
    fetchCounters({
      page: eventFilter ? 1 : targetPage,
      pageSize: eventFilter ? 100 : pageSize,
      q: search.trim() || undefined,
      liveStatus: statusFilter || undefined,
      isEnabled: enabledFilter || undefined,
      sortBy: "counterId",
      sortOrder: "asc",
    });
  };

  useEffect(() => {
    loadCounters(page);
  }, [page, eventFilter, statusFilter, enabledFilter, canView]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadCounters(1);
  };

  // Open Details Modal and fetch activity
  const openDetails = async (counter: ApiCounter) => {
    setSelectedCounter(counter);
    setActivityTab("overview");
    setActivityData(null);
    setActivityLoading(true);
    try {
      const data = await api.getCounterActivity(counter.id, { type: "all", page: 1, pageSize: 25 });
      setActivityData(data);
    } catch {
      // Activity fetch optional failure fallback
    } finally {
      setActivityLoading(false);
    }
  };

  const loadActivityTab = async (counterId: string, tab: "sessions" | "entries" | "attempts") => {
    setActivityLoading(true);
    try {
      const data = await api.getCounterActivity(counterId, { type: tab, page: 1, pageSize: 25 });
      setActivityData((prev) => (prev ? { ...prev, [tab]: data[tab] } : data));
    } catch {
      // Activity fetch fallback
    } finally {
      setActivityLoading(false);
    }
  };

  // Open Create Modal
  const openAdd = () => {
    const defaultEventId =
      (eventFilter && eventFilter !== "__unassigned__" ? eventFilter : undefined) ||
      selectedEventId ||
      activeEvent?.id ||
      events[0]?.id ||
      "";
    setCreateForm({
      counterId: "",
      deviceId: "",
      loginId: "",
      password: "",
      assignedOperator: "",
      eventId: defaultEventId,
      isEnabled: true,
      allowMultipleSessions: false,
    });
    setCreateError(null);
    setShowCreatePassword(false);
    setCreateOpen(true);
  };

  // Submit Create Counter
  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const cid = createForm.counterId.trim();
    const did = createForm.deviceId.trim();
    const lid = createForm.loginId.trim();
    const pwd = createForm.password;
    const op = createForm.assignedOperator.trim();
    const eid = createForm.eventId.trim();

    if (!cid || !did || !lid || !pwd || !op || !eid) {
      setCreateError("All fields including Event assignment are required.");
      return;
    }
    if (pwd.length < 8 || pwd.length > 128) {
      setCreateError("Password must be between 8 and 128 characters long.");
      return;
    }

    setCreateLoading(true);
    try {
      await createCounter({
        counterId: cid,
        deviceId: did,
        loginId: lid,
        password: pwd,
        assignedOperator: op,
        eventId: eid,
        isEnabled: createForm.isEnabled,
        allowMultipleSessions: createForm.allowMultipleSessions,
      });
      setCreateOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create counter";
      setCreateError(msg);
    } finally {
      setCreateLoading(false);
    }
  };

  // Open Edit Modal
  const openEdit = (counter: ApiCounter) => {
    setEditingCounter(counter);
    setEditForm({
      counterId: counter.counterId,
      deviceId: counter.deviceId,
      loginId: counter.loginId,
      assignedOperator: counter.assignedOperator,
      eventId: counter.eventId || "",
      allowMultipleSessions: counter.allowMultipleSessions,
    });
    setEditError(null);
  };

  // Submit Edit Counter
  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCounter) return;
    setEditError(null);

    const payload: UpdateCounterInput = {
      counterId: editForm.counterId,
      deviceId: editForm.deviceId,
      loginId: editForm.loginId,
      assignedOperator: editForm.assignedOperator,
      allowMultipleSessions: editForm.allowMultipleSessions,
    };

    const nextEventId = editForm.eventId?.trim();
    if (nextEventId && nextEventId !== (editingCounter.eventId || "")) {
      payload.eventId = nextEventId;
    }

    setEditLoading(true);
    try {
      await updateCounter(editingCounter.id, payload);
      setEditingCounter(null);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.code === "COUNTER_SESSION_ACTIVE") {
        setEditError(
          "Cannot reassign this counter to another event while it has an active operator session. End or revoke active sessions first."
        );
      } else {
        const msg = err instanceof Error ? err.message : "Failed to update counter";
        setEditError(msg);
      }
    } finally {
      setEditLoading(false);
    }
  };

  // Open Reset Password Modal
  const openResetPassword = (counter: ApiCounter) => {
    setResetCounter(counter);
    setNewPassword("");
    setShowResetPassword(false);
    setResetError(null);
  };

  // Submit Reset Password
  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetCounter) return;
    setResetError(null);

    if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
      setResetError("Password must be between 8 and 128 characters long.");
      return;
    }

    setResetLoading(true);
    try {
      await resetCounterPassword(resetCounter.id, newPassword);
      setResetCounter(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to reset password";
      setResetError(msg);
    } finally {
      setResetLoading(false);
    }
  };

  // Toggle Status
  const handleToggleStatus = async (counter: ApiCounter) => {
    const nextState = !counter.isEnabled;
    setTogglingId(counter.id);
    try {
      await setCounterStatus(counter.id, nextState);
    } catch {
      // toast fired by AppProvider
    } finally {
      setTogglingId(null);
    }
  };

  const totalPages = counterPagination?.totalPages || 1;
  const totalItems = eventFilter
    ? filteredCounters.length
    : counterPagination?.total || counters.length;
  const activeCount = eventFilter
    ? filteredCounters.filter((c) => c.liveStatus === "ACTIVE").length
    : counterSummary?.active ?? counters.filter((c) => c.liveStatus === "ACTIVE").length;
  const enabledCount = eventFilter
    ? filteredCounters.filter((c) => c.isEnabled).length
    : counterSummary?.enabled ?? counters.filter((c) => c.isEnabled).length;
  const disabledCount = eventFilter
    ? filteredCounters.filter((c) => !c.isEnabled).length
    : counterSummary?.disabled ?? counters.filter((c) => !c.isEnabled).length;

  if (countersForbidden) {
    return (
      <AccessDenied
        sectionName="Counters & Devices"
        message={countersError || undefined}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Summary Cards */}
      {canView && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="card p-5 transition-colors hover:border-white/15">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Total Counters</div>
            <div className="mt-2 text-3xl font-bold text-white tabular-nums">{totalItems}</div>
          </div>

          <div className="card p-5 border-emerald-400/20 transition-colors hover:border-emerald-400/35">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#9ef587]">Live Active</div>
            <div className="mt-2 text-3xl font-bold text-[#9ef587] tabular-nums">
              {activeCount}
            </div>
          </div>

          <div className="card p-5 transition-colors hover:border-white/15">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Enabled</div>
            <div className="mt-2 text-3xl font-bold text-white tabular-nums">
              {enabledCount}
            </div>
          </div>

          <div className="card p-5 border-amber-400/20 transition-colors hover:border-amber-400/35">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">Disabled</div>
            <div className="mt-2 text-3xl font-bold text-amber-300 tabular-nums">
              {disabledCount}
            </div>
          </div>
        </div>
      )}

      {/* Toolbar / Actions & Filters */}
      {(canView || canCreate) && (
        <div className="card p-4" data-tour="counters-toolbar">
          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
            {canView ? (
              <form onSubmit={handleSearchSubmit} className="flex min-w-[240px] flex-1 items-center gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    className="input pl-9"
                    placeholder="Search counter ID, device, login, or operator..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn">
                  Search
                </button>
              </form>
            ) : (
              <div className="text-xs text-zinc-400">
                Counter actions available for your role
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {canView && (
                <>
                  <select
                    className="input !w-auto max-w-[200px]"
                    value={eventFilter}
                    onChange={(e) => {
                      setEventFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by Event"
                  >
                    <option value="">All Events</option>
                    {eventOptions.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.label}
                      </option>
                    ))}
                  </select>

                  <select
                    className="input !w-auto"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by Live Status"
                  >
                    <option value="">All Session States</option>
                    <option value="ACTIVE">Live (Active)</option>
                    <option value="INACTIVE">Inactive Session</option>
                  </select>

                  <select
                    className="input !w-auto"
                    value={enabledFilter}
                    onChange={(e) => {
                      setEnabledFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by Permission Status"
                  >
                    <option value="">All Permissions</option>
                    <option value="true">Enabled</option>
                    <option value="false">Disabled</option>
                  </select>

                  <button
                    onClick={() => loadCounters(page)}
                    className="btn inline-flex items-center gap-1.5"
                    title="Refresh list"
                    disabled={countersLoading}
                  >
                    <RefreshCw className={`h-4 w-4 ${countersLoading ? "animate-spin" : ""}`} />
                  </button>
                </>
              )}

              {canCreate && (
                <button className="btn btn-primary inline-flex items-center gap-1.5" onClick={openAdd}>
                  <Plus className="h-4 w-4" />
                  Add Counter
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Restricted View or Error state */}
      {!canView ? (
        <AccessDenied
          sectionName="Counters List"
          message="Viewing counters requires the counters:view permission."
          showFallbackAction={!canCreate}
        />
      ) : (
        <>
          {countersError && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200 backdrop-blur-md">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{countersError}</span>
            </div>
          )}

          {/* Counters Table */}
          <div className="card overflow-hidden">
            <Table
              loading={countersLoading}
              rows={filteredCounters}
              rowKey={(c) => c.id}
              showSearch={false}
              showCount={false}
              empty="No counters found matching your filters."
              cols={[
                {
                  header: "Counter ID",
                  cell: (c) => (
                    <div>
                      <span className="font-semibold text-zinc-100">{c.counterId}</span>
                      <div className="text-xs text-zinc-400 font-mono">{c.deviceId}</div>
                    </div>
                  ),
                },
                {
                  header: "Login Username",
                  cell: (c) => (
                    <div className="font-mono text-xs text-zinc-200 font-medium">{c.loginId}</div>
                  ),
                },
                {
                  header: "Assigned Operator",
                  cell: (c) => <span className="text-zinc-200">{c.assignedOperator}</span>,
                },
                {
                  header: "Assigned Event",
                  filterValue: (c) => resolveEventLabel(c),
                  sortValue: (c) => resolveEventLabel(c),
                  cell: (c) => {
                    const label = resolveEventLabel(c);
                    const matchedEv =
                      c.event || (c.eventId ? events.find((e) => e.id === c.eventId) : undefined);
                    return (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-zinc-200">{label}</span>
                        {matchedEv?.status && <Badge value={matchedEv.status} />}
                      </div>
                    );
                  },
                },
                {
                  header: "Permission",
                  cell: (c) => (
                    <Badge value={c.isEnabled ? "Enabled" : "Disabled"} />
                  ),
                },
                {
                  header: "Live Status",
                  cell: (c) => (
                    <div className="flex items-center gap-1.5">
                      <Badge value={c.liveStatus} />
                      {c.activeSessions && c.activeSessions > 0 ? (
                        <span className="text-xs text-[#9ef587] font-medium">({c.activeSessions} active)</span>
                      ) : null}
                    </div>
                  ),
                },
                {
                  header: "Actions",
                  cell: (c) => (
                    <div className="flex items-center gap-1.5">
                      <button
                        className="btn py-1 px-2.5 text-xs font-medium"
                        onClick={() => openDetails(c)}
                        title="View details & activity history"
                      >
                        Details
                      </button>

                      {canUpdate && (
                        <button
                          className="btn py-1 px-2 text-xs"
                          onClick={() => openEdit(c)}
                          aria-label={`Edit ${c.counterId}`}
                          title="Edit counter settings"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {canManage && (
                        <>
                          <button
                            className="btn py-1 px-2 text-xs border-emerald-400/20 bg-emerald-500/10 text-[#9ef587] hover:bg-emerald-500/20"
                            onClick={() => openResetPassword(c)}
                            aria-label={`Reset password for ${c.counterId}`}
                            title="Reset counter password"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>

                          <button
                            className={`btn py-1 px-2 text-xs ${
                              c.isEnabled
                                ? "border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                                : "border-emerald-400/20 bg-emerald-500/10 text-[#9ef587] hover:bg-emerald-500/20"
                            }`}
                            onClick={() => handleToggleStatus(c)}
                            disabled={togglingId === c.id}
                            title={c.isEnabled ? "Disable counter (revokes sessions)" : "Enable counter"}
                          >
                            {togglingId === c.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Power className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
            />

            {/* Pagination */}
            {!eventFilter && totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-3 text-sm text-zinc-400">
                <div>
                  Showing page <span className="font-medium text-zinc-100">{page}</span> of{" "}
                  <span className="font-medium text-zinc-100">{totalPages}</span> ({totalItems} total)
                </div>
                <div className="flex gap-2">
                  <button
                    className="btn py-1 px-3 text-xs"
                    disabled={page <= 1 || countersLoading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    className="btn py-1 px-3 text-xs"
                    disabled={page >= totalPages || countersLoading}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ---------------------------------------------------- */}
      {/* ADD COUNTER MODAL                                    */}
      {/* ---------------------------------------------------- */}
      {createOpen && (
        <Modal
          title="Add New Counter"
          onClose={() => {
            if (!createLoading) setCreateOpen(false);
          }}
          wide
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {createError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{createError}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="c-id">
                  Counter Identifier *
                </label>
                <input
                  id="c-id"
                  className="input"
                  placeholder="e.g. COUNTER_01"
                  maxLength={50}
                  value={createForm.counterId}
                  onChange={(e) => setCreateForm({ ...createForm, counterId: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="c-dev">
                  Physical Device ID *
                </label>
                <input
                  id="c-dev"
                  className="input"
                  placeholder="e.g. DEVICE_01"
                  maxLength={100}
                  value={createForm.deviceId}
                  onChange={(e) => setCreateForm({ ...createForm, deviceId: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="c-log">
                  Operator Login Username *
                </label>
                <input
                  id="c-log"
                  className="input font-mono"
                  placeholder="e.g. counter_login_01"
                  maxLength={100}
                  value={createForm.loginId}
                  onChange={(e) => setCreateForm({ ...createForm, loginId: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="c-pwd">
                  Initial Password (8–128 characters) *
                </label>
                <div className="relative">
                  <input
                    id="c-pwd"
                    className="input pr-10"
                    type={showCreatePassword ? "text" : "password"}
                    placeholder="Enter strong password"
                    minLength={8}
                    maxLength={128}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-200"
                    tabIndex={-1}
                  >
                    {showCreatePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="c-op">
                  Assigned Operator Display Name *
                </label>
                <input
                  id="c-op"
                  className="input"
                  placeholder="e.g. Ananya Mehta"
                  maxLength={150}
                  value={createForm.assignedOperator}
                  onChange={(e) => setCreateForm({ ...createForm, assignedOperator: e.target.value })}
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="c-event">
                  Assigned Event *
                </label>
                {canViewEvents && events.length > 0 ? (
                  <select
                    id="c-event"
                    className="input"
                    value={createForm.eventId}
                    onChange={(e) => setCreateForm({ ...createForm, eventId: e.target.value })}
                    required
                  >
                    <option value="">Select an event...</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.eventName} ({ev.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="c-event"
                    className="input font-mono text-xs"
                    placeholder="Enter Event UUID..."
                    value={createForm.eventId}
                    onChange={(e) => setCreateForm({ ...createForm, eventId: e.target.value })}
                    required
                  />
                )}
                <p className="mt-1 text-[11px] text-zinc-400">
                  Counter sessions are bound to this event at login and validated on check-in.
                </p>
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-3 space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[#9ef587]"
                  checked={createForm.allowMultipleSessions ?? false}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, allowMultipleSessions: e.target.checked })
                  }
                />
                <span className="font-medium text-zinc-100">Allow multiple concurrent devices</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[#9ef587]"
                  checked={createForm.isEnabled ?? true}
                  onChange={(e) => setCreateForm({ ...createForm, isEnabled: e.target.checked })}
                />
                <span className="font-medium text-zinc-100">Enable counter immediately</span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={createLoading}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={createLoading}>
                {createLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Create Counter
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* EDIT COUNTER MODAL                                   */}
      {/* ---------------------------------------------------- */}
      {editingCounter && (
        <Modal
          title={`Edit Counter · ${editingCounter.counterId}`}
          onClose={() => {
            if (!editLoading) setEditingCounter(null);
          }}
          wide
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{editError}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="edit-cid">
                  Counter Identifier
                </label>
                <input
                  id="edit-cid"
                  className="input"
                  value={editForm.counterId ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, counterId: e.target.value })}
                  maxLength={50}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-dev">
                  Device Identifier
                </label>
                <input
                  id="edit-dev"
                  className="input"
                  value={editForm.deviceId ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, deviceId: e.target.value })}
                  maxLength={100}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-log">
                  Operator Login Username
                </label>
                <input
                  id="edit-log"
                  className="input font-mono"
                  value={editForm.loginId ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, loginId: e.target.value })}
                  maxLength={100}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-op">
                  Assigned Operator
                </label>
                <input
                  id="edit-op"
                  className="input"
                  value={editForm.assignedOperator ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, assignedOperator: e.target.value })}
                  maxLength={150}
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="edit-event">
                  Assigned Event
                </label>
                {canViewEvents && events.length > 0 ? (
                  <select
                    id="edit-event"
                    className="input"
                    value={editForm.eventId ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, eventId: e.target.value })}
                    required
                  >
                    <option value="">Select an event...</option>
                    {editForm.eventId && !events.some((ev) => ev.id === editForm.eventId) && (
                      <option value={editForm.eventId}>{editForm.eventId}</option>
                    )}
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.eventName} ({ev.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="edit-event"
                    className="input font-mono text-xs"
                    placeholder="Event UUID"
                    value={editForm.eventId ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, eventId: e.target.value })}
                  />
                )}
                {editingCounter.activeSessions && editingCounter.activeSessions > 0 ? (
                  <p className="mt-1.5 text-[11px] text-amber-300">
                    This counter has {editingCounter.activeSessions} active session(s). Reassigning its event will be blocked until sessions end.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Event reassignment is permitted only when no active session exists.
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-3">
              <label className="flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[#9ef587]"
                  checked={editForm.allowMultipleSessions ?? false}
                  onChange={(e) =>
                    setEditForm({ ...editForm, allowMultipleSessions: e.target.checked })
                  }
                />
                <span className="font-medium text-zinc-100">Allow multiple concurrent devices</span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={editLoading}
                onClick={() => setEditingCounter(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={editLoading}>
                {editLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* RESET PASSWORD MODAL                                 */}
      {/* ---------------------------------------------------- */}
      {resetCounter && (
        <Modal
          title={`Reset Password · ${resetCounter.counterId}`}
          onClose={() => {
            if (!resetLoading) setResetCounter(null);
          }}
        >
          <form onSubmit={handleResetSubmit} className="space-y-4">
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-200">
              Resetting revokes active sessions for this counter.
            </div>

            <div className="text-xs text-zinc-400">
              Username: <span className="font-mono font-medium text-zinc-100">{resetCounter.loginId}</span>
            </div>

            {resetError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{resetError}</span>
              </div>
            )}

            <div>
              <label className="label" htmlFor="reset-pwd">
                New Counter Password (8–128 characters) *
              </label>
              <div className="relative">
                <input
                  id="reset-pwd"
                  className="input pr-10"
                  type={showResetPassword ? "text" : "password"}
                  placeholder="Enter new strong password"
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-200"
                  tabIndex={-1}
                >
                  {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={resetLoading}
                onClick={() => setResetCounter(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={resetLoading}>
                {resetLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    Reset Password
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* DETAILS & ACTIVITY MODAL                             */}
      {/* ---------------------------------------------------- */}
      {selectedCounter && (
        <Modal
          wide
          title={`${selectedCounter.counterId} · Device: ${selectedCounter.deviceId}`}
          onClose={() => setSelectedCounter(null)}
        >
          <div className="space-y-5">
            {/* Tabs */}
            <div className="flex border-b border-white/[0.08]">
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  activityTab === "overview"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setActivityTab("overview")}
              >
                Overview
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  activityTab === "sessions"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => {
                  setActivityTab("sessions");
                  if (!activityData?.sessions) loadActivityTab(selectedCounter.id, "sessions");
                }}
              >
                Sessions
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  activityTab === "entries"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => {
                  setActivityTab("entries");
                  if (!activityData?.entries) loadActivityTab(selectedCounter.id, "entries");
                }}
              >
                Entries
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  activityTab === "attempts"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => {
                  setActivityTab("attempts");
                  if (!activityData?.attempts) loadActivityTab(selectedCounter.id, "attempts");
                }}
              >
                Attempts
              </button>
            </div>

            {activityLoading && (
              <BrandLoader compact label="Loading counter activity..." />
            )}

            {!activityLoading && activityTab === "overview" && (
              <Detail
                rows={[
                  ["Counter ID", selectedCounter.counterId],
                  ["Device ID", selectedCounter.deviceId],
                  ["Login ID", <span key="l" className="font-mono">{selectedCounter.loginId}</span>],
                  ["Operator", selectedCounter.assignedOperator],
                  [
                    "Assigned Event",
                    <span key="ev" className="font-medium text-zinc-100">
                      {resolveEventLabel(activityData?.counter || selectedCounter)}
                    </span>,
                  ],
                  ["Permission Status", <Badge key="p" value={selectedCounter.isEnabled ? "Enabled" : "Disabled"} />],
                  ["Live Status", <Badge key="s" value={selectedCounter.liveStatus} />],
                  ["Active Sessions", selectedCounter.activeSessions ?? 0],
                  ["Allow Multiple Devices", selectedCounter.allowMultipleSessions ? "Yes (multiple phones can log in)" : "No (single device only)"],
                  ["Last Login", selectedCounter.lastLoginAt ? fmtTime(selectedCounter.lastLoginAt) : "Never"],
                  ["UUID", <span key="u" className="font-mono text-xs text-zinc-400">{selectedCounter.id}</span>],
                  ["Created At", selectedCounter.createdAt ? fmtTime(selectedCounter.createdAt) : "—"],
                ]}
              />
            )}

            {!activityLoading && activityTab === "sessions" && (
              <div className="max-h-72 overflow-y-auto rounded-2xl">
                <Table
                  rows={activityData?.sessions?.items || []}
                  rowKey={(s) => s.id}
                  collapsibleToolbar
                  headerTitle={
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Operator Sessions
                    </span>
                  }
                  empty="No sessions recorded for this counter."
                  cols={[
                    { header: "Device", cell: (s) => s.deviceId },
                    { header: "Operator", cell: (s) => s.operator },
                    {
                      header: "Session Event",
                      cell: (s) => (
                        <span className="text-xs text-zinc-300">
                          {resolveEventLabel(s)}
                        </span>
                      ),
                    },
                    { header: "Status", cell: (s) => <Badge value={s.status} /> },
                    { header: "Logged In", cell: (s) => fmtTime(s.loginAt) },
                    { header: "Last Active", cell: (s) => fmtTime(s.lastActivityAt || null) },
                  ]}
                />
              </div>
            )}

            {!activityLoading && activityTab === "entries" && (
              <div className="max-h-72 overflow-y-auto rounded-2xl">
                <Table
                  rows={activityData?.entries?.items || []}
                  rowKey={(e) => e.id}
                  collapsibleToolbar
                  headerTitle={
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Check-in Entries
                    </span>
                  }
                  empty="No check-ins recorded at this counter."
                  cols={[
                    { header: "Attendee", cell: (e) => e.attendeeName || "Attendee" },
                    { header: "Order ID", cell: (e) => <span className="font-mono text-xs">{e.orderId || "—"}</span> },
                    { header: "Scan ID", cell: (e) => <span className="font-mono text-xs text-[#9ef587]">{e.scanId || "—"}</span> },
                    { header: "Scanned At", cell: (e) => fmtTime(e.scannedAt) },
                  ]}
                />
              </div>
            )}

            {!activityLoading && activityTab === "attempts" && (
              <div className="max-h-72 overflow-y-auto rounded-2xl">
                <Table
                  rows={activityData?.attempts?.items || []}
                  rowKey={(a) => a.id}
                  collapsibleToolbar
                  headerTitle={
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Scan Attempts
                    </span>
                  }
                  empty="No attempts recorded at this counter."
                  cols={[
                    { header: "Submitted Code", cell: (a) => <span className="font-mono text-xs">{a.submittedScanId || a.scanId || a.submittedOrderId || "—"}</span> },
                    { header: "Status", cell: (a) => <Badge value={a.status} /> },
                    { header: "Outcome", cell: (a) => (a.accepted ? <span className="text-xs text-[#9ef587] font-medium">Accepted</span> : <span className="text-xs text-rose-400 font-medium">Rejected</span>) },
                    { header: "Rejection Reason", cell: (a) => a.rejectionReason || "—" },
                    { header: "Attempted At", cell: (a) => fmtTime(a.attemptedAt) },
                  ]}
                />
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
