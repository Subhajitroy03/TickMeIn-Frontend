import test from "node:test";
import assert from "node:assert/strict";
import {
  NAV_SECTIONS,
  canAccessRoute,
  canAssignRole,
  canGrantPermission,
  extractPermissionCodes,
  extractRolePermissionIds,
  getAdminRoleDisplayName,
  getAllowedNavSections,
  getDefaultAllowedRoute,
  getEffectivePermissions,
  hasAnyPermission,
  hasPermission,
  hasRbacProfileShape,
  isRootAdmin,
  isSystemRole,
  normalizeAdminProfile,
  normalizeRoutePath,
} from "../lib/permissions";
import {
  clearStoredAuth,
  getStoredAdmin,
  getStoredRawAdmin,
  getStoredToken,
  isTokenExpired,
  notifyUnauthorized,
  onUnauthorized,
  setStoredAuth,
  updateStoredAdmin,
  verifyStoredSession,
} from "../lib/auth";
import {
  SCAN_ID_REGEX,
  encodeCode128B,
  encodeQrCode,
} from "../lib/codes";
import {
  ApiError,
  adminLogin,
  archiveAttendeeField,
  archiveEventAttendee,
  createAdminUser,
  createAttendeeField,
  createCounter,
  createEventAttendee,
  createRole,
  deleteAdminUser,
  deleteRole,
  downloadAttendeeExcelExport,
  downloadEventAttendeesExport,
  generateEventOrderIds,
  getAdminProfile,
  getEventAttendee,
  getEventAttendeeActivity,
  getEventAttendeeConfig,
  getRole,
  importEventAttendeesConfirm,
  importEventAttendeesPreview,
  listAdminUsers,
  listAttendeeFields,
  listEventAttendees,
  listEventAudit,
  listEventImportHistory,
  listPermissions,
  listRoles,
  reorderAttendeeFields,
  restoreAttendeeField,
  restoreEventAttendee,
  updateAdminUser,
  updateAttendeeField,
  updateCounter,
  updateEventAttendee,
  updateEventAttendeeConfig,
  updateRole,
  voidEventOrderId,
} from "../lib/api";
import type { ApiPermission, ApiRole } from "../lib/types";

const PERMISSION_CATALOG: ApiPermission[] = [
  {
    id: "perm-att-view",
    section: "attendees",
    action: "view",
    label: "View attendees",
    description: "List and view attendee records and activity",
  },
  {
    id: "perm-att-create",
    section: "attendees",
    action: "create",
    label: "Create attendees",
    description: "Create attendee records",
  },
  {
    id: "perm-att-import",
    section: "attendees",
    action: "import",
    label: "Import attendees",
    description: "Preview and confirm attendee imports",
  },
  {
    id: "perm-att-export",
    section: "attendees",
    action: "export",
    label: "Export attendees",
    description: "Download attendee exports",
  },
  {
    id: "perm-cnt-view",
    section: "counters",
    action: "view",
    label: "View counters",
    description: "List and view counters",
  },
  {
    id: "perm-cnt-manage",
    section: "counters",
    action: "manage",
    label: "Manage counters",
    description: "Enable/disable counters and reset passwords",
  },
  {
    id: "perm-evt-view",
    section: "events",
    action: "view",
    label: "View events",
    description: "List and view events",
  },
  {
    id: "perm-evt-manage",
    section: "events",
    action: "manage",
    label: "Manage events",
    description: "Activate or deactivate events",
  },
  {
    id: "perm-rep-view",
    section: "reports",
    action: "view",
    label: "View reports",
    description: "View reports and check-in history",
  },
  {
    id: "perm-rep-update",
    section: "reports",
    action: "update",
    label: "Update reports",
    description: "Update check-in attempt statuses",
  },
  {
    id: "perm-rol-view",
    section: "roles",
    action: "view",
    label: "View roles",
    description: "List roles and view permission catalog",
  },
  {
    id: "perm-rol-manage",
    section: "roles",
    action: "manage",
    label: "Manage roles",
    description: "Create, edit, and delete roles",
  },
  {
    id: "perm-usr-view",
    section: "users",
    action: "view",
    label: "View admin users",
    description: "List admin users and assigned roles",
  },
  {
    id: "perm-usr-manage",
    section: "users",
    action: "manage",
    label: "Manage admin users",
    description: "Create, update, and delete admin users",
  },
];

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  bodyText: string | null;
  formData: FormData | null;
}

type FetchResponse = Awaited<ReturnType<typeof fetch>>;

type MockFetchHandler = (
  req: RecordedRequest,
) => FetchResponse | Promise<FetchResponse>;

interface BrowserGlobalOverlay {
  window?: unknown;
  localStorage?: Storage;
  sessionStorage?: Storage;
  fetch?: typeof fetch;
}

async function withBrowserEnv(
  fn: (requests: RecordedRequest[]) => Promise<void> | void,
  fetchHandler?: MockFetchHandler,
): Promise<void> {
  const g = globalThis as unknown as BrowserGlobalOverlay;
  const hadWindow = "window" in globalThis;
  const hadLocalStorage = "localStorage" in globalThis;
  const hadSessionStorage = "sessionStorage" in globalThis;
  const hadFetch = "fetch" in globalThis;

  const prevWindow = g.window;
  const prevLocalStorage = g.localStorage;
  const prevSessionStorage = g.sessionStorage;
  const prevFetch = g.fetch;
  const prevBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const requests: RecordedRequest[] = [];

  g.localStorage = localStorage;
  g.sessionStorage = sessionStorage;
  g.window = {
    localStorage,
    sessionStorage,
  };
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test/api/v1";

  g.fetch = async (...args: Parameters<typeof fetch>) => {
    const [input, init] = args;
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
    }

    const bodyText = typeof init?.body === "string" ? init.body : null;
    const formData = init?.body instanceof FormData ? init.body : null;
    const recorded: RecordedRequest = {
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      headers,
      bodyText,
      formData,
    };
    requests.push(recorded);

    if (!fetchHandler) {
      throw new Error(`Unexpected fetch to ${recorded.method} ${recorded.url}`);
    }
    return await fetchHandler(recorded);
  };

  try {
    await fn(requests);
  } finally {
    if (hadWindow) g.window = prevWindow;
    else delete g.window;

    if (hadLocalStorage) g.localStorage = prevLocalStorage;
    else delete g.localStorage;

    if (hadSessionStorage) g.sessionStorage = prevSessionStorage;
    else delete g.sessionStorage;

    if (hadFetch) g.fetch = prevFetch;
    else delete g.fetch;

    if (prevBaseUrl === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = prevBaseUrl;
  }
}

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
): FetchResponse {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  }) as unknown as FetchResponse;
}

function makeRoleFixture(
  id: string,
  name: string,
  permissions: ApiPermission[],
  options: { isSystem?: boolean; description?: string } = {},
): ApiRole {
  return {
    id,
    name,
    description: options.description ?? `${name} role`,
    isSystem: options.isSystem ?? false,
    permissions,
    createdAt: "2026-12-08T17:07:00.000Z",
    updatedAt: "2026-12-08T17:07:00.000Z",
  };
}

function makeNormalizedAdmin(raw: Record<string, unknown>) {
  const admin = normalizeAdminProfile(raw);
  if (!admin) {
    throw new Error("Expected raw profile to normalize to an AdminUser");
  }
  return admin;
}

test.describe("RBAC profile normalization and legacy rejection", () => {
  test.it("normalizes root owner profile with wildcard access", () => {
    const rawOwner = {
      id: "owner-1",
      email: "owner@example.com",
      isRootAdmin: true,
      role: null,
      permissions: ["*"],
    };

    assert.equal(hasRbacProfileShape(rawOwner), true);
    const owner = makeNormalizedAdmin(rawOwner);
    assert.equal(isRootAdmin(owner), true);
    assert.ok(getEffectivePermissions(owner).includes("*"));
    assert.equal(hasPermission(owner, "attendees:view"), true);
    assert.equal(hasPermission(owner, "roles:manage"), true);
    assert.equal(hasPermission(owner, "users:manage"), true);
    assert.equal(hasPermission(owner, "events:manage"), true);

    const displayName = getAdminRoleDisplayName(owner);
    assert.ok(displayName.length > 0);
    assert.notEqual(displayName.toLowerCase(), "moderator");
  });

  test.it("normalizes database-backed admin profile and extracts role permissions", () => {
    const rawOperator = {
      id: "user-1",
      email: "operator@example.com",
      isRootAdmin: false,
      role: {
        id: "role-event-op",
        name: "Event operator",
        description: "Can view and activate events",
        isSystem: false,
        permissions: [
          PERMISSION_CATALOG[6],
          PERMISSION_CATALOG[7],
        ],
      },
    };

    assert.equal(hasRbacProfileShape(rawOperator), true);
    const operator = makeNormalizedAdmin(rawOperator);
    assert.equal(isRootAdmin(operator), false);
    assert.equal(getAdminRoleDisplayName(operator), "Event operator");
    assert.deepEqual(getEffectivePermissions(operator), [
      "events:view",
      "events:manage",
    ]);
    assert.equal(hasPermission(operator, "events:view"), true);
    assert.equal(hasPermission(operator, "events:manage"), true);
    assert.equal(hasPermission(operator, "attendees:view"), false);
  });

  test.it("rejects retired legacy moderator/admin string profiles", () => {
    const legacyModerator = {
      id: "legacy-1",
      email: "mod@example.com",
      role: "moderator",
    };
    const legacyAdmin = {
      id: "legacy-2",
      email: "old-admin@example.com",
      role: "admin",
    };

    assert.equal(hasRbacProfileShape(legacyModerator), false);
    assert.equal(hasRbacProfileShape(legacyAdmin), false);
    assert.equal(hasRbacProfileShape(null), false);
    assert.equal(hasRbacProfileShape("moderator"), false);

    const normalizedLegacyMod = normalizeAdminProfile(legacyModerator);
    if (!normalizedLegacyMod) {
      throw new Error("Expected legacy moderator shape to still return an empty profile");
    }
    assert.equal(normalizedLegacyMod.role, null);
    assert.deepEqual(normalizedLegacyMod.permissions, []);
    assert.equal(isRootAdmin(normalizedLegacyMod), false);
    assert.equal(getAdminRoleDisplayName(normalizedLegacyMod), "No Role");

    const normalizedLegacyAdmin = normalizeAdminProfile(legacyAdmin);
    if (!normalizedLegacyAdmin) {
      throw new Error("Expected legacy admin shape to still return an empty profile");
    }
    assert.equal(normalizedLegacyAdmin.role, null);
    assert.deepEqual(normalizedLegacyAdmin.permissions, []);
    assert.equal(normalizeAdminProfile(null), null);
  });
});

test.describe("Permission matching and role helper utilities", () => {
  test.it("extracts normalized permission codes from objects and strings", () => {
    const codes = extractPermissionCodes([
      PERMISSION_CATALOG[0],
      "events:manage",
      "events:manage",
      PERMISSION_CATALOG[10],
    ]);
    assert.deepEqual(codes, ["attendees:view", "events:manage", "roles:view"]);
    assert.deepEqual(extractPermissionCodes(null), []);
  });

  test.it("evaluates hasAnyPermission accurately", () => {
    const scannerLead = makeNormalizedAdmin({
      id: "user-2",
      email: "scanner@example.com",
      isRootAdmin: false,
      permissions: ["counters:view", "reports:view"],
      role: {
        id: "role-counters",
        name: "Floor Lead",
        isSystem: false,
        permissions: ["counters:view", "reports:view"],
      },
    });

    assert.equal(
      hasAnyPermission(scannerLead, ["attendees:view", "counters:view"]),
      true,
    );
    assert.equal(
      hasAnyPermission(scannerLead, ["attendees:import", "users:manage"]),
      false,
    );
    assert.equal(hasAnyPermission(scannerLead, []), false);
    assert.equal(hasAnyPermission(null, ["reports:view"]), false);
  });

  test.it("identifies system roles and extracts role permission IDs", () => {
    assert.equal(isSystemRole({ isSystem: true }), true);
    assert.equal(isSystemRole({ isSystemRole: true }), true);
    assert.equal(isSystemRole({ isSystem: false, isSystemRole: false }), false);
    assert.equal(isSystemRole(null), false);

    const roleWithObjects = makeRoleFixture(
      "role-1",
      "Event operator",
      [PERMISSION_CATALOG[6], PERMISSION_CATALOG[7]],
    );
    assert.deepEqual(extractRolePermissionIds(roleWithObjects), [
      "perm-evt-view",
      "perm-evt-manage",
    ]);

    const roleWithPermissionIds = {
      id: "role-2",
      name: "Report Viewer",
      isSystem: false,
      permissionIds: ["perm-rep-view"],
    } as unknown as ApiRole;
    assert.deepEqual(
      extractRolePermissionIds(roleWithPermissionIds, PERMISSION_CATALOG),
      ["perm-rep-view"],
    );

    const roleWithCodesOnly = {
      id: "role-3",
      name: "Importer",
      isSystem: false,
      permissions: ["attendees:import"],
    } as unknown as ApiRole;
    assert.deepEqual(
      extractRolePermissionIds(roleWithCodesOnly, PERMISSION_CATALOG),
      ["perm-att-import"],
    );
  });
});

test.describe("Delegation and anti-escalation rules", () => {
  const owner = makeNormalizedAdmin({
    id: "owner-1",
    email: "owner@example.com",
    isRootAdmin: true,
    permissions: ["*"],
    role: null,
  });

  const limitedManager = makeNormalizedAdmin({
    id: "mgr-1",
    email: "manager@example.com",
    isRootAdmin: false,
    permissions: [
      "roles:view",
      "roles:manage",
      "users:view",
      "users:manage",
      "events:view",
      "events:manage",
    ],
    role: {
      id: "role-mgr",
      name: "Event & Team Manager",
      isSystem: false,
      permissions: [
        PERMISSION_CATALOG[10],
        PERMISSION_CATALOG[11],
        PERMISSION_CATALOG[12],
        PERMISSION_CATALOG[13],
        PERMISSION_CATALOG[6],
        PERMISSION_CATALOG[7],
      ],
    },
  });

  const subsetRole = makeRoleFixture("role-event", "Event operator", [
    PERMISSION_CATALOG[6],
    PERMISSION_CATALOG[7],
  ]);

  const escalatedRole = makeRoleFixture(
    "role-legacy",
    "Legacy Full Access",
    PERMISSION_CATALOG,
    { isSystem: true },
  );

  const emptyRole = makeRoleFixture("role-empty", "Zero Access", []);

  test.it("allows owner to grant any permission and assign any role", () => {
    for (const perm of PERMISSION_CATALOG) {
      assert.equal(canGrantPermission(owner, perm), true);
    }
    assert.equal(canAssignRole(owner, escalatedRole, PERMISSION_CATALOG), true);
    assert.equal(canAssignRole(owner, emptyRole, PERMISSION_CATALOG), true);
  });

  test.it("restricts non-owner admins to permissions within their own effective set", () => {
    assert.equal(canGrantPermission(limitedManager, PERMISSION_CATALOG[6]), true);
    assert.equal(canGrantPermission(limitedManager, "events:manage"), true);
    assert.equal(canGrantPermission(limitedManager, PERMISSION_CATALOG[0]), false);
    assert.equal(canGrantPermission(limitedManager, "attendees:import"), false);

    assert.equal(
      canAssignRole(limitedManager, subsetRole, PERMISSION_CATALOG),
      true,
    );
    assert.equal(
      canAssignRole(limitedManager, emptyRole, PERMISSION_CATALOG),
      true,
    );
    assert.equal(
      canAssignRole(limitedManager, escalatedRole, PERMISSION_CATALOG),
      false,
    );
    assert.equal(canAssignRole(null, subsetRole, PERMISSION_CATALOG), false);
    assert.equal(canGrantPermission(null, PERMISSION_CATALOG[6]), false);
  });
});

test.describe("Section visibility and route gating", () => {
  test.it("exposes all nav sections to root owner", () => {
    const owner = makeNormalizedAdmin({
      id: "owner-1",
      email: "owner@example.com",
      isRootAdmin: true,
      permissions: ["*"],
      role: null,
    });

    const allowed = getAllowedNavSections(owner);
    assert.equal(allowed.length, NAV_SECTIONS.length);
    for (const section of NAV_SECTIONS) {
      assert.equal(canAccessRoute(owner, section.href), true);
    }
  });

  test.it("shows only Event section to Event operator and routes default landing to /settings", () => {
    const eventOperator = makeNormalizedAdmin({
      id: "user-evt",
      email: "event@example.com",
      isRootAdmin: false,
      permissions: ["events:view", "events:manage"],
      role: {
        id: "role-evt",
        name: "Event operator",
        isSystem: false,
        permissions: ["events:view", "events:manage"],
      },
    });

    assert.deepEqual(
      getAllowedNavSections(eventOperator).map((s) => s.href),
      ["/settings"],
    );
    assert.equal(getDefaultAllowedRoute(eventOperator), "/settings");
    assert.equal(canAccessRoute(eventOperator, "/settings"), true);
    assert.equal(canAccessRoute(eventOperator, "/"), true);
    assert.equal(canAccessRoute(eventOperator, "/dashboard"), false);
    assert.equal(canAccessRoute(eventOperator, "/attendees"), false);
    assert.equal(canAccessRoute(eventOperator, "/import"), false);
    assert.equal(canAccessRoute(eventOperator, "/counters"), false);
    assert.equal(canAccessRoute(eventOperator, "/scans"), false);
    assert.equal(canAccessRoute(eventOperator, "/reports"), false);
    assert.equal(canAccessRoute(eventOperator, "/account-roles"), false);
  });

  test.it("separates attendees:import (/import) from attendee management (/attendees)", () => {
    const importOnly = makeNormalizedAdmin({
      id: "user-imp",
      email: "importer@example.com",
      isRootAdmin: false,
      permissions: ["attendees:import"],
      role: {
        id: "role-imp",
        name: "Batch Importer",
        isSystem: false,
        permissions: ["attendees:import"],
      },
    });

    assert.deepEqual(
      getAllowedNavSections(importOnly).map((s) => s.href),
      ["/import"],
    );
    assert.equal(canAccessRoute(importOnly, "/import"), true);
    assert.equal(canAccessRoute(importOnly, "/attendees"), false);
    assert.equal(getDefaultAllowedRoute(importOnly), "/import");

    const attendeeViewer = makeNormalizedAdmin({
      id: "user-att",
      email: "att@example.com",
      isRootAdmin: false,
      permissions: ["attendees:view"],
      role: {
        id: "role-att",
        name: "Attendee Viewer",
        isSystem: false,
        permissions: ["attendees:view"],
      },
    });

    assert.deepEqual(
      getAllowedNavSections(attendeeViewer).map((s) => s.href),
      ["/attendees"],
    );
    assert.equal(canAccessRoute(attendeeViewer, "/attendees"), true);
    assert.equal(canAccessRoute(attendeeViewer, "/import"), false);
  });

  test.it("shows dashboard, scans, and reports for reports:view and normalizes legacy role routes", () => {
    const reportViewer = makeNormalizedAdmin({
      id: "user-rep",
      email: "rep@example.com",
      isRootAdmin: false,
      permissions: ["reports:view"],
      role: {
        id: "role-rep",
        name: "Auditor",
        isSystem: false,
        permissions: ["reports:view"],
      },
    });

    assert.deepEqual(
      getAllowedNavSections(reportViewer).map((s) => s.href),
      ["/dashboard", "/scans", "/reports"],
    );
    assert.equal(getDefaultAllowedRoute(reportViewer), "/dashboard");

    assert.equal(normalizeRoutePath("/moderators"), "/account-roles");
    assert.equal(normalizeRoutePath("/roles"), "/account-roles");
    assert.equal(normalizeRoutePath("/account-roles"), "/account-roles");

    const roleAdmin = makeNormalizedAdmin({
      id: "user-rol",
      email: "roles@example.com",
      isRootAdmin: false,
      permissions: ["roles:view"],
      role: {
        id: "role-rol",
        name: "Role Auditor",
        isSystem: false,
        permissions: ["roles:view"],
      },
    });

    assert.deepEqual(
      getAllowedNavSections(roleAdmin).map((s) => s.href),
      ["/account-roles"],
    );
    assert.equal(canAccessRoute(roleAdmin, "/roles"), true);
    assert.equal(canAccessRoute(roleAdmin, "/moderators"), true);
    assert.equal(canAccessRoute(roleAdmin, "/account-roles"), true);
    assert.equal(canAccessRoute(reportViewer, "/roles"), false);
  });

  test.it("handles zero-permission roles safely with no nav sections and / fallback", () => {
    const emptyUser = makeNormalizedAdmin({
      id: "user-none",
      email: "none@example.com",
      isRootAdmin: false,
      permissions: [],
      role: {
        id: "role-none",
        name: "Empty Role",
        isSystem: false,
        permissions: [],
      },
    });

    assert.deepEqual(getAllowedNavSections(emptyUser), []);
    assert.equal(canAccessRoute(emptyUser, "/"), true);
    assert.equal(canAccessRoute(emptyUser, "/dashboard"), false);
    assert.equal(canAccessRoute(emptyUser, "/settings"), false);
    assert.equal(getDefaultAllowedRoute(emptyUser), "/");
  });
});

test.describe("Auth storage lifecycle", () => {
  test.it("stores, reads, updates, expires, and clears auth session cleanly", async () => {
    await withBrowserEnv(() => {
      const admin = makeNormalizedAdmin({
        id: "u-1",
        email: "op@example.com",
        isRootAdmin: false,
        permissions: ["events:view"],
        role: {
          id: "r-1",
          name: "Event Viewer",
          isSystem: false,
          permissions: ["events:view"],
        },
      });

      const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const pastIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();

      assert.equal(isTokenExpired(futureIso), false);
      assert.equal(isTokenExpired(pastIso), true);

      setStoredAuth("jwt-token-123", futureIso, admin);
      assert.equal(getStoredToken(), "jwt-token-123");
      assert.equal(getStoredAdmin()?.role?.name, "Event Viewer");
      assert.ok(getStoredRawAdmin());

      const updated = makeNormalizedAdmin({
        id: "u-1",
        email: "op@example.com",
        isRootAdmin: false,
        permissions: ["events:view", "events:manage"],
        role: {
          id: "r-1",
          name: "Event operator",
          isSystem: false,
          permissions: ["events:view", "events:manage"],
        },
      });
      updateStoredAdmin(updated);
      assert.equal(getStoredToken(), "jwt-token-123");
      assert.equal(getStoredAdmin()?.role?.name, "Event operator");
      assert.equal(hasPermission(getStoredAdmin(), "events:manage"), true);

      setStoredAuth("expired-token", pastIso, admin);
      assert.equal(getStoredToken(), null);

      clearStoredAuth();
      assert.equal(getStoredToken(), null);
      assert.equal(getStoredAdmin(), null);
    });
  });

  test.it("notifies and unsubscribes unauthorized handlers", () => {
    let calls = 0;
    const unsubscribe = onUnauthorized(() => {
      calls += 1;
    });

    notifyUnauthorized();
    assert.equal(calls, 1);

    unsubscribe();
    notifyUnauthorized();
    assert.equal(calls, 1);
  });

  test.it("detects expired JWT exp claims even without stored expiresAt and ignores blank tokens", async () => {
    await withBrowserEnv(() => {
      const makeJwt = (expSeconds: number) => {
        const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
        const payload = Buffer.from(JSON.stringify({ sub: "admin-1", exp: expSeconds })).toString("base64url");
        return `${header}.${payload}.sig`;
      };

      const validJwt = makeJwt(Math.floor(Date.now() / 1000) + 3600);
      const expiredJwt = makeJwt(Math.floor(Date.now() / 1000) - 60);

      localStorage.setItem("tickmein_admin_jwt_token", validJwt);
      assert.equal(getStoredToken(), validJwt);

      localStorage.setItem("tickmein_admin_jwt_token", expiredJwt);
      assert.equal(getStoredToken(), null);

      localStorage.setItem("tickmein_admin_jwt_token", "undefined");
      assert.equal(getStoredToken(), null);

      localStorage.setItem("tickmein_admin_jwt_token", "   ");
      assert.equal(getStoredToken(), null);
    });
  });

  test.it("verifies stored admin token before authenticating or routing to login", async () => {
    await withBrowserEnv(async () => {
      const owner = makeNormalizedAdmin({
        id: "owner-1",
        email: "owner@example.com",
        isRootAdmin: true,
        permissions: ["*"],
        role: null,
      });
      const futureIso = new Date(Date.now() + 3600_000).toISOString();

      // 1. No token -> unauthenticated without calling backend
      let fetchCalls = 0;
      const missingRes = await verifyStoredSession(async () => {
        fetchCalls += 1;
        return owner;
      });
      assert.equal(fetchCalls, 0);
      assert.equal(missingRes.authenticated, false);
      assert.equal(missingRes.reason, "no_token");

      // 2. Valid token without cached profile -> verifies via backend and authenticates
      localStorage.setItem("tickmein_admin_jwt_token", "valid-admin-token");
      localStorage.setItem("tickmein_admin_token_expires_at", futureIso);
      const validRes = await verifyStoredSession(async () => {
        fetchCalls += 1;
        return owner;
      });
      assert.equal(fetchCalls, 1);
      assert.equal(validRes.authenticated, true);
      assert.equal(validRes.reason, "verified");
      assert.equal(validRes.admin?.email, "owner@example.com");
      assert.equal(getStoredAdmin()?.isRootAdmin, true);

      // 3. Cached profile + revoked token (401) -> clears auth and rejects before routing into portal
      setStoredAuth("revoked-token", futureIso, owner);
      const revokedRes = await verifyStoredSession(async () => {
        throw new ApiError("Invalid token", 401);
      });
      assert.equal(revokedRes.authenticated, false);
      assert.equal(revokedRes.reason, "unauthorized");
      assert.equal(getStoredToken(), null);
      assert.equal(getStoredAdmin(), null);

      // 4. Transient network error with valid cached RBAC profile -> preserves session
      setStoredAuth("valid-offline-token", futureIso, owner);
      const offlineCachedRes = await verifyStoredSession(async () => {
        throw new ApiError("Network error", 0, "NETWORK_ERROR");
      });
      assert.equal(offlineCachedRes.authenticated, true);
      assert.equal(offlineCachedRes.reason, "cached_offline");
      assert.equal(offlineCachedRes.admin?.email, "owner@example.com");

      // 5. Transient network error with token only (no cached profile) -> unverified without wiping token
      clearStoredAuth();
      localStorage.setItem("tickmein_admin_jwt_token", "token-only");
      const unverifiedRes = await verifyStoredSession(async () => {
        throw new ApiError("Network error", 0, "NETWORK_ERROR");
      });
      assert.equal(unverifiedRes.authenticated, false);
      assert.equal(unverifiedRes.reason, "unverified");
      assert.equal(getStoredToken(), "token-only");
    });
  });
});

test.describe("API client RBAC endpoints and error handling", () => {
  test.it("logs in and fetches current /auth/admin/me profile with role and permissions", async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    await withBrowserEnv(
      async (requests) => {
        const loginData = await adminLogin({
          email: "operator@example.com",
          password: "Use-A-Strong-Password",
        });

        assert.equal(loginData.token, "bearer-jwt-xyz");
        assert.equal(loginData.admin.role?.name, "Event operator");
        assert.equal(hasPermission(loginData.admin, "events:manage"), true);

        setStoredAuth(loginData.token, loginData.expiresAt, loginData.admin);

        const me = await getAdminProfile();
        assert.equal(me.isRootAdmin, true);
        assert.deepEqual(getEffectivePermissions(me), ["*"]);

        assert.equal(requests[0]?.method, "POST");
        assert.ok(requests[0]?.url.endsWith("/api/v1/auth/admin/login"));
        assert.equal(requests[1]?.method, "GET");
        assert.ok(requests[1]?.url.endsWith("/api/v1/auth/admin/me"));
        assert.equal(
          requests[1]?.headers.authorization,
          "Bearer bearer-jwt-xyz",
        );
      },
      (req) => {
        if (req.url.endsWith("/api/v1/auth/admin/login")) {
          return jsonResponse(200, {
            success: true,
            message: "Signed in",
            data: {
              token: "bearer-jwt-xyz",
              tokenType: "Bearer",
              expiresAt: futureIso,
              admin: {
                id: "user-1",
                email: "operator@example.com",
                isRootAdmin: false,
                permissions: ["events:view", "events:manage"],
                role: {
                  id: "role-event-op",
                  name: "Event operator",
                  isSystem: false,
                  permissions: [PERMISSION_CATALOG[6], PERMISSION_CATALOG[7]],
                },
              },
            },
          });
        }
        if (req.url.endsWith("/api/v1/auth/admin/me")) {
          return jsonResponse(200, {
            success: true,
            message: "Profile loaded",
            data: {
              id: "owner-1",
              email: "owner@example.com",
              isRootAdmin: true,
              role: null,
              permissions: ["*"],
            },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("queries permission catalog and handles role CRUD including empty permissionIds and 409 conflicts", async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    await withBrowserEnv(
      async (requests) => {
        const owner = makeNormalizedAdmin({
          id: "owner-1",
          email: "owner@example.com",
          isRootAdmin: true,
          permissions: ["*"],
          role: null,
        });
        setStoredAuth("token-rbac", futureIso, owner);

        const permissions = await listPermissions();
        assert.equal(permissions.length, PERMISSION_CATALOG.length);

        const roles = await listRoles();
        assert.equal(roles.length, 1);
        assert.equal(roles[0]?.name, "Event operator");

        const singleRole = await getRole("role-event-op");
        assert.equal(singleRole.id, "role-event-op");

        const noGrantResult = await createRole({
          name: "Empty Role",
          description: "No grants yet",
          permissionIds: [],
        });
        assert.equal(noGrantResult.role.name, "Empty Role");

        const noGrantBody = JSON.parse(requests[3]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("permissionIds" in noGrantBody, false);

        const withGrantResult = await createRole({
          name: "Event operator",
          description: "Can view and activate events",
          permissionIds: ["perm-evt-view", "perm-evt-manage"],
        });
        assert.equal(withGrantResult.role.permissions?.length, 2);
        const withGrantBody = JSON.parse(
          requests[4]?.bodyText ?? "{}",
        ) as Record<string, unknown>;
        assert.deepEqual(withGrantBody.permissionIds, [
          "perm-evt-view",
          "perm-evt-manage",
        ]);

        const clearedResult = await updateRole("role-event-op", {
          permissionIds: [],
        });
        assert.equal(clearedResult.role.permissions?.length, 0);
        const clearBody = JSON.parse(requests[5]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.deepEqual(clearBody.permissionIds, []);

        await assert.rejects(
          () => updateRole("role-system", { name: "Renamed System" }),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "SYSTEM_ROLE",
        );

        await assert.rejects(
          () => deleteRole("role-in-use"),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "ROLE_IN_USE",
        );
      },
      (req) => {
        if (req.url.endsWith("/api/v1/admin/permissions")) {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: PERMISSION_CATALOG,
          });
        }
        if (req.url.endsWith("/api/v1/admin/roles") && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: [
              makeRoleFixture("role-event-op", "Event operator", [
                PERMISSION_CATALOG[6],
                PERMISSION_CATALOG[7],
              ]),
            ],
          });
        }
        if (
          req.url.endsWith("/api/v1/admin/roles/role-event-op") &&
          req.method === "GET"
        ) {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: makeRoleFixture("role-event-op", "Event operator", [
              PERMISSION_CATALOG[6],
              PERMISSION_CATALOG[7],
            ]),
          });
        }
        if (req.url.endsWith("/api/v1/admin/roles") && req.method === "POST") {
          const body = JSON.parse(req.bodyText ?? "{}") as {
            name: string;
            description?: string;
            permissionIds?: string[];
          };
          const granted = PERMISSION_CATALOG.filter((p) =>
            (body.permissionIds ?? []).includes(p.id),
          );
          return jsonResponse(201, {
            success: true,
            message: "Role created",
            data: makeRoleFixture("role-new", body.name, granted, {
              description: body.description,
            }),
          });
        }
        if (
          req.url.endsWith("/api/v1/admin/roles/role-event-op") &&
          req.method === "PUT"
        ) {
          return jsonResponse(200, {
            success: true,
            message: "Role updated",
            data: makeRoleFixture("role-event-op", "Event operator", []),
          });
        }
        if (
          req.url.endsWith("/api/v1/admin/roles/role-system") &&
          req.method === "PUT"
        ) {
          return jsonResponse(409, {
            success: false,
            message: "System role cannot be modified",
            error: { code: "SYSTEM_ROLE" },
          });
        }
        if (
          req.url.endsWith("/api/v1/admin/roles/role-in-use") &&
          req.method === "DELETE"
        ) {
          return jsonResponse(409, {
            success: false,
            message: "Role is assigned to existing admin users",
            error: { code: "ROLE_IN_USE" },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("manages admin users via /admin/users with roleId", async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    await withBrowserEnv(
      async (requests) => {
        const owner = makeNormalizedAdmin({
          id: "owner-1",
          email: "owner@example.com",
          isRootAdmin: true,
          permissions: ["*"],
          role: null,
        });
        setStoredAuth("token-users", futureIso, owner);

        const users = await listAdminUsers();
        assert.equal(users.length, 1);
        assert.equal(users[0]?.role?.name, "Event operator");

        const created = await createAdminUser({
          email: "operator2@example.com",
          password: "Use-A-Strong-Password",
          roleId: "role-event-op",
        });
        assert.equal(created.user.email, "operator2@example.com");

        const createBody = JSON.parse(requests[1]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal(createBody.roleId, "role-event-op");
        assert.equal("role" in createBody, false);

        const updated = await updateAdminUser("u-2", {
          roleId: "role-rep",
        });
        assert.equal(updated.user.role?.id, "role-rep");

        const deleted = await deleteAdminUser("u-2");
        assert.equal(deleted.deleted, true);
        assert.ok(requests[3]?.url.endsWith("/api/v1/admin/users/u-2"));
        assert.equal(requests[3]?.method, "DELETE");
      },
      (req) => {
        if (req.url.endsWith("/api/v1/admin/users") && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: [
              {
                id: "u-1",
                email: "operator@example.com",
                roleId: "role-event-op",
                role: {
                  id: "role-event-op",
                  name: "Event operator",
                  isSystem: false,
                  permissions: [PERMISSION_CATALOG[6], PERMISSION_CATALOG[7]],
                },
                createdAt: "2026-12-08T17:07:00.000Z",
                updatedAt: "2026-12-08T17:07:00.000Z",
              },
            ],
          });
        }
        if (req.url.endsWith("/api/v1/admin/users") && req.method === "POST") {
          const body = JSON.parse(req.bodyText ?? "{}") as {
            email: string;
            roleId: string;
          };
          return jsonResponse(201, {
            success: true,
            message: "Admin user created",
            data: {
              id: "u-2",
              email: body.email,
              roleId: body.roleId,
              role: {
                id: body.roleId,
                name: "Event operator",
                isSystem: false,
                permissions: [PERMISSION_CATALOG[6], PERMISSION_CATALOG[7]],
              },
              createdAt: "2026-12-08T17:07:00.000Z",
              updatedAt: "2026-12-08T17:07:00.000Z",
            },
          });
        }
        if (
          req.url.endsWith("/api/v1/admin/users/u-2") &&
          req.method === "PUT"
        ) {
          return jsonResponse(200, {
            success: true,
            message: "Admin user updated",
            data: {
              id: "u-2",
              email: "operator2@example.com",
              roleId: "role-rep",
              role: {
                id: "role-rep",
                name: "Auditor",
                isSystem: false,
                permissions: [PERMISSION_CATALOG[8]],
              },
              createdAt: "2026-12-08T17:07:00.000Z",
              updatedAt: "2026-12-08T17:08:00.000Z",
            },
          });
        }
        if (
          req.url.endsWith("/api/v1/admin/users/u-2") &&
          req.method === "DELETE"
        ) {
          return jsonResponse(200, {
            success: true,
            message: "Admin user deleted",
            data: { id: "u-2" },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("preserves session on 403 FORBIDDEN (including blob export) and clears/notifies only on 401", async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    await withBrowserEnv(
      async () => {
        const limitedUser = makeNormalizedAdmin({
          id: "u-limited",
          email: "limited@example.com",
          isRootAdmin: false,
          permissions: ["events:view"],
          role: {
            id: "role-evt-view",
            name: "Event Viewer",
            isSystem: false,
            permissions: ["events:view"],
          },
        });
        setStoredAuth("token-limited", futureIso, limitedUser);

        let unauthorizedEvents = 0;
        const unsubscribe = onUnauthorized(() => {
          unauthorizedEvents += 1;
        });

        try {
          await assert.rejects(
            () => listRoles(),
            (err: unknown) =>
              err instanceof ApiError &&
              err.status === 403 &&
              err.code === "FORBIDDEN",
          );
          assert.equal(getStoredToken(), "token-limited");
          assert.equal(unauthorizedEvents, 0);

          await assert.rejects(
            () => downloadAttendeeExcelExport(),
            (err: unknown) =>
              err instanceof ApiError &&
              err.status === 403 &&
              err.code === "FORBIDDEN",
          );
          assert.equal(getStoredToken(), "token-limited");
          assert.equal(unauthorizedEvents, 0);

          await assert.rejects(
            () => listPermissions(),
            (err: unknown) => err instanceof ApiError && err.status === 401,
          );
          assert.equal(unauthorizedEvents, 1);
        } finally {
          unsubscribe();
        }
      },
      (req) => {
        if (req.url.endsWith("/api/v1/admin/roles")) {
          return jsonResponse(403, {
            success: false,
            message: "Missing required permission: roles:view",
            error: { code: "FORBIDDEN" },
          });
        }
        if (req.url.includes("/export")) {
          return jsonResponse(403, {
            success: false,
            message: "Missing required permission: attendees:export",
            error: { code: "FORBIDDEN" },
          });
        }
        if (req.url.endsWith("/api/v1/admin/permissions")) {
          return jsonResponse(401, {
            success: false,
            message: "Invalid or retired token",
            error: { code: "UNAUTHORIZED" },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("encodes Scan ID into valid Code 128B barcode and QR Code matrices", () => {
    const scanId = "ABCDEFGH23";
    assert.equal(SCAN_ID_REGEX.test(scanId), true);
    assert.equal(SCAN_ID_REGEX.test("EVT-000001"), false);

    const bar = encodeCode128B(scanId);
    // Start B (11) + 10 chars (110) + Checksum (11) + Stop (13) + 2*10 quiet = 165 modules
    assert.equal(bar.totalModules, 165);
    assert.ok(bar.svg.includes("<svg"));
    assert.ok(bar.svg.includes(`Barcode for ${scanId}`));

    const qr = encodeQrCode(scanId, 4);
    assert.equal(qr.size, 21);
    // Top-left finder corners and dark module check
    assert.equal(qr.modules[0][0], true);
    assert.equal(qr.modules[0][6], true);
    assert.equal(qr.modules[6][0], true);
    assert.equal(qr.modules[3][3], true);
    assert.equal(qr.modules[qr.size - 8][8], true);
    assert.ok(qr.svg.includes(`QR Code for ${scanId}`));
  });
});

test.describe("Event-scoped attendee permissions and API endpoints", () => {
  test.it("grants /attendees access for new attendee permissions without exposing /import", () => {
    for (const perm of [
      "attendees:restore",
      "attendees:configure",
      "attendees:manage_fields",
      "attendees:export",
    ]) {
      const admin = makeNormalizedAdmin({
        id: `u-${perm}`,
        email: `${perm}@example.com`,
        isRootAdmin: false,
        permissions: [perm],
        role: {
          id: `r-${perm}`,
          name: perm,
          isSystem: false,
          permissions: [perm],
        },
      });
      assert.deepEqual(
        getAllowedNavSections(admin).map((s) => s.href),
        ["/attendees"],
      );
      assert.equal(canAccessRoute(admin, "/attendees"), true);
      assert.equal(canAccessRoute(admin, "/import"), false);
    }

    const generateOnly = makeNormalizedAdmin({
      id: "u-gen-only",
      email: "gen@example.com",
      isRootAdmin: false,
      permissions: ["attendees:generate_ids"],
      role: {
        id: "r-gen",
        name: "Generator",
        isSystem: false,
        permissions: ["attendees:generate_ids"],
      },
    });
    assert.deepEqual(getAllowedNavSections(generateOnly), []);
    assert.equal(canAccessRoute(generateOnly, "/attendees"), false);
  });

  test.it("handles event attendee config, dynamic fields, order IDs, attendees, audit, import, and export", async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const eventId = "evt-123";

    await withBrowserEnv(
      async (requests) => {
        const owner = makeNormalizedAdmin({
          id: "owner-1",
          email: "owner@example.com",
          isRootAdmin: true,
          permissions: ["*"],
          role: null,
        });
        setStoredAuth("token-evt-att", futureIso, owner);

        // 1. Config read & update
        const cfg = await getEventAttendeeConfig(eventId);
        assert.equal(cfg.codeFormat, "BARCODE");
        assert.equal(cfg.attendeeSchemaVersion, 1);

        const updatedCfg = await updateEventAttendeeConfig(eventId, {
          codeFormat: "QR",
          orderIdConfig: {
            preset: "custom",
            method: "sequential",
            length: 10,
            uppercase: false,
            lowercase: false,
            numbers: true,
            specialCharacters: false,
            specialCharacterSet: "-_",
            prefix: "EVT",
            separator: "-",
          },
          orderIdExcelAliases: ["Order ID", "Registration Code"],
        });
        assert.equal(updatedCfg.config.codeFormat, "QR");
        const cfgUpdateBody = JSON.parse(requests[1]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal(cfgUpdateBody.codeFormat, "QR");
        assert.deepEqual(cfgUpdateBody.orderIdExcelAliases, [
          "Order ID",
          "Registration Code",
        ]);

        // 2. Dynamic fields create (non-choice omits options), list, update, reorder, archive, restore
        const fields = await listAttendeeFields(eventId, true);
        assert.equal(fields.length, 1);
        assert.ok(requests[2]?.url.endsWith(`/admin/events/${eventId}/attendee-fields?includeArchived=true`));

        const createdStringField = await createAttendeeField(eventId, {
          fieldKey: "company",
          fieldName: "Company",
          dataType: "STRING",
          isRequired: false,
          excelAliases: ["Org"],
          displayOrder: 1,
        });
        assert.equal(createdStringField.field.fieldKey, "company");
        const createFieldBody = JSON.parse(requests[3]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("options" in createFieldBody, false);

        const updatedField = await updateAttendeeField(eventId, "fld-1", {
          fieldName: "Meal Choice",
          defaultValue: null,
        });
        assert.equal(updatedField.field.fieldName, "Meal Choice");
        assert.equal(requests[4]?.method, "PATCH");

        const reordered = await reorderAttendeeFields(eventId, [
          "meal_preference",
          "company",
        ]);
        assert.equal(reordered.fields.length, 2);
        assert.equal(requests[5]?.method, "PUT");

        await archiveAttendeeField(eventId, "fld-2");
        assert.ok(requests[6]?.url.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2/archive`));
        await restoreAttendeeField(eventId, "fld-2");
        assert.ok(requests[7]?.url.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2/restore`));

        // 3. Order IDs generate & void
        const gen = await generateEventOrderIds(eventId, 2);
        assert.deepEqual(gen.result.orderIds, ["EVT-000001", "EVT-000002"]);
        const voided = await voidEventOrderId(eventId, "EVT-000002");
        assert.equal(voided.result.state, "VOID");

        await assert.rejects(
          () => voidEventOrderId(eventId, "EVT-ASSIGNED"),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "ORDER_ID_NOT_RESERVED",
        );

        // 4. Event-scoped attendees list (mutually exclusive sortField vs sortBy, includeArchived, fieldFilters), CRUD, archive, restore, activity
        const attList = await listEventAttendees(eventId, {
          page: 1,
          pageSize: 25,
          includeArchived: true,
          fieldFilters: { meal_preference: "VEG", age: 21 },
          sortField: "age",
          sortOrder: "desc",
        });
        assert.equal(attList.items.length, 1);
        const listUrl = new URL(requests[11]!.url);
        assert.equal(listUrl.searchParams.get("includeArchived"), "true");
        assert.equal(listUrl.searchParams.get("sortField"), "age");
        assert.equal(listUrl.searchParams.has("sortBy"), false);
        assert.deepEqual(
          JSON.parse(listUrl.searchParams.get("fieldFilters") || "{}"),
          { meal_preference: "VEG", age: 21 },
        );

        const createdAtt = await createEventAttendee(eventId, {
          orderId: "EVT-000001",
          name: "Alex Doe",
          customValues: { meal_preference: "VEG" },
        });
        assert.equal(createdAtt.attendee.orderId, "EVT-000001");
        assert.equal(createdAtt.attendee.scanId, "ABCDEFGH23");
        const createAttBody = JSON.parse(requests[12]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("scanId" in createAttBody, false);

        const attDetail = await getEventAttendee(eventId, "att-1");
        assert.equal(attDetail.scanId, "ABCDEFGH23");
        assert.equal(attDetail.entryStats?.totalEntries, 1);

        const updatedAtt = await updateEventAttendee(eventId, "att-1", {
          name: "Alexandra Doe",
          customValues: { meal_preference: null },
        });
        assert.equal(updatedAtt.attendee.name, "Alexandra Doe");
        const updateAttBody = JSON.parse(requests[14]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("scanId" in updateAttBody, false);

        const archivedAtt = await archiveEventAttendee(eventId, "att-1");
        assert.equal(archivedAtt.archived, true);
        assert.equal(requests[15]?.method, "DELETE");

        const restoredAtt = await restoreEventAttendee(eventId, "att-1");
        assert.equal(restoredAtt.result.restored, true);

        const activity = await getEventAttendeeActivity(eventId, "att-1", 1, 25);
        assert.equal(activity.entries.items.length, 0);

        // 5. Event audit
        const audit = await listEventAudit(eventId, {
          action: "attendee.restored",
          entityType: "attendee",
        });
        assert.equal(audit.items.length, 1);
        const auditUrl = new URL(requests[18]!.url);
        assert.equal(auditUrl.searchParams.get("action"), "attendee.restored");

        // 6. Import preview, confirm, history
        const sampleFile = new File(["Order ID,Name\nEVT-1,Alex\n"], "attendees.csv", {
          type: "text/csv",
        });
        const preview = await importEventAttendeesPreview(eventId, sampleFile, {
          order_id: "Order ID",
          name: "Name",
        });
        assert.equal(preview.importId, "imp-1");
        assert.ok(requests[19]?.formData instanceof FormData);
        assert.equal(
          requests[19]?.formData?.get("mapping"),
          JSON.stringify({ order_id: "Order ID", name: "Name" }),
        );

        const confirmed = await importEventAttendeesConfirm(eventId, "imp-1");
        assert.equal(confirmed.imported, 1);
        assert.equal(confirmed.importedRows?.[0]?.orderId, "EVT-1");
        assert.equal(confirmed.importedRows?.[0]?.scanId, "ABCDEFGH23");

        const history = await listEventImportHistory(eventId);
        assert.equal(history.length, 1);

        // 7. Dynamic event export flags
        await downloadEventAttendeesExport(eventId, {
          includeArchivedAttendees: true,
          includeArchivedFields: true,
        });
        const exportUrl = new URL(requests[22]!.url);
        assert.equal(exportUrl.pathname.endsWith(`/admin/events/${eventId}/attendees/export`), true);
        assert.equal(exportUrl.searchParams.get("includeArchivedAttendees"), "true");
        assert.equal(exportUrl.searchParams.get("includeArchivedFields"), "true");
        assert.equal(exportUrl.searchParams.has("includeArchived"), false);
      },
      (req) => {
        const pathname = new URL(req.url).pathname;
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-config`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              id: eventId,
              orderIdConfig: {
                preset: "random_alphanumeric",
                method: "random",
                length: 8,
                uppercase: true,
                lowercase: false,
                numbers: true,
                specialCharacters: false,
                specialCharacterSet: "-_",
                prefix: "",
                separator: "",
              },
              codeFormat: "BARCODE",
              attendeeSchemaVersion: 1,
              orderIdExcelAliases: ["Order ID"],
              nameExcelAliases: ["Name"],
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-config`) && req.method === "PUT") {
          const body = JSON.parse(req.bodyText ?? "{}") as Record<string, unknown>;
          return jsonResponse(200, {
            success: true,
            message: "Updated",
            data: {
              id: eventId,
              orderIdConfig: body.orderIdConfig,
              codeFormat: body.codeFormat ?? "QR",
              attendeeSchemaVersion: 2,
              orderIdExcelAliases: body.orderIdExcelAliases ?? ["Order ID"],
              nameExcelAliases: ["Name"],
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-fields`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: [
              {
                id: "fld-1",
                eventId,
                fieldKey: "meal_preference",
                fieldName: "Meal Preference",
                dataType: "SELECT",
                isRequired: true,
                excelAliases: ["Meal"],
                options: ["VEG", "NON_VEG"],
                defaultValue: "VEG",
                displayOrder: 0,
                isActive: true,
                createdAt: "2026-12-08T00:00:00Z",
                updatedAt: "2026-12-08T00:00:00Z",
              },
            ],
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-fields`) && req.method === "POST") {
          const body = JSON.parse(req.bodyText ?? "{}") as Record<string, unknown>;
          return jsonResponse(201, {
            success: true,
            message: "Created",
            data: {
              id: "fld-2",
              eventId,
              fieldKey: body.fieldKey,
              fieldName: body.fieldName,
              dataType: body.dataType,
              isRequired: body.isRequired,
              excelAliases: body.excelAliases,
              displayOrder: body.displayOrder,
              isActive: true,
              createdAt: "2026-12-08T00:00:00Z",
              updatedAt: "2026-12-08T00:00:00Z",
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-1`) && req.method === "PATCH") {
          return jsonResponse(200, {
            success: true,
            message: "Updated",
            data: {
              id: "fld-1",
              eventId,
              fieldKey: "meal_preference",
              fieldName: "Meal Choice",
              dataType: "SELECT",
              isRequired: true,
              excelAliases: ["Meal"],
              options: ["VEG", "NON_VEG"],
              defaultValue: null,
              displayOrder: 0,
              isActive: true,
              createdAt: "2026-12-08T00:00:00Z",
              updatedAt: "2026-12-08T00:01:00Z",
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-fields/order`) && req.method === "PUT") {
          return jsonResponse(200, {
            success: true,
            message: "Reordered",
            data: [
              { id: "fld-1", eventId, fieldKey: "meal_preference", fieldName: "Meal Choice", dataType: "SELECT", isRequired: true, excelAliases: [], displayOrder: 0, isActive: true, createdAt: "", updatedAt: "" },
              { id: "fld-2", eventId, fieldKey: "company", fieldName: "Company", dataType: "STRING", isRequired: false, excelAliases: [], displayOrder: 1, isActive: true, createdAt: "", updatedAt: "" },
            ],
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2/archive`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Archived",
            data: { id: "fld-2", eventId, fieldKey: "company", fieldName: "Company", dataType: "STRING", isRequired: false, excelAliases: [], displayOrder: 1, isActive: false, createdAt: "", updatedAt: "" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2/restore`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Restored",
            data: { id: "fld-2", eventId, fieldKey: "company", fieldName: "Company", dataType: "STRING", isRequired: false, excelAliases: [], displayOrder: 1, isActive: true, createdAt: "", updatedAt: "" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/order-ids/generate`) && req.method === "POST") {
          return jsonResponse(201, {
            success: true,
            message: "Generated",
            data: { eventId, orderIds: ["EVT-000001", "EVT-000002"], state: "RESERVED" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/order-ids/EVT-000002/void`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Voided",
            data: { eventId, orderId: "EVT-000002", state: "VOID" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/order-ids/EVT-ASSIGNED/void`) && req.method === "POST") {
          return jsonResponse(409, {
            success: false,
            message: "Order ID is already assigned",
            error: { code: "ORDER_ID_NOT_RESERVED" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              items: [{ id: "att-1", eventId, orderId: "EVT-000001", scanId: "ABCDEFGH23", name: "Alex Doe", customValues: { meal_preference: "VEG" }, archivedAt: null, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z" }],
              pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees`) && req.method === "POST") {
          const body = JSON.parse(req.bodyText ?? "{}") as { orderId: string; name: string; customValues?: Record<string, unknown> };
          return jsonResponse(201, {
            success: true,
            message: "Created",
            data: { id: "att-1", eventId, orderId: body.orderId, scanId: "ABCDEFGH23", name: body.name, customValues: body.customValues, archivedAt: null, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/att-1`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              id: "att-1",
              eventId,
              orderId: "EVT-000001",
              scanId: "ABCDEFGH23",
              name: "Alex Doe",
              entryStats: { totalEntries: 1, firstEntryAt: "2026-12-08T01:00:00Z", lastEntryAt: "2026-12-08T01:00:00Z" },
              recentEntries: [],
              createdAt: "2026-12-08T00:00:00Z",
              updatedAt: "2026-12-08T00:00:00Z",
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/att-1`) && req.method === "PUT") {
          return jsonResponse(200, {
            success: true,
            message: "Updated",
            data: { id: "att-1", eventId, orderId: "EVT-000001", scanId: "ABCDEFGH23", name: "Alexandra Doe", customValues: {}, archivedAt: null, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:05:00Z" },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/att-1`) && req.method === "DELETE") {
          return jsonResponse(200, {
            success: true,
            message: "Archived",
            data: { archived: true },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/att-1/restore`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Restored",
            data: {
              attendee: { id: "att-1", eventId, orderId: "EVT-000001", name: "Alexandra Doe", archivedAt: null, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:06:00Z" },
              restored: true,
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/att-1/activity`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              attendee: { id: "att-1", eventId, orderId: "EVT-000001", name: "Alexandra Doe", createdAt: "", updatedAt: "" },
              entries: { items: [], pagination: { page: 1, pageSize: 25, total: 0, totalPages: 1 } },
              rejectedAttempts: [],
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/audit`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              items: [{ id: "aud-1", eventId, actorIdentifier: "owner@example.com", action: "attendee.restored", entityType: "attendee", entityId: "att-1", before: { archivedAt: "2026-12-08" }, after: { archivedAt: null }, createdAt: "2026-12-08T00:06:00Z" }],
              pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/import/preview`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Preview ready",
            data: {
              importId: "imp-1",
              fileName: "attendees.csv",
              expiresAt: futureIso,
              totalRows: 1,
              validCount: 1,
              existingCount: 0,
              invalidCount: 0,
              invalidRows: [],
              existingRows: [],
              validRows: [{ rowNumber: 2, orderId: "EVT-1", name: "Alex" }],
              validRowsTruncated: false,
              proposedMapping: { order_id: "Order ID", name: "Name" },
              unmappedColumns: [],
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/import/confirm`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Imported",
            data: {
              totalRows: 1,
              imported: 1,
              skipped: 0,
              failed: 0,
              errors: [],
              skippedRows: [],
              importedRows: [
                {
                  rowNumber: 2,
                  attendeeId: "att-1",
                  orderId: "EVT-1",
                  scanId: "ABCDEFGH23",
                  name: "Alex",
                },
              ],
              alreadyConfirmed: false,
            },
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/import/history`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: [{ id: "imp-1", fileName: "attendees.csv", status: "COMPLETED", totalRows: 1, importedCount: 1, skippedCount: 0, failedCount: 0, createdAt: "2026-12-08T00:06:00Z" }],
          });
        }
        if (pathname.endsWith(`/admin/events/${eventId}/attendees/export`) && req.method === "GET") {
          return new Response("xlsx-bytes", {
            status: 200,
            headers: {
              "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "Content-Disposition": 'attachment; filename="event-attendees-20261211.xlsx"',
            },
          }) as unknown as FetchResponse;
        }
        return jsonResponse(404, { success: false, message: `Not found: ${pathname}` });
      },
    );
  });

  test.it("sends required eventId on counter creation and handles COUNTER_SESSION_ACTIVE on reassignment", async () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    await withBrowserEnv(
      async (requests) => {
        const owner = makeNormalizedAdmin({
          id: "owner-1",
          email: "owner@example.com",
          isRootAdmin: true,
          permissions: ["*"],
          role: null,
        });
        setStoredAuth("token-ctr", futureIso, owner);

        const created = await createCounter({
          counterId: "COUNTER_01",
          deviceId: "DEV_01",
          loginId: "ctr01",
          password: "StrongPassword123",
          assignedOperator: "Ananya",
          eventId: "evt-1",
        });
        assert.equal(created.counter.eventId, "evt-1");
        const createBody = JSON.parse(requests[0]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal(createBody.eventId, "evt-1");

        await assert.rejects(
          () => updateCounter("ctr-uuid", { eventId: "evt-2" }),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "COUNTER_SESSION_ACTIVE",
        );
      },
      (req) => {
        const pathname = new URL(req.url).pathname;
        if (pathname.endsWith("/admin/counters") && req.method === "POST") {
          const body = JSON.parse(req.bodyText ?? "{}") as Record<string, unknown>;
          return jsonResponse(201, {
            success: true,
            message: "Created",
            data: {
              id: "ctr-uuid",
              counterId: body.counterId,
              deviceId: body.deviceId,
              loginId: body.loginId,
              assignedOperator: body.assignedOperator,
              eventId: body.eventId,
              isEnabled: true,
              liveStatus: "INACTIVE",
              allowMultipleSessions: false,
              createdAt: "2026-12-08T00:00:00Z",
              updatedAt: "2026-12-08T00:00:00Z",
            },
          });
        }
        if (pathname.endsWith("/admin/counters/ctr-uuid") && req.method === "PUT") {
          return jsonResponse(409, {
            success: false,
            message: "Cannot change eventId while counter has an active session",
            error: { code: "COUNTER_SESSION_ACTIVE" },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("encodes Scan ID into valid Code 128B barcode and QR Code matrices", () => {
    const scanId = "ABCDEFGH23";
    assert.equal(SCAN_ID_REGEX.test(scanId), true);
    assert.equal(SCAN_ID_REGEX.test("EVT-000001"), false);

    const bar = encodeCode128B(scanId);
    // Start B (11) + 10 chars (110) + Checksum (11) + Stop (13) + 2*10 quiet = 165 modules
    assert.equal(bar.totalModules, 165);
    assert.ok(bar.svg.includes("<svg"));
    assert.ok(bar.svg.includes(`Barcode for ${scanId}`));

    const qr = encodeQrCode(scanId, 4);
    assert.equal(qr.size, 21);
    // Top-left finder corners and dark module check
    assert.equal(qr.modules[0][0], true);
    assert.equal(qr.modules[0][6], true);
    assert.equal(qr.modules[6][0], true);
    assert.equal(qr.modules[3][3], true);
    assert.equal(qr.modules[qr.size - 8][8], true);
    assert.ok(qr.svg.includes(`QR Code for ${scanId}`));
  });

  test.it(
    "omits blank orderId on createEventAttendee and returns generated IDs and importedRows",
    async () => {
      const futureIso = new Date(Date.now() + 3600_000).toISOString();
      const eventId = "evt-auto-1";
      await withBrowserEnv(
        async (requests) => {
          const owner = makeNormalizedAdmin({
            id: "owner-1",
            email: "owner@example.com",
            isRootAdmin: true,
            permissions: ["*"],
            role: null,
          });
          setStoredAuth("token-auto-id", futureIso, owner);

          const omitted = await createEventAttendee(eventId, {
            name: "Auto ID Attendee",
            customValues: { meal_preference: "VEG" },
          });
          assert.equal(omitted.attendee.orderId, "EVT-AUTO01");
          assert.equal(omitted.attendee.scanId, "XYZABC2345");
          const firstBody = JSON.parse(requests[0]?.bodyText ?? "{}") as Record<
            string,
            unknown
          >;
          assert.equal("orderId" in firstBody, false);
          assert.equal("scanId" in firstBody, false);
          assert.equal(firstBody.name, "Auto ID Attendee");

          const blank = await createEventAttendee(eventId, {
            orderId: "   ",
            name: "Whitespace Order ID",
          });
          assert.equal(blank.attendee.orderId, "EVT-AUTO02");
          const secondBody = JSON.parse(requests[1]?.bodyText ?? "{}") as Record<
            string,
            unknown
          >;
          assert.equal("orderId" in secondBody, false);

          const confirmed = await importEventAttendeesConfirm(eventId, "imp-auto");
          assert.equal(confirmed.imported, 2);
          assert.equal(confirmed.importedRows?.length, 2);
          assert.equal(confirmed.importedRows?.[0]?.orderId, "EVT-AUTO03");
          assert.equal(confirmed.importedRows?.[0]?.scanId, "QWRTY23456");
          assert.notEqual(
            confirmed.importedRows?.[0]?.orderId,
            confirmed.importedRows?.[0]?.scanId,
          );
        },
        (req) => {
          const pathname = new URL(req.url).pathname;
          if (
            pathname.endsWith(`/admin/events/${eventId}/attendees`) &&
            req.method === "POST"
          ) {
            const body = JSON.parse(req.bodyText ?? "{}") as {
              orderId?: string;
              name: string;
            };
            const isFirst = body.name === "Auto ID Attendee";
            return jsonResponse(201, {
              success: true,
              message: "Created",
              data: {
                id: isFirst ? "att-auto-1" : "att-auto-2",
                eventId,
                orderId: body.orderId ?? (isFirst ? "EVT-AUTO01" : "EVT-AUTO02"),
                scanId: isFirst ? "XYZABC2345" : "XYZABC2346",
                name: body.name,
                archivedAt: null,
                createdAt: "2026-12-12T00:00:00Z",
                updatedAt: "2026-12-12T00:00:00Z",
              },
            });
          }
          if (
            pathname.endsWith(`/admin/events/${eventId}/attendees/import/confirm`) &&
            req.method === "POST"
          ) {
            return jsonResponse(200, {
              success: true,
              message: "Imported",
              data: {
                totalRows: 2,
                imported: 2,
                skipped: 0,
                failed: 0,
                errors: [],
                skippedRows: [],
                importedRows: [
                  {
                    rowNumber: 2,
                    orderId: "EVT-AUTO03",
                    scanId: "QWRTY23456",
                    name: "Asha",
                  },
                  {
                    rowNumber: 3,
                    orderId: "EVT-AUTO04",
                    scanId: "QWRTY23457",
                    name: "Rahul",
                  },
                ],
                alreadyConfirmed: false,
              },
            });
          }
          return jsonResponse(404, { success: false, message: "Not found" });
        },
      );
    },
  );
});
