"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Detail, Modal, Table } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import type {
  ApiCounter,
  AssignedEventDay,
  CounterActivityResponse,
  CreateCounterInput,
  UpdateCounterInput,
} from "@/lib/types";
import * as api from "@/lib/api";

export default function CountersPage() {
  const router = useRouter();
  const {
    admin,
    counters,
    counterSummary,
    counterPagination,
    countersLoading,
    countersError,
    fetchCounters,
    createCounter,
    updateCounter,
    setCounterStatus,
    resetCounterPassword,
    toast,
  } = useApp();

  const isModerator = admin?.role?.toLowerCase() === "moderator";

  useEffect(() => {
    if (isModerator) {
      router.replace("/");
    }
  }, [isModerator, router]);

  if (isModerator) {
    return null;
  }

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [enabledFilter, setEnabledFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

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
    assignedEventDays: ["DAY_1", "DAY_2"],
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
    fetchCounters({
      page: targetPage,
      pageSize,
      q: search.trim() || undefined,
      liveStatus: statusFilter || undefined,
      isEnabled: enabledFilter || undefined,
      sortBy: "counterId",
      sortOrder: "asc",
    });
  };

  useEffect(() => {
    loadCounters(page);
  }, [page, statusFilter, enabledFilter]);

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
    setCreateForm({
      counterId: "",
      deviceId: "",
      loginId: "",
      password: "",
      assignedOperator: "",
      assignedEventDays: ["DAY_1", "DAY_2"],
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

    if (!cid || !did || !lid || !pwd || !op) {
      setCreateError("All fields are required.");
      return;
    }
    if (pwd.length < 8 || pwd.length > 128) {
      setCreateError("Password must be between 8 and 128 characters long.");
      return;
    }
    if (!createForm.assignedEventDays || createForm.assignedEventDays.length === 0) {
      setCreateError("Select at least one assigned event day.");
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
        assignedEventDays: createForm.assignedEventDays,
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
      assignedEventDays: counter.assignedEventDays || ["DAY_1", "DAY_2"],
      allowMultipleSessions: counter.allowMultipleSessions,
    });
    setEditError(null);
  };

  // Submit Edit Counter
  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCounter) return;
    setEditError(null);

    if (
      editForm.assignedEventDays &&
      editForm.assignedEventDays.length === 0
    ) {
      setEditError("Select at least one assigned event day.");
      return;
    }

    setEditLoading(true);
    try {
      await updateCounter(editingCounter.id, editForm);
      setEditingCounter(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update counter";
      setEditError(msg);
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
  const totalItems = counterPagination?.total || counters.length;

  return (
    <div className="space-y-6">
      {/* Top Header Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Counters</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{totalItems}</div>
          <div className="mt-1 text-xs text-slate-500">Configured devices</div>
        </div>

        <div className="card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Live Active</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {counterSummary?.active ?? counters.filter((c) => c.liveStatus === "ACTIVE").length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Logged-in operators</div>
        </div>

        <div className="card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Enabled Status</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {counterSummary?.enabled ?? counters.filter((c) => c.isEnabled).length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Allowed to check-in</div>
        </div>

        <div className="card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Disabled</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">
            {counterSummary?.disabled ?? counters.filter((c) => !c.isEnabled).length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Revoked / Inactive</div>
        </div>
      </div>

      {/* Toolbar / Actions & Filters */}
      <div className="card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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

          <div className="flex flex-wrap items-center gap-2">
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

            <button className="btn btn-primary inline-flex items-center gap-1.5" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              Add Counter
            </button>
          </div>
        </div>
      </div>

      {/* Error state */}
      {countersError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
          <span>{countersError}</span>
        </div>
      )}

      {/* Counters Table */}
      <div className="card overflow-hidden">
        <Table
          loading={countersLoading}
          rows={counters}
          rowKey={(c) => c.id}
          empty="No counters found matching your filters."
          cols={[
            {
              header: "Counter ID",
              cell: (c) => (
                <div>
                  <span className="font-semibold text-slate-900">{c.counterId}</span>
                  <div className="text-xs text-slate-400 font-mono">{c.deviceId}</div>
                </div>
              ),
            },
            {
              header: "Login Username",
              cell: (c) => (
                <div className="font-mono text-xs text-slate-700 font-medium">{c.loginId}</div>
              ),
            },
            {
              header: "Assigned Operator",
              cell: (c) => <span className="text-slate-800">{c.assignedOperator}</span>,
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
                    <span className="text-xs text-emerald-700 font-medium">({c.activeSessions} active)</span>
                  ) : null}
                </div>
              ),
            },
            {
              header: "Event Days",
              cell: (c) => (
                <span className="text-xs text-slate-600">
                  {c.assignedEventDays && c.assignedEventDays.length > 0
                    ? c.assignedEventDays.map((d) => (d === "DAY_1" ? "Day 1" : "Day 2")).join(", ")
                    : "—"}
                </span>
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

                  <button
                    className="btn py-1 px-2 text-xs"
                    onClick={() => openEdit(c)}
                    aria-label={`Edit ${c.counterId}`}
                    title="Edit counter settings"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    className="btn py-1 px-2 text-xs text-indigo-700 hover:bg-indigo-50"
                    onClick={() => openResetPassword(c)}
                    aria-label={`Reset password for ${c.counterId}`}
                    title="Reset counter password"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>

                  <button
                    className={`btn py-1 px-2 text-xs ${
                      c.isEnabled
                        ? "text-red-700 hover:bg-red-50"
                        : "text-emerald-700 hover:bg-emerald-50"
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
                </div>
              ),
            },
          ]}
        />

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <div>
              Showing page <span className="font-medium text-slate-900">{page}</span> of{" "}
              <span className="font-medium text-slate-900">{totalPages}</span> ({totalItems} total)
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
            <p className="text-xs text-slate-500">
              Create an Android scanning counter device. The operator will sign in using the Login ID and password configured below.
            </p>

            {createError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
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
            </div>

            <fieldset className="border-t border-slate-100 pt-3">
              <legend className="label">Assigned Event Days *</legend>
              <div className="mt-1 flex gap-6">
                {(["DAY_1", "DAY_2"] as AssignedEventDay[]).map((day) => {
                  const checked = createForm.assignedEventDays?.includes(day) ?? false;
                  return (
                    <label key={day} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const current = createForm.assignedEventDays || [];
                          const updated = e.target.checked
                            ? [...current, day]
                            : current.filter((d) => d !== day);
                          setCreateForm({ ...createForm, assignedEventDays: updated });
                        }}
                      />
                      <span>{day === "DAY_1" ? "Day 1" : "Day 2"}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="border-t border-slate-100 pt-3 space-y-3">
              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={createForm.allowMultipleSessions ?? false}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, allowMultipleSessions: e.target.checked })
                  }
                />
                <div>
                  <span className="font-medium text-slate-800">Allow login on multiple devices at the same time</span>
                  <p className="text-xs text-slate-500">
                    Enable this if more than one phone or scanner will share this counter account simultaneously.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={createForm.isEnabled ?? true}
                  onChange={(e) => setCreateForm({ ...createForm, isEnabled: e.target.checked })}
                />
                <div>
                  <span className="font-medium text-slate-800">Enable counter immediately</span>
                  <p className="text-xs text-slate-500">
                    The operator will be able to sign in and scan tickets right away.
                  </p>
                </div>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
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
            <p className="text-xs text-slate-500">
              Update counter details, assigned device, and operator assignments. Password changes must be performed via Reset Password.
            </p>

            {editError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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
            </div>

            <fieldset className="border-t border-slate-100 pt-3">
              <legend className="label">Assigned Event Days</legend>
              <div className="mt-1 flex gap-6">
                {(["DAY_1", "DAY_2"] as AssignedEventDay[]).map((day) => {
                  const checked = editForm.assignedEventDays?.includes(day) ?? false;
                  return (
                    <label key={day} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const current = editForm.assignedEventDays || [];
                          const updated = e.target.checked
                            ? [...current, day]
                            : current.filter((d) => d !== day);
                          setEditForm({ ...editForm, assignedEventDays: updated });
                        }}
                      />
                      <span>{day === "DAY_1" ? "Day 1" : "Day 2"}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="border-t border-slate-100 pt-3">
              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={editForm.allowMultipleSessions ?? false}
                  onChange={(e) =>
                    setEditForm({ ...editForm, allowMultipleSessions: e.target.checked })
                  }
                />
                <div>
                  <span className="font-medium text-slate-800">Allow login on multiple devices at the same time</span>
                  <p className="text-xs text-slate-500">
                    Enable this if more than one phone or scanner will share this counter account simultaneously.
                  </p>
                </div>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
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
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">Security Notice:</p>
              <p className="mt-1">
                Setting a new password will immediately revoke all active operator sessions for this counter. The operator must sign in with the new password.
              </p>
            </div>

            <div className="text-xs text-slate-600">
              Username: <span className="font-mono font-medium text-slate-900">{resetCounter.loginId}</span>
            </div>

            {resetError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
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
            <div className="flex border-b border-slate-200">
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px ${
                  activityTab === "overview"
                    ? "border-indigo-600 text-indigo-600 font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
                onClick={() => setActivityTab("overview")}
              >
                Overview
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px ${
                  activityTab === "sessions"
                    ? "border-indigo-600 text-indigo-600 font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
                onClick={() => {
                  setActivityTab("sessions");
                  if (!activityData?.sessions) loadActivityTab(selectedCounter.id, "sessions");
                }}
              >
                Sessions
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px ${
                  activityTab === "entries"
                    ? "border-indigo-600 text-indigo-600 font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
                onClick={() => {
                  setActivityTab("entries");
                  if (!activityData?.entries) loadActivityTab(selectedCounter.id, "entries");
                }}
              >
                Entries
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px ${
                  activityTab === "attempts"
                    ? "border-indigo-600 text-indigo-600 font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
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
              <div className="flex h-32 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              </div>
            )}

            {!activityLoading && activityTab === "overview" && (
              <Detail
                rows={[
                  ["Counter ID", selectedCounter.counterId],
                  ["Device ID", selectedCounter.deviceId],
                  ["Login ID", <span key="l" className="font-mono">{selectedCounter.loginId}</span>],
                  ["Operator", selectedCounter.assignedOperator],
                  ["Permission Status", <Badge key="p" value={selectedCounter.isEnabled ? "Enabled" : "Disabled"} />],
                  ["Live Status", <Badge key="s" value={selectedCounter.liveStatus} />],
                  ["Active Sessions", selectedCounter.activeSessions ?? 0],
                  ["Allow Multiple Devices", selectedCounter.allowMultipleSessions ? "Yes (multiple phones can log in)" : "No (single device only)"],
                  [
                    "Assigned Days",
                    selectedCounter.assignedEventDays?.map((d) => (d === "DAY_1" ? "Day 1" : "Day 2")).join(", ") || "—",
                  ],
                  ["Last Login", selectedCounter.lastLoginAt ? fmtTime(selectedCounter.lastLoginAt) : "Never"],
                  ["UUID", <span key="u" className="font-mono text-xs text-slate-500">{selectedCounter.id}</span>],
                  ["Created At", selectedCounter.createdAt ? fmtTime(selectedCounter.createdAt) : "—"],
                ]}
              />
            )}

            {!activityLoading && activityTab === "sessions" && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase text-slate-500">Operator Sessions</h4>
                <div className="max-h-60 overflow-y-auto rounded border border-slate-200">
                  <Table
                    rows={activityData?.sessions?.items || []}
                    rowKey={(s) => s.id}
                    empty="No sessions recorded for this counter."
                    cols={[
                      { header: "Device", cell: (s) => s.deviceId },
                      { header: "Operator", cell: (s) => s.operator },
                      { header: "Status", cell: (s) => <Badge value={s.status} /> },
                      { header: "Logged In", cell: (s) => fmtTime(s.loginAt) },
                      { header: "Last Active", cell: (s) => fmtTime(s.lastActivityAt || null) },
                    ]}
                  />
                </div>
              </div>
            )}

            {!activityLoading && activityTab === "entries" && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase text-slate-500">Check-in Entries</h4>
                <div className="max-h-60 overflow-y-auto rounded border border-slate-200">
                  <Table
                    rows={activityData?.entries?.items || []}
                    rowKey={(e) => e.id}
                    empty="No check-ins recorded at this counter."
                    cols={[
                      { header: "Attendee", cell: (e) => e.attendeeName || "Attendee" },
                      { header: "Order ID", cell: (e) => <span className="font-mono text-xs">{e.orderId || "—"}</span> },
                      { header: "Event Day", cell: (e) => (e.eventDay === "DAY_1" ? "Day 1" : "Day 2") },
                      { header: "Scanned At", cell: (e) => fmtTime(e.scannedAt) },
                    ]}
                  />
                </div>
              </div>
            )}

            {!activityLoading && activityTab === "attempts" && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase text-slate-500">Scan Attempts</h4>
                <div className="max-h-60 overflow-y-auto rounded border border-slate-200">
                  <Table
                    rows={activityData?.attempts?.items || []}
                    rowKey={(a) => a.id}
                    empty="No attempts recorded at this counter."
                    cols={[
                      { header: "Order ID", cell: (a) => <span className="font-mono text-xs">{a.submittedOrderId || "—"}</span> },
                      { header: "Status", cell: (a) => <Badge value={a.status} /> },
                      { header: "Outcome", cell: (a) => (a.accepted ? <span className="text-xs text-emerald-600 font-medium">Accepted</span> : <span className="text-xs text-red-600 font-medium">Rejected</span>) },
                      { header: "Rejection Reason", cell: (a) => a.rejectionReason || "—" },
                      { header: "Attempted At", cell: (a) => fmtTime(a.attemptedAt) },
                    ]}
                  />
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
