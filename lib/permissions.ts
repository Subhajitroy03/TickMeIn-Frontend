import type {
  AdminRoleSummary,
  AdminUser,
  ApiPermission,
  ApiRole,
} from "./types";

export const SECTION_ORDER = [
  "attendees",
  "counters",
  "events",
  "reports",
  "roles",
  "users",
] as const;

export const SECTION_LABELS: Record<string, string> = {
  attendees: "Attendees",
  counters: "Counters & Devices",
  events: "Events",
  reports: "Reports & Scan Records",
  roles: "Roles & Permissions",
  users: "Admin Users",
};

export interface NavSectionDef {
  href: string;
  label: string;
  requiredAny: string[];
}

export const NAV_SECTIONS: NavSectionDef[] = [
  { href: "/", label: "Overview", requiredAny: ["reports:view"] },
  {
    href: "/attendees",
    label: "Attendees",
    requiredAny: [
      "attendees:view",
      "attendees:create",
      "attendees:update",
      "attendees:restore",
      "attendees:delete",
      "attendees:configure",
      "attendees:manage_fields",
      "attendees:export",
    ],
  },
  { href: "/import", label: "Import Attendees", requiredAny: ["attendees:import"] },
  { href: "/mail", label: "Mail", requiredAny: ["attendees:mail"] },
  {
    href: "/counters",
    label: "Counters & Devices",
    requiredAny: [
      "counters:view",
      "counters:create",
      "counters:update",
      "counters:manage",
    ],
  },
  { href: "/scans", label: "Scan Records", requiredAny: ["reports:view"] },
  { href: "/reports", label: "Reports", requiredAny: ["reports:view"] },
  {
    href: "/account-roles",
    label: "Roles & Users",
    requiredAny: ["roles:view", "roles:manage", "users:view", "users:manage"],
  },
  {
    href: "/settings",
    label: "Events",
    requiredAny: [
      "events:view",
      "events:create",
      "events:update",
      "events:manage",
    ],
  },
];

export function formatSectionLabel(section: string): string {
  const key = section.trim().toLowerCase();
  if (SECTION_LABELS[key]) return SECTION_LABELS[key];
  return key
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function isSystemRole(
  role: { isSystem?: boolean; isSystemRole?: boolean } | null | undefined
): boolean {
  return Boolean(role?.isSystem ?? role?.isSystemRole);
}

export function extractPermissionCodes(
  permissions?: Array<ApiPermission | string> | null
): string[] {
  if (!Array.isArray(permissions)) return [];
  const out: string[] = [];
  const seen = new Set<string>();

  for (const item of permissions) {
    let code = "";
    if (typeof item === "string") {
      code = item.trim();
    } else if (item && typeof item === "object") {
      const section = typeof item.section === "string" ? item.section.trim() : "";
      const action = typeof item.action === "string" ? item.action.trim() : "";
      if (section && action) {
        code = `${section}:${action}`;
      }
    }
    if (code && !seen.has(code)) {
      seen.add(code);
      out.push(code);
    }
  }
  return out;
}

export function extractRolePermissionIds(
  role: ApiRole | null | undefined,
  catalog?: ApiPermission[]
): string[] {
  if (!role) return [];
  const ids: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(role.permissionIds)) {
    for (const id of role.permissionIds) {
      if (typeof id === "string" && id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
  }

  if (Array.isArray(role.permissions)) {
    for (const p of role.permissions) {
      if (p && typeof p === "object" && typeof p.id === "string" && p.id && !seen.has(p.id)) {
        seen.add(p.id);
        ids.push(p.id);
      } else if (typeof p === "string" && catalog?.length) {
        const match = catalog.find((c) => `${c.section}:${c.action}` === p);
        if (match && !seen.has(match.id)) {
          seen.add(match.id);
          ids.push(match.id);
        }
      }
    }
  }

  return ids;
}

export function hasRbacProfileShape(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (obj.isRootAdmin === true) return true;
  if (Array.isArray(obj.permissions)) return true;
  if (
    obj.role &&
    typeof obj.role === "object" &&
    Array.isArray((obj.role as Record<string, unknown>).permissions)
  ) {
    return true;
  }
  return false;
}

export function normalizeAdminProfile(raw: unknown): AdminUser | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const email =
    typeof obj.email === "string"
      ? obj.email
      : typeof obj.loginId === "string"
      ? obj.loginId
      : "";

  const isRoot = obj.isRootAdmin === true;

  let role: AdminRoleSummary | null = null;
  if (obj.role && typeof obj.role === "object") {
    const r = obj.role as Record<string, unknown>;
    role = {
      id: typeof r.id === "string" ? r.id : "",
      name: typeof r.name === "string" ? r.name : "",
      description: typeof r.description === "string" ? r.description : null,
      isSystem: Boolean(r.isSystem ?? r.isSystemRole),
      isSystemRole: Boolean(r.isSystemRole ?? r.isSystem),
      permissions: Array.isArray(r.permissions)
        ? (r.permissions as Array<ApiPermission | string>)
        : undefined,
    };
  }

  const permSet = new Set<string>();
  if (Array.isArray(obj.permissions)) {
    for (const p of obj.permissions) {
      if (typeof p === "string" && p.trim()) {
        permSet.add(p.trim());
      }
    }
  }
  for (const code of extractPermissionCodes(role?.permissions)) {
    permSet.add(code);
  }
  if (isRoot) {
    permSet.add("*");
  }

  return {
    id: typeof obj.id === "string" ? obj.id : undefined,
    email,
    isRootAdmin: isRoot || permSet.has("*"),
    roleId: typeof obj.roleId === "string" ? obj.roleId : role?.id || null,
    role,
    permissions: Array.from(permSet),
    createdAt: typeof obj.createdAt === "string" ? obj.createdAt : undefined,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
  };
}

export function getEffectivePermissions(
  admin: AdminUser | null | undefined
): string[] {
  if (!admin) return [];
  const set = new Set<string>();
  if (Array.isArray(admin.permissions)) {
    for (const p of admin.permissions) {
      if (typeof p === "string" && p.trim()) set.add(p.trim());
    }
  }
  for (const code of extractPermissionCodes(admin.role?.permissions)) {
    set.add(code);
  }
  if (admin.isRootAdmin) {
    set.add("*");
  }
  return Array.from(set);
}

export function isRootAdmin(admin: AdminUser | null | undefined): boolean {
  if (!admin) return false;
  if (admin.isRootAdmin) return true;
  return getEffectivePermissions(admin).includes("*");
}

export function hasPermission(
  admin: AdminUser | null | undefined,
  permission: string
): boolean {
  if (!admin) return false;
  if (isRootAdmin(admin)) return true;
  return getEffectivePermissions(admin).includes(permission);
}

export function hasAnyPermission(
  admin: AdminUser | null | undefined,
  permissions: string[]
): boolean {
  if (!admin) return false;
  if (isRootAdmin(admin)) return true;
  const effective = getEffectivePermissions(admin);
  return permissions.some((p) => effective.includes(p));
}

export function getAdminRoleDisplayName(
  admin: AdminUser | null | undefined
): string {
  if (!admin) return "Account";
  if (admin.role?.name && admin.role.name.trim()) {
    return admin.role.name.trim();
  }
  if (isRootAdmin(admin)) {
    return "Owner";
  }
  return "No Role";
}

export function canGrantPermission(
  admin: AdminUser | null | undefined,
  perm: ApiPermission | string
): boolean {
  if (!admin) return false;
  if (isRootAdmin(admin)) return true;
  const code =
    typeof perm === "string" ? perm : `${perm.section}:${perm.action}`;
  return hasPermission(admin, code);
}

export function canAssignRole(
  admin: AdminUser | null | undefined,
  role: ApiRole | AdminRoleSummary | null | undefined,
  catalog?: ApiPermission[]
): boolean {
  if (!admin || !role) return false;
  if (isRootAdmin(admin)) return true;

  const roleCodes = new Set(extractPermissionCodes(role.permissions));
  if (roleCodes.size === 0 && "permissionIds" in role && Array.isArray(role.permissionIds) && catalog?.length) {
    for (const id of role.permissionIds) {
      const found = catalog.find((c) => c.id === id);
      if (found) roleCodes.add(`${found.section}:${found.action}`);
    }
  }

  for (const code of roleCodes) {
    if (!hasPermission(admin, code)) {
      return false;
    }
  }
  return true;
}

export function normalizeRoutePath(pathname: string): string {
  if (pathname === "/moderators" || pathname === "/roles") {
    return "/account-roles";
  }
  return pathname;
}

export function getNavSectionForPath(
  pathname: string
): NavSectionDef | undefined {
  const normalized = normalizeRoutePath(pathname);
  return NAV_SECTIONS.find((item) =>
    item.href === "/"
      ? normalized === "/"
      : normalized === item.href || normalized.startsWith(`${item.href}/`)
  );
}

export function canAccessRoute(
  admin: AdminUser | null | undefined,
  pathname: string
): boolean {
  const section = getNavSectionForPath(pathname);
  if (!section) return true;
  return hasAnyPermission(admin, section.requiredAny);
}

export function getAllowedNavSections(
  admin: AdminUser | null | undefined
): NavSectionDef[] {
  if (!admin) return [];
  return NAV_SECTIONS.filter((item) => hasAnyPermission(admin, item.requiredAny));
}

export function getDefaultAllowedRoute(
  admin: AdminUser | null | undefined
): string {
  const allowed = getAllowedNavSections(admin);
  return allowed[0]?.href ?? "/";
}
