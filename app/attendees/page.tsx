"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Clock,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Utensils,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, BrandLoader, Detail, Modal, Table } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import type {
  ApiAttendee,
  AttendeeActivityResponse,
  AttendeeDetailResponse,
  CreateAttendeeInput,
  MealPreference,
  UpdateAttendeeInput,
} from "@/lib/types";
import * as api from "@/lib/api";

export default function AttendeesPage() {
  const { toast, refreshTotalAttendees, admin, events } = useApp();
  const canView = hasPermission(admin, "attendees:view");
  const canCreate = hasPermission(admin, "attendees:create");
  const canUpdate = hasPermission(admin, "attendees:update");
  const canDelete = hasPermission(admin, "attendees:delete");
  const canImport = hasPermission(admin, "attendees:import");
  const canExport = hasPermission(admin, "attendees:export");
  const eventNameById = new Map(events.map((ev) => [ev.id, ev.eventName]));

  // Attendees list state
  const [attendees, setAttendees] = useState<ApiAttendee[]>([]);
  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState<string | null>(null);
  const [forbiddenError, setForbiddenError] = useState<string | null>(null);

  // Filters & Pagination state
  const [search, setSearch] = useState("");
  const [regTypeFilter, setRegTypeFilter] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "name" | "orderId" | "company" | "registrationType">("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Detail Modal state
  const [selectedAttendee, setSelectedAttendee] = useState<ApiAttendee | null>(null);
  const [detailData, setDetailData] = useState<AttendeeDetailResponse | null>(null);
  const [activityData, setActivityData] = useState<AttendeeActivityResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "entries" | "rejected">("overview");

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateAttendeeInput>({
    orderId: "",
    name: "",
    company: "",
    contactNo: "",
    registrationType: "",
    email: "",
    mealPreference: undefined,
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Modal state
  const [editingAttendee, setEditingAttendee] = useState<ApiAttendee | null>(null);
  const [editForm, setEditForm] = useState<UpdateAttendeeInput>({});
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Deleting state
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Exporting Excel state
  const [exportingExcel, setExportingExcel] = useState(false);

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await api.downloadAttendeeExcelExport();
      toast("Attendee Excel export downloaded successfully", "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to export attendees";
      toast(msg, "error");
    } finally {
      setExportingExcel(false);
    }
  };

  // Load attendees
  const loadAttendees = async (targetPage = page) => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setForbiddenError(null);
    try {
      const data = await api.listAttendees({
        page: targetPage,
        pageSize,
        q: search.trim() || undefined,
        registrationType: regTypeFilter || undefined,
        sortBy,
        sortOrder,
      });
      setAttendees(data.items);
      setTotal(data.pagination.total);
      setTotalPages(data.pagination.totalPages);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setForbiddenError(err.message);
      }
      const msg = err instanceof Error ? err.message : "Failed to load attendees";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendees(page);
  }, [page, pageSize, regTypeFilter, sortBy, sortOrder, canView]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadAttendees(1);
  };

  // Open Details Modal
  const openDetails = async (attendee: ApiAttendee) => {
    setSelectedAttendee(attendee);
    setDetailTab("overview");
    setDetailData(null);
    setActivityData(null);
    setDetailLoading(true);
    try {
      const [detailRes, activityRes] = await Promise.all([
        api.getAttendee(attendee.id),
        api.getAttendeeActivity(attendee.id, 1, 50).catch(() => null),
      ]);
      setDetailData(detailRes);
      setActivityData(activityRes);
    } catch (err: unknown) {
      toast("Failed to load attendee details", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  // Open Add Modal
  const openAdd = () => {
    setCreateForm({
      orderId: "",
      name: "",
      company: "",
      contactNo: "",
      registrationType: "",
      email: "",
      mealPreference: undefined,
    });
    setCreateError(null);
    setCreateOpen(true);
  };

  // Submit Create Attendee
  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const orderId = createForm.orderId.trim();
    const name = createForm.name.trim();

    if (!orderId || !name) {
      setCreateError("Order ID and Name are required.");
      return;
    }

    setCreateLoading(true);
    try {
      await api.createAttendee({
        ...createForm,
        orderId,
        name,
        company: createForm.company?.trim() || undefined,
        contactNo: createForm.contactNo?.trim() || undefined,
        registrationType: createForm.registrationType?.trim() || undefined,
        email: createForm.email?.trim() || undefined,
        mealPreference: createForm.mealPreference || undefined,
      });
      toast("Attendee created successfully", "success");
      setCreateOpen(false);
      if (canView) {
        loadAttendees(1);
        refreshTotalAttendees();
      }
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 409) {
        setCreateError(`Order ID '${orderId}' already exists. Please choose a unique Order ID.`);
      } else {
        const msg = err instanceof Error ? err.message : "Failed to create attendee";
        setCreateError(msg);
      }
    } finally {
      setCreateLoading(false);
    }
  };

  // Open Edit Modal
  const openEdit = (attendee: ApiAttendee) => {
    setEditingAttendee(attendee);
    setEditForm({
      orderId: attendee.orderId,
      name: attendee.name,
      company: attendee.company || "",
      contactNo: attendee.contactNo || "",
      registrationType: attendee.registrationType || "",
      email: attendee.email || "",
      mealPreference: (attendee.mealPreference as MealPreference) || undefined,
    });
    setEditError(null);
  };

  // Submit Edit Attendee
  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAttendee) return;
    setEditError(null);

    const orderId = editForm.orderId?.trim();
    const name = editForm.name?.trim();

    if (!orderId || !name) {
      setEditError("Order ID and Name are required.");
      return;
    }

    setEditLoading(true);
    try {
      await api.updateAttendee(editingAttendee.id, {
        orderId,
        name,
        company: editForm.company?.trim() || null,
        contactNo: editForm.contactNo?.trim() || null,
        registrationType: editForm.registrationType?.trim() || null,
        email: editForm.email?.trim() || null,
        mealPreference: editForm.mealPreference || null,
      });
      toast("Attendee updated successfully", "success");
      setEditingAttendee(null);
      loadAttendees(page);
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 409) {
        setEditError(`Order ID '${orderId}' already exists for another attendee.`);
      } else {
        const msg = err instanceof Error ? err.message : "Failed to update attendee";
        setEditError(msg);
      }
    } finally {
      setEditLoading(false);
    }
  };

  // Delete Attendee
  const handleDelete = async (attendee: ApiAttendee) => {
    if (!window.confirm(`Are you sure you want to delete attendee ${attendee.name} (${attendee.orderId})?`)) {
      return;
    }

    setDeletingId(attendee.id);
    try {
      await api.deleteAttendee(attendee.id);
      toast("Attendee deleted successfully", "success");
      loadAttendees(page);
      refreshTotalAttendees();
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 409) {
        toast(
          "Attendee has check-in history and cannot be deleted; audit records must be preserved.",
          "error"
        );
      } else {
        const msg = err instanceof Error ? err.message : "Failed to delete attendee";
        toast(msg, "error");
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Filter Bar */}
      {(canView || canExport || canImport || canCreate) && (
        <div className="card p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {canView ? (
              <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    className="input pl-9"
                    placeholder="Search Order ID / Barcode, name, or phone..."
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
                Attendee actions available for your role
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {canView && (
                <>
                  <select
                    className="input !w-auto"
                    value={regTypeFilter}
                    onChange={(e) => {
                      setRegTypeFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by Registration Type"
                  >
                    <option value="">All Registration Types</option>
                    <option value="Volunteer">Volunteer</option>
                    <option value="ISA Member">ISA Member</option>
                    <option value="Delegate">Delegate</option>
                    <option value="Sponsors">Sponsors</option>
                  </select>

                  <select
                    className="input !w-auto"
                    value={`${sortBy}-${sortOrder}`}
                    onChange={(e) => {
                      const [sb, so] = e.target.value.split("-") as [
                        "createdAt" | "name" | "orderId" | "company",
                        "asc" | "desc"
                      ];
                      setSortBy(sb);
                      setSortOrder(so);
                      setPage(1);
                    }}
                    aria-label="Sort Attendees"
                  >
                    <option value="createdAt-desc">Newest First</option>
                    <option value="createdAt-asc">Oldest First</option>
                    <option value="name-asc">Name (A–Z)</option>
                    <option value="name-desc">Name (Z–A)</option>
                    <option value="orderId-asc">Order ID (Asc)</option>
                    <option value="orderId-desc">Order ID (Desc)</option>
                  </select>

                  <button
                    onClick={() => loadAttendees(page)}
                    className="btn inline-flex items-center gap-1.5"
                    title="Refresh list"
                    disabled={loading}
                  >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </>
              )}

              {canExport && (
                <button
                  type="button"
                  className="btn inline-flex items-center gap-1.5"
                  disabled={exportingExcel}
                  onClick={handleExportExcel}
                  title="Convert and export all attendees to Excel"
                >
                  {exportingExcel ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#9ef587]" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4 text-[#9ef587]" />
                  )}
                  Convert to Excel
                </button>
              )}

              {canImport && (
                <Link href="/import" className="btn inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#9ef587]" />
                  Import Excel
                </Link>
              )}

              {canCreate && (
                <button className="btn btn-primary inline-flex items-center gap-1.5" onClick={openAdd}>
                  <Plus className="h-4 w-4" />
                  Add Attendee
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Restricted / Error state */}
      {!canView || forbiddenError ? (
        <AccessDenied
          sectionName="Attendees Directory"
          message={
            forbiddenError ||
            "Viewing the attendees list requires the attendees:view permission."
          }
          showFallbackAction={!canCreate && !canExport}
        />
      ) : (
        <>
          {error && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200 backdrop-blur-md">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Attendees Table */}
          <div className="card overflow-hidden">
            <Table
              loading={loading}
              rows={attendees}
              rowKey={(a) => a.id}
              showSearch={false}
              showExport={false}
              showCount={false}
              empty="No attendees found matching your criteria."
              cols={[
                {
                  header: "Order ID / Barcode",
                  cell: (a) => (
                    <div>
                      <code className="rounded-lg border border-white/[0.08] bg-white/[0.06] px-2 py-0.5 text-xs font-mono font-semibold text-zinc-100">
                        {a.orderId}
                      </code>
                    </div>
                  ),
                },
                {
                  header: "Full Name & Company",
                  cell: (a) => (
                    <div>
                      <div className="font-semibold text-zinc-100">{a.name}</div>
                      {a.company ? <div className="text-xs text-zinc-400">{a.company}</div> : null}
                    </div>
                  ),
                },
                {
                  header: "Contact & Email",
                  cell: (a) => (
                    <div className="text-xs">
                      {a.contactNo ? <div className="text-zinc-200">{a.contactNo}</div> : null}
                      {a.email ? <div className="text-zinc-400">{a.email}</div> : null}
                      {!a.contactNo && !a.email ? <span className="text-zinc-500">—</span> : null}
                    </div>
                  ),
                },
                {
                  header: "Type",
                  cell: (a) => (
                    a.registrationType ? (
                      <span className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                        {a.registrationType}
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-500">—</span>
                    )
                  ),
                },
                {
                  header: "Meal",
                  cell: (a) => (
                    a.mealPreference ? (
                      <Badge value={a.mealPreference} />
                    ) : (
                      <span className="text-xs text-zinc-500">—</span>
                    )
                  ),
                },
                {
                  header: "Registered",
                  cell: (a) => (
                    <span className="text-xs text-zinc-400">{fmtDate(a.createdAt)}</span>
                  ),
                },
                {
                  header: "Actions",
                  cell: (a) => (
                    <div className="flex items-center gap-1.5">
                      <button
                        className="btn py-1 px-2.5 text-xs font-medium"
                        onClick={() => openDetails(a)}
                        title="View details & scan history"
                      >
                        View
                      </button>

                      {canUpdate && (
                        <button
                          className="btn py-1 px-2 text-xs"
                          onClick={() => openEdit(a)}
                          aria-label={`Edit ${a.name}`}
                          title="Edit attendee profile"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {canDelete && (
                        <button
                          className="btn py-1 px-2 text-xs border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          onClick={() => handleDelete(a)}
                          disabled={deletingId === a.id}
                          aria-label={`Delete ${a.name}`}
                          title="Delete attendee (only if no check-in history)"
                        >
                          {deletingId === a.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between border-t border-white/[0.07] px-4 py-3 text-sm text-zinc-400">
              <div>
                Showing <span className="font-medium text-zinc-100">{total > 0 ? (page - 1) * pageSize + 1 : 0}</span> to{" "}
                <span className="font-medium text-zinc-100">{Math.min(page * pageSize, total)}</span> of{" "}
                <span className="font-medium text-zinc-100">{total}</span> attendees
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs">
                  Rows:
                  <select
                    className="input !w-auto !py-1 text-xs"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                  >
                    {[10, 25, 50, 100].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex gap-1.5">
                  <button
                    className="btn py-1 px-3 text-xs"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    className="btn py-1 px-3 text-xs"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ---------------------------------------------------- */}
      {/* ADD ATTENDEE MODAL                                   */}
      {/* ---------------------------------------------------- */}
      {createOpen && (
        <Modal
          title="Add New Attendee"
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
                <label className="label" htmlFor="att-order">
                  Order ID / Barcode *
                </label>
                <input
                  id="att-order"
                  className="input font-mono font-medium"
                  placeholder="e.g. ORD-00001"
                  maxLength={100}
                  value={createForm.orderId}
                  onChange={(e) => setCreateForm({ ...createForm, orderId: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="att-name">
                  Full Name *
                </label>
                <input
                  id="att-name"
                  className="input"
                  placeholder="e.g. Asha Sharma"
                  maxLength={255}
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="att-comp">
                  Company / Organization
                </label>
                <input
                  id="att-comp"
                  className="input"
                  placeholder="e.g. Example Co"
                  maxLength={255}
                  value={createForm.company || ""}
                  onChange={(e) => setCreateForm({ ...createForm, company: e.target.value })}
                />
              </div>

              <div>
                <label className="label" htmlFor="att-phone">
                  Contact Number
                </label>
                <input
                  id="att-phone"
                  className="input"
                  placeholder="e.g. 9876543210"
                  maxLength={50}
                  value={createForm.contactNo || ""}
                  onChange={(e) => setCreateForm({ ...createForm, contactNo: e.target.value })}
                />
              </div>

              <div>
                <label className="label" htmlFor="att-reg">
                  Registration Type
                </label>
                <input
                  id="att-reg"
                  className="input"
                  placeholder="e.g. Volunteer, ISA Member, Delegate, Sponsors"
                  maxLength={100}
                  value={createForm.registrationType || ""}
                  onChange={(e) => setCreateForm({ ...createForm, registrationType: e.target.value })}
                  list="reg-type-options"
                />
              </div>

              <div>
                <label className="label" htmlFor="att-email">
                  Email Address
                </label>
                <input
                  id="att-email"
                  type="email"
                  className="input"
                  placeholder="e.g. asha@example.com"
                  maxLength={255}
                  value={createForm.email || ""}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="att-meal">
                  Meal Preference
                </label>
                <select
                  id="att-meal"
                  className="input"
                  value={createForm.mealPreference || ""}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      mealPreference: (e.target.value as MealPreference) || undefined,
                    })
                  }
                >
                  <option value="">Not Specified</option>
                  <option value="VEG">Vegetarian (VEG)</option>
                  <option value="NON_VEG">Non-Vegetarian (NON_VEG)</option>
                </select>
              </div>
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
                    Create Attendee
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* EDIT ATTENDEE MODAL                                  */}
      {/* ---------------------------------------------------- */}
      {editingAttendee && (
        <Modal
          title={`Edit Attendee · ${editingAttendee.name}`}
          onClose={() => {
            if (!editLoading) setEditingAttendee(null);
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
                <label className="label" htmlFor="edit-att-order">
                  Order ID / Barcode *
                </label>
                <input
                  id="edit-att-order"
                  className="input font-mono font-medium"
                  maxLength={100}
                  value={editForm.orderId || ""}
                  onChange={(e) => setEditForm({ ...editForm, orderId: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-att-name">
                  Full Name *
                </label>
                <input
                  id="edit-att-name"
                  className="input"
                  maxLength={255}
                  value={editForm.name || ""}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-att-comp">
                  Company / Organization
                </label>
                <input
                  id="edit-att-comp"
                  className="input"
                  maxLength={255}
                  value={editForm.company || ""}
                  onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-att-phone">
                  Contact Number
                </label>
                <input
                  id="edit-att-phone"
                  className="input"
                  maxLength={50}
                  value={editForm.contactNo || ""}
                  onChange={(e) => setEditForm({ ...editForm, contactNo: e.target.value })}
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-att-reg">
                  Registration Type
                </label>
                <input
                  id="edit-att-reg"
                  className="input"
                  placeholder="e.g. Volunteer, ISA Member, Delegate, Sponsors"
                  maxLength={100}
                  value={editForm.registrationType || ""}
                  onChange={(e) => setEditForm({ ...editForm, registrationType: e.target.value })}
                  list="reg-type-options"
                />
              </div>

              <datalist id="reg-type-options">
                <option value="Volunteer" />
                <option value="ISA Member" />
                <option value="Delegate" />
                <option value="Sponsors" />
              </datalist>

              <div>
                <label className="label" htmlFor="edit-att-email">
                  Email Address
                </label>
                <input
                  id="edit-att-email"
                  type="email"
                  className="input"
                  maxLength={255}
                  value={editForm.email || ""}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="edit-att-meal">
                  Meal Preference
                </label>
                <select
                  id="edit-att-meal"
                  className="input"
                  value={editForm.mealPreference || ""}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      mealPreference: (e.target.value as MealPreference) || null,
                    })
                  }
                >
                  <option value="">Not Specified</option>
                  <option value="VEG">Vegetarian (VEG)</option>
                  <option value="NON_VEG">Non-Vegetarian (NON_VEG)</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={editLoading}
                onClick={() => setEditingAttendee(null)}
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
      {/* DETAILS & SCAN HISTORY MODAL                         */}
      {/* ---------------------------------------------------- */}
      {selectedAttendee && (
        <Modal
          wide
          title={`${selectedAttendee.name} (${selectedAttendee.orderId})`}
          onClose={() => setSelectedAttendee(null)}
        >
          <div className="space-y-5">
            {/* Tabs */}
            <div className="flex border-b border-white/[0.08]">
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  detailTab === "overview"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setDetailTab("overview")}
              >
                Attendee Profile
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  detailTab === "entries"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setDetailTab("entries")}
              >
                Accepted Scans ({detailData?.entryStats?.totalEntries ?? 0})
              </button>
              <button
                className={`py-2 px-4 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  detailTab === "rejected"
                    ? "border-[#9ef587] text-[#9ef587] font-semibold"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
                onClick={() => setDetailTab("rejected")}
              >
                Rejected Attempts ({activityData?.rejectedAttempts?.length ?? 0})
              </button>
            </div>

            {detailLoading ? (
              <BrandLoader compact label="Loading attendee activity..." />
            ) : detailTab === "overview" ? (
              <div className="space-y-4">
                <Detail
                  rows={[
                    ["Order ID / Barcode", <code key="o" className="font-mono text-xs">{selectedAttendee.orderId}</code>],
                    ["Full Name", selectedAttendee.name],
                    ["Company", selectedAttendee.company || "—"],
                    ["Contact Number", selectedAttendee.contactNo || "—"],
                    ["Email Address", selectedAttendee.email || "—"],
                    ["Registration Type", selectedAttendee.registrationType || "Standard"],
                    ["Meal Preference", selectedAttendee.mealPreference ? <Badge key="m" value={selectedAttendee.mealPreference} /> : "—"],
                    ["Registered On", fmtDate(selectedAttendee.createdAt)],
                    ["UUID", <span key="u" className="font-mono text-xs text-zinc-400">{selectedAttendee.id}</span>],
                  ]}
                />

                {/* Entry Statistics */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Check-in Statistics
                  </h4>
                  <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <span className="text-xs text-zinc-500">Total Entries</span>
                      <p className="text-xl font-bold text-white tabular-nums">
                        {detailData?.entryStats?.totalEntries ?? 0}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-zinc-500">First Entry</span>
                      <p className="text-xs font-medium text-zinc-200 mt-1">
                        {detailData?.entryStats?.firstEntryAt ? fmtTime(detailData.entryStats.firstEntryAt) : "Never"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-zinc-500">Last Entry</span>
                      <p className="text-xs font-medium text-zinc-200 mt-1">
                        {detailData?.entryStats?.lastEntryAt ? fmtTime(detailData.entryStats.lastEntryAt) : "Never"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : detailTab === "entries" ? (
              <div className="space-y-2">
                <div className="max-h-72 overflow-y-auto rounded-2xl">
                  <Table
                    rows={detailData?.recentEntries || activityData?.entries?.items || []}
                    rowKey={(e) => e.id}
                    collapsibleToolbar
                    headerTitle={
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Accepted Scans
                      </span>
                    }
                    empty="No accepted entries recorded for this attendee."
                    cols={[
                      { header: "Time", cell: (e) => fmtTime(e.scannedAt) },
                      {
                        header: "Event",
                        cell: (e) =>
                          e.eventName ||
                          (e.eventId ? eventNameById.get(e.eventId) : undefined) ||
                          "—",
                      },
                      { header: "Counter", cell: (e) => e.counterId },
                      { header: "Device", cell: (e) => e.deviceId },
                      { header: "Operator", cell: (e) => e.operator },
                    ]}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="max-h-72 overflow-y-auto rounded-2xl">
                  <Table
                    rows={activityData?.rejectedAttempts || []}
                    rowKey={(a) => a.id}
                    collapsibleToolbar
                    headerTitle={
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Rejected Attempts
                      </span>
                    }
                    empty="No rejected attempts recorded for this attendee."
                    cols={[
                      { header: "Time", cell: (a) => fmtTime(a.attemptedAt) },
                      { header: "Status", cell: (a) => <Badge value={a.status} /> },
                      { header: "Reason", cell: (a) => a.rejectionReason || "—" },
                      { header: "Counter", cell: (a) => a.counterId },
                      { header: "Device", cell: (a) => a.deviceId },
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
