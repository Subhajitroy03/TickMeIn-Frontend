"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MonitorSmartphone,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCog,
  Users,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, Modal, Table } from "@/components/ui";
import * as api from "@/lib/api";
import { fmtTime } from "@/lib/format";
import {
  canAssignRole,
  canGrantPermission,
  extractPermissionCodes,
  extractRolePermissionIds,
  formatSectionLabel,
  hasPermission,
  isRootAdmin,
  isSystemRole,
  SECTION_ORDER,
} from "@/lib/permissions";
import type {
  AdminRoleSummary,
  AdminUser,
  ApiAdminUser,
  ApiPermission,
  ApiRole,
} from "@/lib/types";

type ActiveTab = "roles" | "users";

const ACTION_ORDER = [
  "view",
  "create",
  "update",
  "restore",
  "delete",
  "configure",
  "manage_fields",
  "generate_ids",
  "import",
  "export",
  "manage",
] as const;

function sortActions(aAction: string, bAction: string): number {
  const aKey = aAction.toLowerCase();
  const bKey = bAction.toLowerCase();
  const idxA = ACTION_ORDER.indexOf(aKey as (typeof ACTION_ORDER)[number]);
  const idxB = ACTION_ORDER.indexOf(bKey as (typeof ACTION_ORDER)[number]);
  if (idxA !== -1 && idxB !== -1) return idxA - idxB;
  if (idxA !== -1) return -1;
  if (idxB !== -1) return 1;
  return aKey.localeCompare(bKey);
}

function formatActionLabel(action: string): string {
  const trimmed = action.trim();
  if (!trimmed) return "";
  if (trimmed === "*") return "All Actions";
  if (trimmed.toLowerCase() === "generate_ids") return "Generate IDs";
  return trimmed
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getSectionIcon(section: string) {
  switch (section.toLowerCase()) {
    case "attendees":
      return Users;
    case "counters":
      return MonitorSmartphone;
    case "events":
      return CalendarDays;
    case "reports":
      return BarChart3;
    case "roles":
      return Shield;
    case "users":
      return UserCog;
    default:
      return Shield;
  }
}

function groupPermissionsBySection(
  permissions: ApiPermission[]
): { section: string; label: string; items: ApiPermission[] }[] {
  const map = new Map<string, ApiPermission[]>();
  for (const perm of permissions) {
    const key = (perm.section || "other").toLowerCase();
    const list = map.get(key) || [];
    list.push(perm);
    map.set(key, list);
  }

  const orderedSections = Array.from(map.keys()).sort((a, b) => {
    const idxA = SECTION_ORDER.indexOf(a as (typeof SECTION_ORDER)[number]);
    const idxB = SECTION_ORDER.indexOf(b as (typeof SECTION_ORDER)[number]);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  return orderedSections.map((section) => ({
    section,
    label: formatSectionLabel(section),
    items: (map.get(section) || []).slice().sort((a, b) => sortActions(a.action, b.action)),
  }));
}

function summarizeRoleSections(
  permissions: Array<ApiPermission | string> | undefined,
  catalog: ApiPermission[]
): { section: string; label: string; count: number }[] {
  const codes = extractPermissionCodes(permissions);
  if (codes.length === 0) return [];
  if (codes.includes("*")) {
    return [{ section: "*", label: "Full Access", count: catalog.length || 1 }];
  }

  const counts = new Map<string, number>();
  for (const code of codes) {
    const [sec] = code.split(":");
    const key = (sec || "other").toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => {
      const idxA = SECTION_ORDER.indexOf(a as (typeof SECTION_ORDER)[number]);
      const idxB = SECTION_ORDER.indexOf(b as (typeof SECTION_ORDER)[number]);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([section, count]) => ({
      section,
      label: formatSectionLabel(section),
      count,
    }));
}

function RoleAccessHoverCard({
  role,
  anchorRect,
  permissionsCatalog,
}: {
  role: ApiRole | AdminRoleSummary;
  anchorRect: DOMRect;
  permissionsCatalog: ApiPermission[];
}) {
  if (typeof document === "undefined") return null;

  const codes = extractPermissionCodes(role.permissions);
  const summary = summarizeRoleSections(role.permissions, permissionsCatalog);
  const sys = isSystemRole(role);

  const cardWidth = 316;
  const estHeight = Math.min(340, 108 + Math.ceil(Math.max(1, summary.length) / 2) * 34);
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left: number;
  let top: number;

  if (anchorRect.right + 12 + cardWidth <= vw - 12) {
    left = anchorRect.right + 12;
    top = Math.max(12, Math.min(anchorRect.top - 8, vh - estHeight - 12));
  } else if (anchorRect.left - 12 - cardWidth >= 12) {
    left = anchorRect.left - 12 - cardWidth;
    top = Math.max(12, Math.min(anchorRect.top - 8, vh - estHeight - 12));
  } else {
    left = Math.max(12, Math.min(anchorRect.left, vw - cardWidth - 12));
    const spaceBelow = vh - anchorRect.bottom - 12;
    top =
      spaceBelow >= estHeight
        ? anchorRect.bottom + 8
        : Math.max(12, anchorRect.top - estHeight - 8);
  }

  return createPortal(
    <div
      style={{ position: "fixed", left, top, width: cardWidth }}
      className="pointer-events-none z-[85] rounded-2xl border border-white/15 bg-[#0c1610]/95 p-3.5 shadow-[0_22px_55px_rgba(0,0,0,0.9),0_0_0_1px_rgba(158,245,135,0.1)] backdrop-blur-xl"
      role="tooltip"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-white">
              {role.name}
            </span>
            {sys && <Badge value="System" />}
          </div>
          {role.description && (
            <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-400">
              {role.description}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-full border border-emerald-400/25 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-[#9ef587] tabular-nums">
          {codes.length} {codes.length === 1 ? "grant" : "grants"}
        </span>
      </div>

      <div className="mt-3 border-t border-white/[0.08] pt-2.5">
        {summary.length === 0 ? (
          <p className="text-[11px] italic text-zinc-500">
            No permissions assigned to this role.
          </p>
        ) : (
          <div
            className={`grid gap-1.5 ${
              summary.length === 1 ? "grid-cols-1" : "grid-cols-2"
            }`}
          >
            {summary.map((sec) => {
              const SectionIcon = getSectionIcon(sec.section);
              return (
                <div
                  key={sec.section}
                  className="flex items-center justify-between gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-2 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <SectionIcon className="h-3 w-3 shrink-0 text-[#9ef587]" />
                    <span className="truncate text-[11px] font-medium text-zinc-200">
                      {sec.label}
                    </span>
                  </div>
                  <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#9ef587] tabular-nums">
                    {sec.count}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function RoleSelect({
  id,
  roles,
  value,
  onChange,
  disabled = false,
  currentUserRoleId,
  admin,
  permissionsCatalog,
  placeholder = "Select a role...",
}: {
  id: string;
  roles: ApiRole[];
  value: string;
  onChange: (roleId: string) => void;
  disabled?: boolean;
  currentUserRoleId?: string;
  admin: AdminUser | null;
  permissionsCatalog: ApiPermission[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    role: ApiRole;
    rect: DOMRect;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedRole = roles.find((r) => r.id === value) || null;

  const updateMenuPos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(rect.width, vw - 16);
    const left = Math.max(8, Math.min(rect.left, vw - width - 8));
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;

    if (spaceBelow >= 180 || spaceBelow >= spaceAbove) {
      setMenuPos({
        left,
        width,
        top: rect.bottom + 6,
        maxHeight: Math.max(140, Math.min(260, spaceBelow)),
      });
    } else {
      setMenuPos({
        left,
        width,
        bottom: vh - rect.top + 6,
        maxHeight: Math.max(140, Math.min(260, spaceAbove)),
      });
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    updateMenuPos();

    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setHoverInfo(null);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        setHoverInfo(null);
      }
    };

    window.addEventListener("resize", updateMenuPos);
    window.addEventListener("scroll", updateMenuPos, true);
    document.addEventListener("mousedown", onDocMouseDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("resize", updateMenuPos);
      window.removeEventListener("scroll", updateMenuPos, true);
      document.removeEventListener("mousedown", onDocMouseDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, updateMenuPos]);

  return (
    <div
      className="relative"
      onMouseEnter={(e) => {
        if (!open && selectedRole) {
          setHoverInfo({
            role: selectedRole,
            rect: e.currentTarget.getBoundingClientRect(),
          });
        }
      }}
      onMouseLeave={() => {
        if (!open) setHoverInfo(null);
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setHoverInfo(null);
        }}
        className="input flex items-center justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          {selectedRole ? (
            <>
              <span className="truncate font-medium text-zinc-100">
                {selectedRole.name}
              </span>
              {isSystemRole(selectedRole) && <Badge value="System" />}
            </>
          ) : (
            <span className="truncate text-zinc-500">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? "rotate-180 text-[#9ef587]" : ""
          }`}
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: "fixed",
              left: menuPos.left,
              width: menuPos.width,
              top: menuPos.top,
              bottom: menuPos.bottom,
              maxHeight: menuPos.maxHeight,
            }}
            onMouseLeave={() => setHoverInfo(null)}
            className="z-[75] overflow-y-auto rounded-2xl border border-white/15 bg-[#0c1610]/95 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.88),0_0_0_1px_rgba(158,245,135,0.08)] backdrop-blur-xl"
          >
            {roles.map((r) => {
              const assignable = canAssignRole(admin, r, permissionsCatalog);
              const isCurrent = Boolean(currentUserRoleId && r.id === currentUserRoleId);
              const optionDisabled = !assignable && !isCurrent;
              const isSelected = r.id === value;

              return (
                <button
                  key={r.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={optionDisabled}
                  onMouseEnter={(e) =>
                    setHoverInfo({
                      role: r,
                      rect: e.currentTarget.getBoundingClientRect(),
                    })
                  }
                  onClick={() => {
                    if (optionDisabled) return;
                    onChange(r.id);
                    setOpen(false);
                    setHoverInfo(null);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                    optionDisabled
                      ? "cursor-not-allowed text-zinc-500 opacity-55"
                      : isSelected
                      ? "bg-[#9ef587]/15 text-white"
                      : "text-zinc-200 hover:bg-white/[0.07]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-medium">{r.name}</span>
                      {isSystemRole(r) && <Badge value="System" />}
                    </div>
                    {optionDisabled && (
                      <span className="mt-0.5 block text-[10px] text-amber-300">
                        Exceeds your permissions
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#9ef587]" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}

      {hoverInfo && (
        <RoleAccessHoverCard
          role={hoverInfo.role}
          anchorRect={hoverInfo.rect}
          permissionsCatalog={permissionsCatalog}
        />
      )}
    </div>
  );
}

function HoverableRoleBadge({
  role,
  fallbackRoleId,
  rolesList,
  permissionsCatalog,
}: {
  role: AdminRoleSummary | null | undefined;
  fallbackRoleId?: string;
  rolesList: ApiRole[];
  permissionsCatalog: ApiPermission[];
}) {
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const resolvedRole =
    rolesList.find((r) => r.id === (role?.id || fallbackRoleId)) || role;

  return (
    <div
      className="inline-flex items-center gap-1.5"
      onMouseEnter={(e) => {
        if (resolvedRole) {
          setAnchorRect(e.currentTarget.getBoundingClientRect());
        }
      }}
      onMouseLeave={() => setAnchorRect(null)}
    >
      <span className={resolvedRole ? "cursor-default" : undefined}>
        <Badge value={role?.name || "No Role"} />
      </span>
      {isSystemRole(role) && <Badge value="System" />}
      {anchorRect && resolvedRole && (
        <RoleAccessHoverCard
          role={resolvedRole}
          anchorRect={anchorRect}
          permissionsCatalog={permissionsCatalog}
        />
      )}
    </div>
  );
}

export default function AccountRolesPage() {
  const { toast, admin, refreshProfile } = useApp();

  const rootAdmin = isRootAdmin(admin);
  const canViewRoles = hasPermission(admin, "roles:view");
  const canManageRoles = hasPermission(admin, "roles:manage");
  const canViewUsers = hasPermission(admin, "users:view");
  const canManageUsers = hasPermission(admin, "users:manage");

  const hasRolesTab = canViewRoles || canManageRoles;
  const hasUsersTab = canViewUsers || canManageUsers;

  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    hasRolesTab ? "roles" : "users"
  );

  useEffect(() => {
    if (activeTab === "roles" && !hasRolesTab && hasUsersTab) {
      setActiveTab("users");
    } else if (activeTab === "users" && !hasUsersTab && hasRolesTab) {
      setActiveTab("roles");
    }
  }, [activeTab, hasRolesTab, hasUsersTab]);

  // Catalog, Roles & Users state
  const [permissionsCatalog, setPermissionsCatalog] = useState<ApiPermission[]>([]);
  const [roles, setRoles] = useState<ApiRole[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [rolesRefreshing, setRolesRefreshing] = useState(false);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [rolesForbidden, setRolesForbidden] = useState(false);

  const [users, setUsers] = useState<ApiAdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersRefreshing, setUsersRefreshing] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [usersForbidden, setUsersForbidden] = useState(false);

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Role Modals state
  const [inspectRole, setInspectRole] = useState<ApiRole | null>(null);
  const [inspectRoleLoading, setInspectRoleLoading] = useState(false);

  const [roleFormOpen, setRoleFormOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<ApiRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleFormError, setRoleFormError] = useState<string | null>(null);

  const [deletingRole, setDeletingRole] = useState<ApiRole | null>(null);
  const [deleteRoleLoading, setDeleteRoleLoading] = useState(false);
  const [deleteRoleError, setDeleteRoleError] = useState<string | null>(null);

  // User Modals state
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createRoleId, setCreateRoleId] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createConfirmPassword, setCreateConfirmPassword] = useState("");
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createUserLoading, setCreateUserLoading] = useState(false);
  const [createUserError, setCreateUserError] = useState<string | null>(null);

  const [editingUser, setEditingUser] = useState<ApiAdminUser | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [editRoleId, setEditRoleId] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editConfirmPassword, setEditConfirmPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editUserLoading, setEditUserLoading] = useState(false);
  const [editUserError, setEditUserError] = useState<string | null>(null);

  const [deletingUser, setDeletingUser] = useState<ApiAdminUser | null>(null);
  const [deleteUserLoading, setDeleteUserLoading] = useState(false);
  const [deleteUserError, setDeleteUserError] = useState<string | null>(null);

  const loadRolesAndCatalog = useCallback(
    async (isRefresh = false) => {
      if (!canViewRoles) {
        setRoles([]);
        setPermissionsCatalog([]);
        setRolesLoading(false);
        return;
      }

      if (isRefresh) setRolesRefreshing(true);
      else setRolesLoading(true);
      setRolesError(null);
      setRolesForbidden(false);

      try {
        const [rolesData, permissionsData] = await Promise.all([
          api.listRoles(),
          api.listPermissions(),
        ]);
        setRoles(Array.isArray(rolesData) ? rolesData : []);
        setPermissionsCatalog(Array.isArray(permissionsData) ? permissionsData : []);
      } catch (err: unknown) {
        if (err instanceof api.ApiError && err.status === 403) {
          setRolesForbidden(true);
        }
        const msg =
          err instanceof Error ? err.message : "Failed to load roles and permissions";
        setRolesError(msg);
      } finally {
        setRolesLoading(false);
        setRolesRefreshing(false);
      }
    },
    [canViewRoles]
  );

  const loadUsers = useCallback(
    async (isRefresh = false) => {
      if (!canViewUsers) {
        setUsers([]);
        setUsersLoading(false);
        return;
      }

      if (isRefresh) setUsersRefreshing(true);
      else setUsersLoading(true);
      setUsersError(null);
      setUsersForbidden(false);

      try {
        const data = await api.listAdminUsers();
        setUsers(Array.isArray(data) ? data : []);
      } catch (err: unknown) {
        if (err instanceof api.ApiError && err.status === 403) {
          setUsersForbidden(true);
        }
        const msg = err instanceof Error ? err.message : "Failed to load admin users";
        setUsersError(msg);
      } finally {
        setUsersLoading(false);
        setUsersRefreshing(false);
      }
    },
    [canViewUsers]
  );

  useEffect(() => {
    void loadRolesAndCatalog();
    void loadUsers();
  }, [loadRolesAndCatalog, loadUsers]);

  const groupedCatalog = useMemo(
    () => groupPermissionsBySection(permissionsCatalog),
    [permissionsCatalog]
  );

  const usersCountByRoleId = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of users) {
      const rid = u.roleId || u.role?.id;
      if (rid) map.set(rid, (map.get(rid) || 0) + 1);
    }
    return map;
  }, [users]);

  const getAssignedUserCount = (role: ApiRole): number | null => {
    if (typeof role.userCount === "number") return role.userCount;
    if (typeof role._count?.users === "number") return role._count.users;
    if (canViewUsers) return usersCountByRoleId.get(role.id) ?? 0;
    return null;
  };

  function handleCopy(text: string) {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  }

  // ----------------------------------------------------
  // Role CRUD Handlers
  // ----------------------------------------------------

  const openInspectRole = async (role: ApiRole) => {
    setInspectRole(role);
    setInspectRoleLoading(true);
    try {
      const fresh = await api.getRole(role.id);
      setInspectRole(fresh);
    } catch {
      // Keep list data if single fetch fails
    } finally {
      setInspectRoleLoading(false);
    }
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName("");
    setRoleDescription("");
    setSelectedPermissionIds([]);
    setRoleFormError(null);
    setRoleFormOpen(true);
  };

  const openEditRole = (role: ApiRole) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description || "");
    setSelectedPermissionIds(extractRolePermissionIds(role, permissionsCatalog));
    setRoleFormError(null);
    setRoleFormOpen(true);
  };

  const togglePermissionId = (perm: ApiPermission) => {
    if (!canGrantPermission(admin, perm)) return;
    setSelectedPermissionIds((prev) =>
      prev.includes(perm.id)
        ? prev.filter((id) => id !== perm.id)
        : [...prev, perm.id]
    );
  };

  const toggleSectionPermissions = (items: ApiPermission[]) => {
    const grantableIds = items
      .filter((p) => canGrantPermission(admin, p))
      .map((p) => p.id);
    if (grantableIds.length === 0) return;

    const allSelected = grantableIds.every((id) =>
      selectedPermissionIds.includes(id)
    );
    if (allSelected) {
      setSelectedPermissionIds((prev) =>
        prev.filter((id) => !grantableIds.includes(id))
      );
    } else {
      setSelectedPermissionIds((prev) => {
        const set = new Set(prev);
        grantableIds.forEach((id) => set.add(id));
        return Array.from(set);
      });
    }
  };

  const selectAllGrantable = () => {
    const ids = permissionsCatalog
      .filter((p) => canGrantPermission(admin, p))
      .map((p) => p.id);
    setSelectedPermissionIds(ids);
  };

  const clearAllGrantable = () => {
    const ungrantableSelected = selectedPermissionIds.filter((id) => {
      const perm = permissionsCatalog.find((p) => p.id === id);
      return perm ? !canGrantPermission(admin, perm) : false;
    });
    setSelectedPermissionIds(ungrantableSelected);
  };

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault();
    setRoleFormError(null);

    const trimmedName = roleName.trim();
    const trimmedDesc = roleDescription.trim();

    if (!trimmedName) {
      setRoleFormError("Role name is required.");
      return;
    }

    setRoleSaving(true);
    try {
      if (editingRole) {
        const initialName = editingRole.name.trim();
        const initialDesc = (editingRole.description || "").trim();
        const initialIds = extractRolePermissionIds(editingRole, permissionsCatalog);

        const initialSet = new Set(initialIds);
        const currentSet = new Set(selectedPermissionIds);
        const permissionsChanged =
          initialSet.size !== currentSet.size ||
          Array.from(currentSet).some((id) => !initialSet.has(id));

        const payload: {
          name?: string;
          description?: string;
          permissionIds?: string[];
        } = {};
        if (trimmedName !== initialName) payload.name = trimmedName;
        if (trimmedDesc !== initialDesc) payload.description = trimmedDesc;
        if (permissionsChanged) payload.permissionIds = selectedPermissionIds;

        if (Object.keys(payload).length === 0) {
          setRoleFormError("No changes were made.");
          setRoleSaving(false);
          return;
        }

        const res = await api.updateRole(editingRole.id, payload);
        setRoles((prev) =>
          prev.map((r) => (r.id === res.role.id ? res.role : r))
        );
        toast(res.message || `Role "${res.role.name}" updated`, "success");
        setRoleFormOpen(false);
        if (admin?.role?.id && editingRole.id === admin.role.id) {
          void refreshProfile();
        }
        void loadUsers(true);
      } else {
        const res = await api.createRole({
          name: trimmedName,
          description: trimmedDesc || undefined,
          ...(selectedPermissionIds.length > 0
            ? { permissionIds: selectedPermissionIds }
            : {}),
        });
        setRoles((prev) => [res.role, ...prev]);
        toast(res.message || `Role "${res.role.name}" created`, "success");
        setRoleFormOpen(false);
      }
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 403) {
          setRoleFormError(
            err.message ||
              "Access denied. You can only grant permissions present in your own effective permission set."
          );
        } else if (err.code === "SYSTEM_ROLE") {
          setRoleFormError("The system role cannot be edited.");
        } else {
          setRoleFormError(err.message || "Failed to save role.");
        }
      } else {
        setRoleFormError(
          err instanceof Error ? err.message : "Failed to save role."
        );
      }
    } finally {
      setRoleSaving(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deletingRole) return;
    setDeleteRoleError(null);
    setDeleteRoleLoading(true);

    try {
      const res = await api.deleteRole(deletingRole.id);
      setRoles((prev) => prev.filter((r) => r.id !== deletingRole.id));
      toast(res.message || `Role "${deletingRole.name}" deleted`, "success");
      setDeletingRole(null);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.code === "ROLE_IN_USE") {
          setDeleteRoleError(
            "This role is currently assigned to one or more admin users. Reassign those users before deleting this role."
          );
        } else if (err.code === "SYSTEM_ROLE") {
          setDeleteRoleError("The migrated system role cannot be deleted.");
        } else {
          setDeleteRoleError(err.message || "Failed to delete role.");
        }
      } else {
        setDeleteRoleError(
          err instanceof Error ? err.message : "Failed to delete role."
        );
      }
    } finally {
      setDeleteRoleLoading(false);
    }
  };

  // ----------------------------------------------------
  // Admin User CRUD Handlers
  // ----------------------------------------------------

  const assignableRoles = useMemo(
    () => roles.filter((r) => canAssignRole(admin, r, permissionsCatalog)),
    [admin, roles, permissionsCatalog]
  );

  const openCreateUser = () => {
    setCreateEmail("");
    setCreateRoleId(assignableRoles[0]?.id || "");
    setCreatePassword("");
    setCreateConfirmPassword("");
    setShowCreatePassword(false);
    setCreateUserError(null);
    setCreateUserOpen(true);
  };

  const handleCreateUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateUserError(null);

    const trimmedEmail = createEmail.trim();
    if (!trimmedEmail) {
      setCreateUserError("Email address is required.");
      return;
    }
    if (!createRoleId) {
      setCreateUserError("Please select a role for this user.");
      return;
    }
    if (createPassword.length < 8 || createPassword.length > 128) {
      setCreateUserError("Password must be between 8 and 128 characters long.");
      return;
    }
    if (createPassword !== createConfirmPassword) {
      setCreateUserError("Passwords do not match.");
      return;
    }

    setCreateUserLoading(true);
    try {
      const res = await api.createAdminUser({
        email: trimmedEmail,
        password: createPassword,
        roleId: createRoleId,
      });

      setUsers((prev) => [res.user, ...prev]);
      toast(
        res.message || `Admin user "${res.user.email}" created successfully`,
        "success"
      );
      setCreateUserOpen(false);
      void loadRolesAndCatalog(true);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 403) {
          setCreateUserError(
            err.message ||
              "Access denied. You cannot assign a role with permissions outside your own access."
          );
        } else if (err.status === 409) {
          setCreateUserError(
            err.message ||
              `The email "${trimmedEmail}" is reserved or already in use.`
          );
        } else {
          setCreateUserError(err.message || "Failed to create admin user.");
        }
      } else {
        setCreateUserError(
          err instanceof Error ? err.message : "Failed to create admin user."
        );
      }
    } finally {
      setCreateUserLoading(false);
    }
  };

  const openEditUser = (user: ApiAdminUser) => {
    setEditingUser(user);
    setEditEmail(user.email || "");
    setEditRoleId(user.roleId || user.role?.id || "");
    setEditPassword("");
    setEditConfirmPassword("");
    setShowEditPassword(false);
    setEditUserError(null);
  };

  const handleUpdateUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditUserError(null);

    const trimmedEmail = editEmail.trim();
    const initialEmail = (editingUser.email || "").trim();
    const initialRoleId = editingUser.roleId || editingUser.role?.id || "";
    const isSelf = Boolean(admin?.id && editingUser.id === admin.id);

    const payload: { email?: string; password?: string; roleId?: string } = {};

    if (!trimmedEmail) {
      setEditUserError("Email address is required.");
      return;
    }
    if (trimmedEmail !== initialEmail) {
      payload.email = trimmedEmail;
    }

    if (editRoleId && editRoleId !== initialRoleId) {
      if (!rootAdmin && isSelf) {
        setEditUserError("Non-owner accounts cannot change their own role.");
        return;
      }
      payload.roleId = editRoleId;
    }

    if (editPassword) {
      if (editPassword.length < 8 || editPassword.length > 128) {
        setEditUserError("New password must be between 8 and 128 characters long.");
        return;
      }
      if (editPassword !== editConfirmPassword) {
        setEditUserError("Passwords do not match.");
        return;
      }
      payload.password = editPassword;
    }

    if (Object.keys(payload).length === 0) {
      setEditUserError("No changes were made.");
      return;
    }

    setEditUserLoading(true);
    try {
      const res = await api.updateAdminUser(editingUser.id, payload);
      setUsers((prev) =>
        prev.map((u) => (u.id === res.user.id ? res.user : u))
      );
      toast(
        res.message || `Admin user "${res.user.email}" updated successfully`,
        "success"
      );
      setEditingUser(null);
      if (isSelf) {
        void refreshProfile();
      }
      void loadRolesAndCatalog(true);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 403) {
          setEditUserError(
            err.message ||
              "Access denied. You cannot perform this role or account change."
          );
        } else if (err.status === 409) {
          setEditUserError(
            err.message ||
              `The email "${trimmedEmail}" is reserved or already taken.`
          );
        } else if (err.status === 404) {
          setEditUserError("Admin user not found. It may have been deleted.");
        } else {
          setEditUserError(err.message || "Failed to update admin user.");
        }
      } else {
        setEditUserError(
          err instanceof Error ? err.message : "Failed to update admin user."
        );
      }
    } finally {
      setEditUserLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setDeleteUserError(null);
    setDeleteUserLoading(true);

    try {
      const res = await api.deleteAdminUser(deletingUser.id);
      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
      toast(res.message || `Admin user "${deletingUser.email}" deleted`, "success");
      setDeletingUser(null);
      void loadRolesAndCatalog(true);
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 404) {
          setDeleteUserError("Admin user not found or already deleted.");
        } else {
          setDeleteUserError(err.message || "Failed to delete admin user.");
        }
      } else {
        setDeleteUserError(
          err instanceof Error ? err.message : "Failed to delete admin user."
        );
      }
    } finally {
      setDeleteUserLoading(false);
    }
  };

  if (!hasRolesTab && !hasUsersTab) {
    return <AccessDenied sectionName="Roles & Users" />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header & Tab Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            Roles & Admin Users
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Configure section permissions per role and assign roles to admin accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" data-tour="roles-tabs">
          {hasRolesTab && (
            <button
              type="button"
              onClick={() => setActiveTab("roles")}
              className={`btn py-2 px-4 text-sm font-semibold ${
                activeTab === "roles"
                  ? "btn-primary"
                  : "text-zinc-300 hover:text-white"
              }`}
            >
              <UserCog className="h-4 w-4" />
              Roles
              {canViewRoles && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                    activeTab === "roles"
                      ? "bg-[#07130a]/15 text-[#07130a]"
                      : "bg-white/[0.08] text-zinc-300"
                  }`}
                >
                  {roles.length}
                </span>
              )}
            </button>
          )}

          {hasUsersTab && (
            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`btn py-2 px-4 text-sm font-semibold ${
                activeTab === "users"
                  ? "btn-primary"
                  : "text-zinc-300 hover:text-white"
              }`}
            >
              <Users className="h-4 w-4" />
              Admin Users
              {canViewUsers && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                    activeTab === "users"
                      ? "bg-[#07130a]/15 text-[#07130a]"
                      : "bg-white/[0.08] text-zinc-300"
                  }`}
                >
                  {users.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ==================================================== */}
      {/* TAB 1: ROLES & PERMISSIONS                           */}
      {/* ==================================================== */}
      {activeTab === "roles" && hasRolesTab && (
        <div className="space-y-5">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              {canViewRoles && (
                <span className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1">
                  {permissionsCatalog.length} catalog permissions across{" "}
                  {groupedCatalog.length} sections
                </span>
              )}
              {!rootAdmin && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                  <Lock className="h-3 w-3" />
                  You can only grant permissions in your own role
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canViewRoles && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void loadRolesAndCatalog(true)}
                  disabled={rolesLoading || rolesRefreshing}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${rolesRefreshing ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              )}
              {canManageRoles && canViewRoles && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openCreateRole}
                >
                  <Plus className="h-4 w-4" />
                  Create Role
                </button>
              )}
            </div>
          </div>

          {!canViewRoles ? (
            <AccessDenied
              title="Role List Restricted"
              message="Viewing roles and the permission catalog requires the roles:view permission."
              showFallbackAction={false}
            />
          ) : rolesForbidden ? (
            <AccessDenied
              title="Access Denied"
              message={rolesError || "You do not have permission to view roles."}
              showFallbackAction={false}
            />
          ) : (
            <>
              {rolesError && (
                <div
                  className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div className="flex-1">
                    <p className="font-semibold">Error loading roles</p>
                    <p className="mt-0.5">{rolesError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRolesAndCatalog()}
                    className="text-xs font-semibold text-rose-300 underline hover:text-rose-200"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="card overflow-hidden">
                <Table
                  loading={rolesLoading}
                  rows={roles}
                  rowKey={(r) => r.id}
                  searchPlaceholder="Search roles..."
                  empty="No roles configured yet."
                  cols={[
                    {
                      header: "Role",
                      filterValue: (r) => `${r.name} ${r.description || ""}`,
                      sortValue: (r) => r.name,
                      cell: (r) => {
                        const sys = isSystemRole(r);
                        return (
                          <div className="min-w-[180px]">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-zinc-100">
                                {r.name}
                              </span>
                              {sys && <Badge value="System" />}
                            </div>
                            {r.description && (
                              <p className="mt-0.5 max-w-xs whitespace-normal text-xs text-zinc-400">
                                {r.description}
                              </p>
                            )}
                          </div>
                        );
                      },
                    },
                    {
                      header: "Granted Sections",
                      filterValue: (r) =>
                        extractPermissionCodes(r.permissions).join(" "),
                      sortValue: (r) =>
                        extractPermissionCodes(r.permissions).length,
                      cell: (r) => {
                        const summary = summarizeRoleSections(
                          r.permissions,
                          permissionsCatalog
                        );
                        const totalCount = extractPermissionCodes(
                          r.permissions
                        ).length;
                        if (totalCount === 0) {
                          return (
                            <span className="text-xs italic text-zinc-500">
                              No permissions
                            </span>
                          );
                        }
                        return (
                          <div className="flex max-w-md flex-wrap items-center gap-1.5">
                            {summary.map((s) => (
                              <span
                                key={s.section}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-[#b5f9a3]"
                              >
                                {s.label}
                                <span className="rounded bg-black/30 px-1 text-[10px] text-[#9ef587]">
                                  {s.count}
                                </span>
                              </span>
                            ))}
                          </div>
                        );
                      },
                    },
                    {
                      header: "Assigned Users",
                      sortValue: (r) => getAssignedUserCount(r) ?? 0,
                      cell: (r) => {
                        const count = getAssignedUserCount(r);
                        if (count === null) {
                          return <span className="text-xs text-zinc-500">—</span>;
                        }
                        return (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-xs font-medium text-zinc-200 tabular-nums">
                            {count} {count === 1 ? "user" : "users"}
                          </span>
                        );
                      },
                    },
                    {
                      header: "Last Updated",
                      cell: (r) => (
                        <span className="text-xs text-zinc-400">
                          {fmtTime(r.updatedAt || null)}
                        </span>
                      ),
                    },
                    {
                      header: "Actions",
                      className: "text-right",
                      cell: (r) => {
                        const sys = isSystemRole(r);
                        const assignedCount = getAssignedUserCount(r);
                        const inUse = assignedCount !== null && assignedCount > 0;
                        return (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openInspectRole(r)}
                              className="btn !px-2.5 !py-1 text-xs"
                              title="Inspect role permissions"
                            >
                              Details
                            </button>

                            {canManageRoles && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditRole(r)}
                                  disabled={sys}
                                  className="btn !px-2.5 !py-1 text-xs"
                                  title={
                                    sys
                                      ? "Migrated system role cannot be edited"
                                      : "Edit role and permissions"
                                  }
                                >
                                  <Pencil className="h-3.5 w-3.5 text-zinc-300" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeletingRole(r);
                                    setDeleteRoleError(null);
                                  }}
                                  disabled={sys || inUse}
                                  className="btn !px-2.5 !py-1 text-xs border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                                  title={
                                    sys
                                      ? "Migrated system role cannot be deleted"
                                      : inUse
                                      ? "Role is assigned to users and cannot be deleted"
                                      : "Delete role"
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        );
                      },
                    },
                  ]}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 2: ADMIN USERS                                   */}
      {/* ==================================================== */}
      {activeTab === "users" && hasUsersTab && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-zinc-400">
              {!rootAdmin && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                  <Lock className="h-3 w-3" />
                  Non-owners cannot change their own role, delete themselves, or assign higher-privilege roles
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canViewUsers && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void loadUsers(true)}
                  disabled={usersLoading || usersRefreshing}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${usersRefreshing ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              )}
              {canManageUsers && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openCreateUser}
                >
                  <Plus className="h-4 w-4" />
                  Add Admin User
                </button>
              )}
            </div>
          </div>

          {!canViewUsers ? (
            <AccessDenied
              title="Admin Users List Restricted"
              message="Viewing admin user accounts requires the users:view permission."
              showFallbackAction={false}
            />
          ) : usersForbidden ? (
            <AccessDenied
              title="Access Denied"
              message={usersError || "You do not have permission to view admin users."}
              showFallbackAction={false}
            />
          ) : (
            <>
              {usersError && (
                <div
                  className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div className="flex-1">
                    <p className="font-semibold">Error loading admin users</p>
                    <p className="mt-0.5">{usersError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    className="text-xs font-semibold text-rose-300 underline hover:text-rose-200"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="card overflow-hidden">
                <Table
                  loading={usersLoading}
                  rows={users}
                  rowKey={(u) => u.id}
                  searchPlaceholder="Search user email or role..."
                  empty="No admin users created yet."
                  cols={[
                    {
                      header: "Email",
                      filterValue: (u) => u.email,
                      sortValue: (u) => u.email,
                      cell: (u) => {
                        const initials = (u.email || "AD").slice(0, 2).toUpperCase();
                        const isSelf = Boolean(admin?.id && u.id === admin.id);
                        return (
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-[#9ef587] ring-1 ring-emerald-400/25">
                              {initials}
                            </div>
                            <span className="font-mono text-xs font-semibold text-zinc-100">
                              {u.email}
                            </span>
                            {isSelf && (
                              <span className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#9ef587]">
                                You
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(u.email)}
                              className="text-zinc-400 hover:text-zinc-200 focus:outline-none"
                              title="Copy email"
                            >
                              {copiedId === u.email ? (
                                <Check className="h-3.5 w-3.5 text-[#9ef587]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      },
                    },
                    {
                      header: "Assigned Role",
                      filterValue: (u) => u.role?.name || "",
                      sortValue: (u) => u.role?.name || "",
                      cell: (u) => (
                        <HoverableRoleBadge
                          role={u.role}
                          fallbackRoleId={u.roleId}
                          rolesList={roles}
                          permissionsCatalog={permissionsCatalog}
                        />
                      ),
                    },
                    {
                      header: "Permissions",
                      filterValue: (u) =>
                        [
                          ...(u.permissions || []),
                          ...extractPermissionCodes(u.role?.permissions),
                        ].join(" "),
                      cell: (u) => {
                        const effectivePerms = extractPermissionCodes(
                          u.role?.permissions
                        );
                        const fallbackPerms = u.permissions || [];
                        const codes =
                          effectivePerms.length > 0 ? effectivePerms : fallbackPerms;
                        const summary = summarizeRoleSections(
                          codes,
                          permissionsCatalog
                        );
                        if (codes.length === 0) {
                          return (
                            <span className="text-xs italic text-zinc-500">
                              None
                            </span>
                          );
                        }
                        return (
                          <div className="flex max-w-xs flex-wrap gap-1">
                            {summary.map((s) => (
                              <span
                                key={s.section}
                                className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-zinc-300"
                              >
                                {s.label} ({s.count})
                              </span>
                            ))}
                          </div>
                        );
                      },
                    },
                    {
                      header: "Created Date",
                      cell: (u) => (
                        <span className="text-xs text-zinc-400">
                          {fmtTime(u.createdAt)}
                        </span>
                      ),
                    },
                    {
                      header: "Last Updated",
                      cell: (u) => (
                        <span className="text-xs text-zinc-400">
                          {fmtTime(u.updatedAt)}
                        </span>
                      ),
                    },
                    ...(canManageUsers
                      ? [
                          {
                            header: "Actions",
                            className: "text-right",
                            cell: (u: ApiAdminUser) => {
                              const isSelf = Boolean(admin?.id && u.id === admin.id);
                              const deleteDisabled = !rootAdmin && isSelf;
                              return (
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditUser(u)}
                                    className="btn !px-2.5 !py-1 text-xs"
                                    title="Edit admin user"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-zinc-300" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeletingUser(u);
                                      setDeleteUserError(null);
                                    }}
                                    disabled={deleteDisabled}
                                    className="btn !px-2.5 !py-1 text-xs border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                                    title={
                                      deleteDisabled
                                        ? "You cannot delete your own account"
                                        : "Delete admin user"
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
                                  </button>
                                </div>
                              );
                            },
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* ROLE DETAILS MODAL                                   */}
      {/* ==================================================== */}
      {inspectRole && (
        <Modal
          wide
          title={`Role Details · ${inspectRole.name}`}
          onClose={() => setInspectRole(null)}
          footer={
            !inspectRoleLoading ? (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setInspectRole(null)}
                >
                  Close
                </button>
                {canManageRoles && !isSystemRole(inspectRole) && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const target = inspectRole;
                      setInspectRole(null);
                      openEditRole(target);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Role
                  </button>
                )}
              </div>
            ) : undefined
          }
        >
          {inspectRoleLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-zinc-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#9ef587]" />
              Loading role details...
            </div>
          ) : (() => {
            const grantedCodes = extractPermissionCodes(inspectRole.permissions);
            const sectionSummaries = summarizeRoleSections(
              inspectRole.permissions,
              permissionsCatalog
            );
            const assignedCount = getAssignedUserCount(inspectRole);
            const sys = isSystemRole(inspectRole);

            return (
              <div className="space-y-5">
                {/* Role Overview Card (no UUID) */}
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-[#9ef587]">
                        <UserCog className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2" data-tour="roles-tabs">
                          <h3 className="text-base font-bold text-white">
                            {inspectRole.name}
                          </h3>
                          {sys ? (
                            <Badge value="System" />
                          ) : (
                            <span className="inline-flex items-center rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                              Custom Role
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                          {inspectRole.description || "No description provided."}
                        </p>
                      </div>
                    </div>

                    {assignedCount !== null && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-1.5 text-xs font-medium text-zinc-200 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[#9ef587]" />
                        {assignedCount} {assignedCount === 1 ? "user assigned" : "users assigned"}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-3 text-xs">
                    <div>
                      <span className="text-zinc-500">Created At</span>
                      <p className="mt-0.5 font-medium text-zinc-200">
                        {fmtTime(inspectRole.createdAt || null)}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Last Updated</span>
                      <p className="mt-0.5 font-medium text-zinc-200">
                        {fmtTime(inspectRole.updatedAt || null)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Granted Permissions Section */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                        Granted Permissions
                      </h4>
                      <span className="rounded-full border border-emerald-400/25 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-[#9ef587] tabular-nums">
                        {grantedCodes.length}
                        {permissionsCatalog.length > 0
                          ? ` / ${permissionsCatalog.length}`
                          : ""}
                      </span>
                    </div>
                    {sectionSummaries.length > 0 && (
                      <span className="text-xs text-zinc-400">
                        {sectionSummaries.length}{" "}
                        {sectionSummaries.length === 1 ? "section" : "sections"} enabled
                      </span>
                    )}
                  </div>

                  {grantedCodes.length === 0 ? (
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 text-center text-sm text-zinc-400">
                      This role currently has no permissions assigned.
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {sectionSummaries.map((sec) => {
                        const SectionIcon = getSectionIcon(sec.section);
                        const rawItems = (inspectRole.permissions || []).filter((p) => {
                          if (typeof p === "string") {
                            return p.startsWith(`${sec.section}:`) || sec.section === "*";
                          }
                          return (
                            p.section.toLowerCase() === sec.section ||
                            sec.section === "*"
                          );
                        });

                        const normalizedItems = rawItems
                          .map((p) => {
                            if (typeof p === "string") {
                              const [, act = p] = p.split(":");
                              return {
                                code: p,
                                action: act,
                                shortLabel: formatActionLabel(act),
                                tooltip: p,
                              };
                            }
                            const code = `${p.section}:${p.action}`;
                            return {
                              code,
                              action: p.action,
                              shortLabel: formatActionLabel(p.action),
                              tooltip: p.description
                                ? `${p.label || p.action} — ${p.description}`
                                : p.label || code,
                            };
                          })
                          .sort((a, b) => sortActions(a.action, b.action));

                        const catalogInSection = permissionsCatalog.filter(
                          (c) => c.section.toLowerCase() === sec.section
                        ).length;
                        const totalInSection =
                          catalogInSection > 0 ? catalogInSection : normalizedItems.length;
                        const isFullSection =
                          catalogInSection > 0 && normalizedItems.length >= catalogInSection;
                        const pct = Math.min(
                          100,
                          Math.round((normalizedItems.length / Math.max(1, totalInSection)) * 100)
                        );

                        return (
                          <div
                            key={sec.section}
                            className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.04] to-white/[0.015] p-3.5"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-[#9ef587]">
                                    <SectionIcon className="h-3.5 w-3.5" />
                                  </div>
                                  <span className="truncate text-xs font-semibold text-white">
                                    {sec.label}
                                  </span>
                                </div>
                                <span
                                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                    isFullSection
                                      ? "bg-emerald-500/20 text-[#9ef587]"
                                      : "bg-white/[0.07] text-zinc-300"
                                  }`}
                                >
                                  {catalogInSection > 0
                                    ? `${normalizedItems.length}/${catalogInSection}`
                                    : normalizedItems.length}
                                </span>
                              </div>

                              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#84e66c] to-[#9ef587]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>

                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {normalizedItems.map((item, idx) => (
                                  <span
                                    key={`${item.code}-${idx}`}
                                    title={item.tooltip}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-[#c5f9b8]"
                                  >
                                    <Check className="h-3 w-3 text-[#9ef587]" />
                                    {item.shortLabel}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* ==================================================== */}
      {/* CREATE / EDIT ROLE MODAL                             */}
      {/* ==================================================== */}
      {roleFormOpen && (
        <Modal
          wide
          title={editingRole ? `Edit Role · ${editingRole.name}` : "Create Role"}
          onClose={() => {
            if (!roleSaving) setRoleFormOpen(false);
          }}
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRoleFormOpen(false)}
                disabled={roleSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="role-editor-form"
                className="btn btn-primary"
                disabled={roleSaving}
              >
                {roleSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingRole ? (
                  "Save Role"
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Create Role
                  </>
                )}
              </button>
            </div>
          }
        >
          <form id="role-editor-form" onSubmit={handleSaveRole} className="space-y-5">
            {roleFormError && (
              <div
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{roleFormError}</span>
              </div>
            )}

            {editingRole &&
              !rootAdmin &&
              !canAssignRole(admin, editingRole, permissionsCatalog) && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    This role contains permissions outside your own effective permission set. Non-owners cannot grant or modify higher-privilege roles.
                  </span>
                </div>
              )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label font-medium text-zinc-300" htmlFor="role-name">
                  Role Name <span className="text-rose-400">*</span>
                </label>
                <input
                  id="role-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Event operator"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  maxLength={100}
                  required
                  disabled={roleSaving}
                  autoFocus
                />
              </div>

              <div>
                <label className="label font-medium text-zinc-300" htmlFor="role-desc">
                  Description
                </label>
                <input
                  id="role-desc"
                  type="text"
                  className="input"
                  placeholder="e.g. Can view and activate events"
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  maxLength={255}
                  disabled={roleSaving}
                />
              </div>
            </div>

            {/* Permission Matrix */}
            <div className="space-y-3 border-t border-white/[0.08] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-semibold text-white">
                    Permissions
                  </h3>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#9ef587] tabular-nums">
                    {selectedPermissionIds.length} / {permissionsCatalog.length} selected
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllGrantable}
                    disabled={roleSaving}
                    className="btn !px-2.5 !py-1 text-xs"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={clearAllGrantable}
                    disabled={roleSaving}
                    className="btn !px-2.5 !py-1 text-xs"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {groupedCatalog.map((group) => {
                  const SectionIcon = getSectionIcon(group.section);
                  const grantableInGroup = group.items.filter((p) =>
                    canGrantPermission(admin, p)
                  );
                  const selectedInGroup = group.items.filter((p) =>
                    selectedPermissionIds.includes(p.id)
                  ).length;
                  const allGrantableSelected =
                    grantableInGroup.length > 0 &&
                    grantableInGroup.every((p) =>
                      selectedPermissionIds.includes(p.id)
                    );
                  const pct = Math.min(
                    100,
                    Math.round((selectedInGroup / Math.max(1, group.items.length)) * 100)
                  );

                  return (
                    <div
                      key={group.section}
                      className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.035] to-white/[0.015] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-[#9ef587]">
                            <SectionIcon className="h-3.5 w-3.5" />
                          </div>
                          <span className="text-xs font-semibold tracking-wide text-white">
                            {group.label}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                              selectedInGroup === group.items.length && group.items.length > 0
                                ? "bg-emerald-500/20 text-[#9ef587]"
                                : "bg-white/[0.07] text-zinc-300"
                            }`}
                          >
                            {selectedInGroup}/{group.items.length}
                          </span>
                        </div>
                        {grantableInGroup.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleSectionPermissions(group.items)}
                            disabled={roleSaving}
                            className="text-xs font-semibold text-[#9ef587] transition-colors hover:text-[#b8fba7] hover:underline"
                          >
                            {allGrantableSelected ? "Clear section" : "Select all"}
                          </button>
                        )}
                      </div>

                      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#84e66c] to-[#9ef587] transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {group.items.map((perm) => {
                          const checked = selectedPermissionIds.includes(perm.id);
                          const grantable = canGrantPermission(admin, perm);

                          return (
                            <label
                              key={perm.id}
                              title={perm.description || perm.label || perm.action}
                              className={`group relative flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 focus-within:ring-2 focus-within:ring-[#9ef587]/60 ${
                                !grantable
                                  ? "cursor-not-allowed border-white/[0.05] bg-black/20 opacity-50"
                                  : checked
                                  ? "cursor-pointer border-[#9ef587]/45 bg-[#9ef587]/[0.12] text-white shadow-[inset_0_1px_0_rgba(158,245,135,0.12)]"
                                  : "cursor-pointer border-white/[0.08] bg-black/30 text-zinc-300 hover:border-white/20 hover:bg-white/[0.04] hover:text-zinc-100"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                                checked={checked}
                                disabled={!grantable || roleSaving}
                                onChange={() => togglePermissionId(perm)}
                              />
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                  checked
                                    ? "border-[#9ef587] bg-[#9ef587] text-[#07130a]"
                                    : "border-white/25 bg-black/40 group-hover:border-white/40"
                                }`}
                                aria-hidden="true"
                              >
                                {checked && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-medium">
                                  {perm.label || formatActionLabel(perm.action)}
                                </span>
                                {!grantable && (
                                  <span className="block text-[10px] font-medium text-amber-300">
                                    Outside your access
                                  </span>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedPermissionIds.length === 0 && (
                <p className="text-xs text-zinc-400">
                  {editingRole
                    ? "Saving with 0 permissions selected will remove every grant from this role."
                    : "No permissions selected — role will be created with no grants."}
                </p>
              )}
            </div>
          </form>
        </Modal>
      )}

      {/* ==================================================== */}
      {/* DELETE ROLE MODAL                                    */}
      {/* ==================================================== */}
      {deletingRole && (
        <Modal
          title="Delete Role"
          onClose={() => {
            if (!deleteRoleLoading) setDeletingRole(null);
          }}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold text-white">Delete this role?</p>
                <p className="mt-1 text-xs font-medium text-rose-200/90">
                  {deletingRole.name}
                </p>
                {deletingRole.description && (
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {deletingRole.description}
                  </p>
                )}
              </div>
            </div>

            {deleteRoleError && (
              <div
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{deleteRoleError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeletingRole(null)}
                disabled={deleteRoleLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn border-rose-500/30 bg-rose-600 text-white hover:bg-rose-500"
                onClick={handleDeleteRole}
                disabled={deleteRoleLoading}
              >
                {deleteRoleLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Delete Role
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ==================================================== */}
      {/* CREATE ADMIN USER MODAL                              */}
      {/* ==================================================== */}
      {createUserOpen && (
        <Modal
          title="Add Admin User"
          onClose={() => {
            if (!createUserLoading) setCreateUserOpen(false);
          }}
        >
          <form onSubmit={handleCreateUser} className="space-y-4">
            {createUserError && (
              <div
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{createUserError}</span>
              </div>
            )}

            <div>
              <label className="label font-medium text-zinc-300" htmlFor="newUserEmail">
                Email Address <span className="text-rose-400">*</span>
              </label>
              <input
                id="newUserEmail"
                type="email"
                className="input"
                placeholder="operator@example.com"
                value={createEmail}
                onChange={(e) => setCreateEmail(e.target.value)}
                maxLength={255}
                required
                disabled={createUserLoading}
                autoFocus
              />
            </div>

            <div>
              <label className="label font-medium text-zinc-300" htmlFor="newUserRole">
                Assigned Role <span className="text-rose-400">*</span>
              </label>
              {!canViewRoles ? (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                  Cannot load roles list because your account lacks the{" "}
                  <code>roles:view</code> permission.
                </div>
              ) : roles.length === 0 ? (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                  No roles available. Create a role first before adding an admin user.
                </div>
              ) : (
                <RoleSelect
                  id="newUserRole"
                  roles={roles}
                  value={createRoleId}
                  onChange={setCreateRoleId}
                  disabled={createUserLoading}
                  admin={admin}
                  permissionsCatalog={permissionsCatalog}
                />
              )}
            </div>

            <div>
              <label className="label font-medium text-zinc-300" htmlFor="newUserPassword">
                Password (8–128 characters) <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <input
                  id="newUserPassword"
                  type={showCreatePassword ? "text" : "password"}
                  className="input pr-10"
                  placeholder="Minimum 8 characters"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                  disabled={createUserLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((p) => !p)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-200"
                  tabIndex={-1}
                >
                  {showCreatePassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                className="label font-medium text-zinc-300"
                htmlFor="newUserConfirmPassword"
              >
                Confirm Password <span className="text-rose-400">*</span>
              </label>
              <input
                id="newUserConfirmPassword"
                type={showCreatePassword ? "text" : "password"}
                className="input"
                placeholder="Re-enter password"
                value={createConfirmPassword}
                onChange={(e) => setCreateConfirmPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                required
                disabled={createUserLoading}
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCreateUserOpen(false)}
                disabled={createUserLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={createUserLoading || !createRoleId}
              >
                {createUserLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Admin User"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ==================================================== */}
      {/* EDIT ADMIN USER MODAL                                */}
      {/* ==================================================== */}
      {editingUser && (
        <Modal
          title={`Edit Admin User · ${editingUser.email}`}
          onClose={() => {
            if (!editUserLoading) setEditingUser(null);
          }}
        >
          <form onSubmit={handleUpdateUser} className="space-y-4">
            {editUserError && (
              <div
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{editUserError}</span>
              </div>
            )}

            <div>
              <label className="label font-medium text-zinc-300" htmlFor="editUserEmail">
                Email Address
              </label>
              <input
                id="editUserEmail"
                type="email"
                className="input"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                maxLength={255}
                required
                disabled={editUserLoading}
              />
            </div>

            <div>
              <label className="label font-medium text-zinc-300" htmlFor="editUserRole">
                Assigned Role
              </label>
              {(() => {
                const isSelf = Boolean(admin?.id && editingUser.id === admin.id);
                const roleLocked = !rootAdmin && isSelf;

                if (!canViewRoles || roles.length === 0) {
                  return (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        className="input"
                        value={editingUser.role?.name || "Current Role"}
                        disabled
                      />
                      <p className="text-[11px] text-zinc-400">
                        Changing role requires the <code>roles:view</code> permission to load available roles.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-1.5">
                    <RoleSelect
                      id="editUserRole"
                      roles={roles}
                      value={editRoleId}
                      onChange={setEditRoleId}
                      disabled={editUserLoading || roleLocked}
                      currentUserRoleId={editingUser.roleId || editingUser.role?.id}
                      admin={admin}
                      permissionsCatalog={permissionsCatalog}
                    />
                    {roleLocked && (
                      <p className="text-[11px] text-amber-300">
                        Non-owner accounts cannot change their own role.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <KeyRound className="h-3.5 w-3.5 text-[#9ef587]" />
                <span>Change Password (Optional)</span>
              </div>

              <div>
                <label className="label text-xs text-zinc-400" htmlFor="editUserPassword">
                  New Password (8–128 characters)
                </label>
                <div className="relative">
                  <input
                    id="editUserPassword"
                    type={showEditPassword ? "text" : "password"}
                    className="input pr-10 text-xs"
                    placeholder="Leave blank to keep unchanged"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    minLength={8}
                    maxLength={128}
                    disabled={editUserLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((p) => !p)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-200"
                    tabIndex={-1}
                  >
                    {showEditPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {editPassword && (
                <div>
                  <label
                    className="label text-xs text-zinc-400"
                    htmlFor="editUserConfirmPassword"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="editUserConfirmPassword"
                    type={showEditPassword ? "text" : "password"}
                    className="input text-xs"
                    placeholder="Re-enter new password"
                    value={editConfirmPassword}
                    onChange={(e) => setEditConfirmPassword(e.target.value)}
                    minLength={8}
                    maxLength={128}
                    disabled={editUserLoading}
                    required={Boolean(editPassword)}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditingUser(null)}
                disabled={editUserLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={editUserLoading}
              >
                {editUserLoading ? (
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

      {/* ==================================================== */}
      {/* DELETE ADMIN USER MODAL                              */}
      {/* ==================================================== */}
      {deletingUser && (
        <Modal
          title="Delete Admin User"
          onClose={() => {
            if (!deleteUserLoading) setDeletingUser(null);
          }}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold text-white">Delete this admin user?</p>
                <p className="mt-1 font-mono text-xs text-rose-200/90">
                  {deletingUser.email}
                </p>
                {deletingUser.role?.name && (
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Role: {deletingUser.role.name}
                  </p>
                )}
              </div>
            </div>

            {deleteUserError && (
              <div
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{deleteUserError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeletingUser(null)}
                disabled={deleteUserLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn border-rose-500/30 bg-rose-600 text-white hover:bg-rose-500"
                onClick={handleDeleteUser}
                disabled={deleteUserLoading}
              >
                {deleteUserLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Delete Admin User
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
