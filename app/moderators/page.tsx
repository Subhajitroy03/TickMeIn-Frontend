"use client";

import { useEffect, useState, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Modal } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import type { ApiModerator } from "@/lib/types";
import * as api from "@/lib/api";

export default function ModeratorsPage() {
  const router = useRouter();
  const { toast, admin } = useApp();

  const isModerator = admin?.role?.toLowerCase() === "moderator";

  useEffect(() => {
    if (isModerator) {
      router.replace("/");
    }
  }, [isModerator, router]);

  // Data state
  const [moderators, setModerators] = useState<ApiModerator[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [createIdentifier, setCreateIdentifier] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createConfirmPassword, setCreateConfirmPassword] = useState("");
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Modal State
  const [editingMod, setEditingMod] = useState<ApiModerator | null>(null);
  const [editIdentifier, setEditIdentifier] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editConfirmPassword, setEditConfirmPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Modal State
  const [deletingMod, setDeletingMod] = useState<ApiModerator | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Fetch moderators
  async function loadModerators(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await api.listModerators();
      setModerators(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load moderators";
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadModerators();
  }, []);

  // Filtered moderators
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return moderators;
    return moderators.filter((m) => {
      const idStr = (m.email || m.loginId || "").toLowerCase();
      return idStr.includes(q);
    });
  }, [moderators, search]);

  // Copy identifier
  function handleCopy(text: string) {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  }

  // Handle Create Moderator
  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateError(null);

    const trimmed = createIdentifier.trim();
    if (!trimmed) {
      setCreateError("Email or Login ID is required.");
      return;
    }
    if (trimmed.length > 100) {
      setCreateError("Identifier cannot exceed 100 characters.");
      return;
    }
    if (createPassword.length < 8) {
      setCreateError("Password must be at least 8 characters long.");
      return;
    }
    if (createPassword.length > 256) {
      setCreateError("Password cannot exceed 256 characters.");
      return;
    }
    if (createPassword !== createConfirmPassword) {
      setCreateError("Passwords do not match.");
      return;
    }

    setCreateLoading(true);
    try {
      const newMod = await api.createModerator({
        email: trimmed,
        loginId: trimmed,
        password: createPassword,
      });

      setModerators((prev) => [newMod, ...prev]);
      const displayName = newMod.email || newMod.loginId || trimmed;
      toast(`Moderator "${displayName}" created successfully`, "success");
      setCreateOpen(false);
      setCreateIdentifier("");
      setCreatePassword("");
      setCreateConfirmPassword("");
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 409 || err.code === "DUPLICATE_MODERATOR_LOGIN_ID") {
          setCreateError(`The identifier "${trimmed}" is already in use. Please choose another.`);
        } else if (err.status === 422) {
          setCreateError(err.message || "Validation failed. Please check the entered data.");
        } else {
          setCreateError(err.message || "Failed to create moderator account.");
        }
      } else {
        setCreateError(err instanceof Error ? err.message : "Failed to create moderator account.");
      }
    } finally {
      setCreateLoading(false);
    }
  }

  // Open Edit Modal
  function openEdit(mod: ApiModerator) {
    setEditingMod(mod);
    setEditIdentifier(mod.email || mod.loginId || "");
    setEditPassword("");
    setEditConfirmPassword("");
    setShowEditPassword(false);
    setEditError(null);
  }

  // Handle Update Moderator
  async function handleUpdate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingMod) return;
    setEditError(null);

    const trimmed = editIdentifier.trim();
    const currentId = editingMod.email || editingMod.loginId || "";
    const payload: { email?: string; loginId?: string; password?: string } = {};

    if (trimmed && trimmed !== currentId) {
      if (trimmed.length > 100) {
        setEditError("Identifier cannot exceed 100 characters.");
        return;
      }
      payload.email = trimmed;
      payload.loginId = trimmed;
    }

    if (editPassword) {
      if (editPassword.length < 8) {
        setEditError("New password must be at least 8 characters long.");
        return;
      }
      if (editPassword.length > 256) {
        setEditError("New password cannot exceed 256 characters.");
        return;
      }
      if (editPassword !== editConfirmPassword) {
        setEditError("Passwords do not match.");
        return;
      }
      payload.password = editPassword;
    }

    if (!payload.email && !payload.loginId && !payload.password) {
      setEditError("No changes were made.");
      return;
    }

    setEditLoading(true);
    try {
      const updated = await api.updateModerator(editingMod.id, payload);
      setModerators((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      const displayName = updated.email || updated.loginId || trimmed || "Moderator";
      toast(`Moderator "${displayName}" updated successfully`, "success");
      setEditingMod(null);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 409 || err.code === "DUPLICATE_MODERATOR_LOGIN_ID") {
          setEditError(`The identifier "${trimmed}" is already taken by another moderator.`);
        } else if (err.status === 404) {
          setEditError("Moderator not found. It may have been deleted.");
        } else if (err.status === 422) {
          setEditError(err.message || "Validation failed. Please check the entered data.");
        } else {
          setEditError(err.message || "Failed to update moderator.");
        }
      } else {
        setEditError(err instanceof Error ? err.message : "Failed to update moderator.");
      }
    } finally {
      setEditLoading(false);
    }
  }

  // Handle Delete Moderator
  async function handleDelete() {
    if (!deletingMod) return;
    setDeleteError(null);
    setDeleteLoading(true);

    try {
      await api.deleteModerator(deletingMod.id);
      setModerators((prev) => prev.filter((m) => m.id !== deletingMod.id));
      const displayName = deletingMod.email || deletingMod.loginId || "Moderator";
      toast(`Moderator "${displayName}" deleted`, "success");
      setDeletingMod(null);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 404) {
          setDeleteError("Moderator account not found or already deleted.");
        } else {
          setDeleteError(err.message || "Failed to delete moderator account.");
        }
      } else {
        setDeleteError(err instanceof Error ? err.message : "Failed to delete moderator account.");
      }
    } finally {
      setDeleteLoading(false);
    }
  }

  if (isModerator) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Moderator Accounts</h2>
          <p className="mt-1 text-sm text-slate-500">
            Create and manage moderator accounts. Moderators can log in via the main portal and manage event check-ins.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => loadModerators(true)}
            disabled={loading || refreshing}
            title="Refresh list"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setCreateIdentifier("");
              setCreatePassword("");
              setCreateConfirmPassword("");
              setShowCreatePassword(false);
              setCreateError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Moderator
          </button>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1">
            <p className="font-semibold">Error loading moderators</p>
            <p className="mt-0.5">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => loadModerators()}
            className="text-xs font-semibold text-red-700 underline hover:text-red-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search and stats bar */}
      <div className="card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Email or Login ID..."
              className="input pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="h-4 w-4 text-slate-400" />
            <span>
              {filtered.length} {filtered.length === 1 ? "moderator" : "moderators"}
              {search.trim() ? " found" : " total"}
            </span>
          </div>
        </div>
      </div>

      {/* Moderators Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75">
                <th scope="col" className="th">
                  Email / Login ID
                </th>
                <th scope="col" className="th">
                  Role
                </th>
                <th scope="col" className="th">
                  Created Date
                </th>
                <th scope="col" className="th">
                  Last Updated
                </th>
                <th scope="col" className="th text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="td">
                      <div className="h-4 w-32 rounded bg-slate-200" />
                    </td>
                    <td className="td">
                      <div className="h-4 w-16 rounded bg-slate-200" />
                    </td>
                    <td className="td">
                      <div className="h-4 w-28 rounded bg-slate-200" />
                    </td>
                    <td className="td">
                      <div className="h-4 w-28 rounded bg-slate-200" />
                    </td>
                    <td className="td text-right">
                      <div className="ml-auto h-7 w-16 rounded bg-slate-200" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <UserCheck className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-slate-900">
                      {search.trim() ? "No moderators match your search" : "No moderators registered yet"}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {search.trim()
                        ? `No moderator found matching "${search}". Try another query.`
                        : "Click 'Add Moderator' to create the first moderator account."}
                    </p>
                    {!search.trim() && (
                      <div className="mt-4">
                        <button
                          type="button"
                          className="btn btn-primary text-xs"
                          onClick={() => {
                            setCreateIdentifier("");
                            setCreatePassword("");
                            setCreateConfirmPassword("");
                            setCreateError(null);
                            setCreateOpen(true);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Moderator
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((mod) => {
                  const identifier = mod.email || mod.loginId || "—";
                  const initials = (identifier !== "—" ? identifier.slice(0, 2) : "MO").toUpperCase();

                  return (
                    <tr key={mod.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="td font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                            {initials}
                          </div>
                          <span className="font-mono text-xs font-semibold">{identifier}</span>
                          {identifier !== "—" && (
                            <button
                              type="button"
                              onClick={() => handleCopy(identifier)}
                              className="text-slate-400 hover:text-slate-600 focus:outline-none"
                              title="Copy identifier"
                            >
                              {copiedId === identifier ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="td">
                        <Badge value={mod.role || "moderator"} />
                      </td>
                      <td className="td text-slate-500">{fmtTime(mod.createdAt)}</td>
                      <td className="td text-slate-500">{fmtTime(mod.updatedAt)}</td>
                      <td className="td text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(mod)}
                            className="btn !px-2.5 !py-1 text-xs text-slate-700 hover:bg-slate-100"
                            title="Edit moderator"
                          >
                            <Pencil className="h-3.5 w-3.5 text-slate-500" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingMod(mod);
                              setDeleteError(null);
                            }}
                            className="btn !px-2.5 !py-1 text-xs text-red-600 hover:bg-red-50"
                            title="Delete moderator"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE MODERATOR MODAL */}
      {createOpen && (
        <Modal
          title="Add Moderator"
          onClose={() => {
            if (!createLoading) setCreateOpen(false);
          }}
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <p className="text-xs text-slate-500">
              Create credentials for an event moderator. They will use this email or identifier and password to log in.
            </p>

            {createError && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{createError}</span>
              </div>
            )}

            <div>
              <label className="label font-medium text-slate-700" htmlFor="newIdentifier">
                Email / Login ID <span className="text-red-500">*</span>
              </label>
              <input
                id="newIdentifier"
                type="text"
                className="input"
                placeholder="e.g. moderator@example.com or MOD_01"
                value={createIdentifier}
                onChange={(e) => setCreateIdentifier(e.target.value)}
                maxLength={100}
                required
                disabled={createLoading}
                autoFocus
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Identifier between 1 and 100 characters.
              </p>
            </div>

            <div>
              <label className="label font-medium text-slate-700" htmlFor="newPassword">
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="newPassword"
                  type={showCreatePassword ? "text" : "password"}
                  className="input pr-10"
                  placeholder="Minimum 8 characters"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  minLength={8}
                  maxLength={256}
                  required
                  disabled={createLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((p) => !p)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showCreatePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="label font-medium text-slate-700" htmlFor="newConfirmPassword">
                Confirm Password <span className="text-red-500">*</span>
              </label>
              <input
                id="newConfirmPassword"
                type={showCreatePassword ? "text" : "password"}
                className="input"
                placeholder="Re-enter password"
                value={createConfirmPassword}
                onChange={(e) => setCreateConfirmPassword(e.target.value)}
                minLength={8}
                maxLength={256}
                required
                disabled={createLoading}
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCreateOpen(false)}
                disabled={createLoading}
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
                    <UserCheck className="h-4 w-4" />
                    Create Moderator
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT MODERATOR MODAL */}
      {editingMod && (
        <Modal
          title={`Edit Moderator (${editingMod.email || editingMod.loginId || "Account"})`}
          onClose={() => {
            if (!editLoading) setEditingMod(null);
          }}
        >
          <form onSubmit={handleUpdate} className="space-y-4">
            <p className="text-xs text-slate-500">
              Update the moderator&apos;s email or Login ID, or assign a new password. Leave password blank to keep unchanged.
            </p>

            {editError && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{editError}</span>
              </div>
            )}

            <div>
              <label className="label font-medium text-slate-700" htmlFor="editIdentifier">
                Email / Login ID
              </label>
              <input
                id="editIdentifier"
                type="text"
                className="input"
                value={editIdentifier}
                onChange={(e) => setEditIdentifier(e.target.value)}
                maxLength={100}
                required
                disabled={editLoading}
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                <span>Change Password (Optional)</span>
              </div>

              <div>
                <label className="label text-xs text-slate-600" htmlFor="editPassword">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="editPassword"
                    type={showEditPassword ? "text" : "password"}
                    className="input pr-10 text-xs"
                    placeholder="Leave blank to keep unchanged"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    minLength={8}
                    maxLength={256}
                    disabled={editLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((p) => !p)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showEditPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {editPassword && (
                <div>
                  <label className="label text-xs text-slate-600" htmlFor="editConfirmPassword">
                    Confirm New Password
                  </label>
                  <input
                    id="editConfirmPassword"
                    type={showEditPassword ? "text" : "password"}
                    className="input text-xs"
                    placeholder="Re-enter new password"
                    value={editConfirmPassword}
                    onChange={(e) => setEditConfirmPassword(e.target.value)}
                    minLength={8}
                    maxLength={256}
                    disabled={editLoading}
                    required={Boolean(editPassword)}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditingMod(null)}
                disabled={editLoading}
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

      {/* DELETE CONFIRMATION MODAL */}
      {deletingMod && (
        <Modal
          title="Delete Moderator Account"
          onClose={() => {
            if (!deleteLoading) setDeletingMod(null);
          }}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50/80 p-3.5 text-sm text-red-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">Are you sure you want to delete this moderator?</p>
                <p className="mt-1 text-xs text-red-800">
                  Moderator <strong className="font-mono">{deletingMod.email || deletingMod.loginId || deletingMod.id}</strong> will be permanently deleted and will no longer be able to log in to the portal.
                </p>
              </div>
            </div>

            {deleteError && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeletingMod(null)}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn bg-red-600 text-white hover:bg-red-700"
                onClick={handleDelete}
                disabled={deleteLoading}
              >
                {deleteLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Delete Moderator
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}