import test from "node:test";
import assert from "node:assert/strict";
import {
  clearStoredAuth,
  setStoredAuth,
} from "../lib/auth";
import {
  NAV_SECTIONS,
  canAccessRoute,
  getAllowedNavSections,
  hasPermission,
  normalizeAdminProfile,
} from "../lib/permissions";
import {
  FIELD_KEY_REGEX,
  buildValidatedCustomValues,
  isValidCalendarDate,
  isValidEmail,
  suggestFieldKey,
  toFormInputValue,
} from "../lib/attendeeFields";
import {
  SCAN_ID_REGEX,
  encodeCode128B,
  encodeQrCode,
} from "../lib/codes";
import {
  ApiError,
  archiveAttendeeField,
  archiveEventAttendee,
  createAttendeeField,
  createEventAttendee,
  downloadEventAttendeesExport,
  formatApiErrorDetails,
  getActiveEvent,
  getEventAttendee,
  getEventAttendeeActivity,
  getEventAttendeeConfig,
  listAttendeeFields,
  listEventAttendees,
  listEventAudit,
  listEvents,
  reorderAttendeeFields,
  restoreAttendeeField,
  restoreEventAttendee,
  updateAttendeeField,
  updateEventAttendee,
  updateEventAttendeeConfig,
} from "../lib/api";
import type {
  AttendeeFieldDefinition,
  EventAttendee,
  EventAttendeeConfig,
} from "../lib/types";

interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  bodyText: string | null;
}

type MockFetchHandler = (
  req: RecordedRequest,
) => Response | Promise<Response>;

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

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function withMockFetch(
  fn: (requests: RecordedRequest[]) => Promise<void>,
  handler: MockFetchHandler,
): Promise<void> {
  const g = globalThis as unknown as {
    window?: unknown;
    localStorage?: Storage;
    sessionStorage?: Storage;
    fetch?: typeof fetch;
  };
  const hadWindow = "window" in globalThis;
  const hadLocalStorage = "localStorage" in globalThis;
  const hadSessionStorage = "sessionStorage" in globalThis;
  const hadFetch = "fetch" in globalThis;
  const prevWindow = g.window;
  const prevLocal = g.localStorage;
  const prevSession = g.sessionStorage;
  const prevFetch = g.fetch;
  const prevBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const requests: RecordedRequest[] = [];

  g.localStorage = localStorage;
  g.sessionStorage = sessionStorage;
  g.window = { localStorage, sessionStorage };
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test/api/v1";

  g.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const headers: Record<string, string> = {};
    if (init?.headers) {
      new Headers(init.headers).forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    }
    const recorded: RecordedRequest = {
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      headers,
      bodyText: typeof init?.body === "string" ? init.body : null,
    };
    requests.push(recorded);
    return await handler(recorded);
  };

  setStoredAuth(
    "token-attendees-test",
    new Date(Date.now() + 3600_000).toISOString(),
    {
      id: "admin-1",
      email: "owner@example.com",
      isRootAdmin: true,
      permissions: ["*"],
      role: null,
    },
  );

  try {
    await fn(requests);
  } finally {
    clearStoredAuth();
    if (hadWindow) g.window = prevWindow;
    else delete g.window;
    if (hadLocalStorage) g.localStorage = prevLocal;
    else delete g.localStorage;
    if (hadSessionStorage) g.sessionStorage = prevSession;
    else delete g.sessionStorage;
    if (hadFetch) g.fetch = prevFetch;
    else delete g.fetch;
    if (prevBaseUrl === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = prevBaseUrl;
  }
}

const SAMPLE_FIELDS: AttendeeFieldDefinition[] = [
  {
    id: "fld-meal",
    eventId: "evt-1",
    fieldKey: "meal_preference",
    fieldName: "Meal Preference",
    dataType: "SELECT",
    isRequired: true,
    excelAliases: ["Meal", "Food"],
    options: ["VEG", "NON_VEG"],
    defaultValue: "VEG",
    displayOrder: 0,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "fld-age",
    eventId: "evt-1",
    fieldKey: "age",
    fieldName: "Age",
    dataType: "NUMBER",
    isRequired: false,
    excelAliases: [],
    displayOrder: 1,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "fld-email",
    eventId: "evt-1",
    fieldKey: "contact_email",
    fieldName: "Contact Email",
    dataType: "EMAIL",
    isRequired: false,
    excelAliases: [],
    displayOrder: 2,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "fld-dob",
    eventId: "evt-1",
    fieldKey: "birth_date",
    fieldName: "Birth Date",
    dataType: "DATE",
    isRequired: false,
    excelAliases: [],
    displayOrder: 3,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "fld-vip",
    eventId: "evt-1",
    fieldKey: "vip",
    fieldName: "VIP Guest",
    dataType: "BOOLEAN",
    isRequired: false,
    excelAliases: [],
    displayOrder: 4,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "fld-tags",
    eventId: "evt-1",
    fieldKey: "tracks",
    fieldName: "Tracks",
    dataType: "MULTI_SELECT",
    isRequired: false,
    excelAliases: [],
    options: ["AI", "CLOUD", "SECURITY"],
    displayOrder: 5,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
];

test.describe("/attendees page permissions and workspace access", () => {
  test.it("grants /attendees access only to active workspace attendee permissions", () => {
    const attendeesNav = NAV_SECTIONS.find((s) => s.href === "/attendees");
    assert.ok(attendeesNav);
    assert.equal(attendeesNav.requiredAny.includes("attendees:generate_ids"), false);
    assert.equal(attendeesNav.requiredAny.includes("attendees:import"), false);

    const viewOnly = normalizeAdminProfile({
      id: "u1",
      email: "view@example.com",
      isRootAdmin: false,
      permissions: ["attendees:view"],
    });
    assert.equal(canAccessRoute(viewOnly, "/attendees"), true);
    assert.equal(hasPermission(viewOnly, "attendees:restore"), false);

    const importOnly = normalizeAdminProfile({
      id: "u2",
      email: "import@example.com",
      isRootAdmin: false,
      permissions: ["attendees:import"],
    });
    assert.deepEqual(
      getAllowedNavSections(importOnly).map((s) => s.href),
      ["/import"],
    );
    assert.equal(canAccessRoute(importOnly, "/attendees"), false);

    const restoreAdmin = normalizeAdminProfile({
      id: "u3",
      email: "restore@example.com",
      isRootAdmin: false,
      permissions: ["attendees:view", "attendees:restore"],
    });
    assert.equal(hasPermission(restoreAdmin, "attendees:restore"), true);
    assert.equal(hasPermission(restoreAdmin, "attendees:update"), false);
  });
});

test.describe("/attendees configuration, dynamic fields, attendees CRUD, audit & export APIs", () => {
  test.it("reads events and reads/updates event attendee-config completely", async () => {
    const eventId = "evt-config-1";
    const initialConfig: EventAttendeeConfig = {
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
      attendeeSchemaVersion: 2,
      orderIdExcelAliases: ["Order ID", "Ticket ID"],
      nameExcelAliases: ["Name", "Full Name"],
    };

    await withMockFetch(
      async (requests) => {
        const eventsRes = await listEvents();
        assert.equal(eventsRes.length, 1);
        assert.equal(eventsRes[0]?.id, eventId);
        assert.equal(eventsRes[0]?.codeFormat, "BARCODE");

        const active = await getActiveEvent();
        assert.equal(active?.id, eventId);
        assert.equal(active?.codeFormat, "BARCODE");

        const cfg = await getEventAttendeeConfig(eventId);
        assert.equal(cfg.codeFormat, "BARCODE");
        assert.equal(cfg.attendeeSchemaVersion, 2);

        const updated = await updateEventAttendeeConfig(eventId, {
          orderIdConfig: {
            preset: "custom",
            method: "sequential",
            length: 12,
            uppercase: false,
            lowercase: false,
            numbers: true,
            specialCharacters: false,
            specialCharacterSet: "-_",
            prefix: "CONF",
            separator: "-",
          },
          codeFormat: "QR",
          orderIdExcelAliases: ["Order ID", "Reg Code"],
          nameExcelAliases: ["Full Name"],
        });

        assert.equal(updated.config.codeFormat, "QR");
        assert.equal(updated.config.attendeeSchemaVersion, 3);
        const putBody = JSON.parse(requests[3]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal(putBody.codeFormat, "QR");
        assert.deepEqual(putBody.orderIdConfig, {
          preset: "custom",
          method: "sequential",
          length: 12,
          uppercase: false,
          lowercase: false,
          numbers: true,
          specialCharacters: false,
          specialCharacterSet: "-_",
          prefix: "CONF",
          separator: "-",
        });
      },
      (req) => {
        const path = new URL(req.url).pathname;
        assert.equal(req.headers.authorization, "Bearer token-attendees-test");
        if (path.endsWith("/admin/events") && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "Events retrieved",
            data: [{ id: eventId, eventName: "Tech Summit", status: "ACTIVE", codeFormat: "BARCODE" }],
          });
        }
        if (path.endsWith("/admin/events/active") && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "Active event",
            data: { id: eventId, eventName: "Tech Summit", status: "ACTIVE", codeFormat: "BARCODE" },
          });
        }
        if (path.endsWith(`/admin/events/${eventId}/attendee-config`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "Config retrieved",
            data: initialConfig as unknown as Record<string, unknown>,
          });
        }
        if (path.endsWith(`/admin/events/${eventId}/attendee-config`) && req.method === "PUT") {
          const body = JSON.parse(req.bodyText ?? "{}") as Partial<EventAttendeeConfig>;
          return jsonResponse(200, {
            success: true,
            message: "Config updated",
            data: {
              ...initialConfig,
              ...body,
              attendeeSchemaVersion: 3,
            },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("verifies dynamic fields list, create, patch, reorder, archive, restore & conflict errors", async () => {
    const eventId = "evt-fields-1";
    await withMockFetch(
      async (requests) => {
        const active = await listAttendeeFields(eventId, false);
        assert.equal(active.length, 1);
        assert.equal(new URL(requests[0]!.url).search, "");

        const withArchived = await listAttendeeFields(eventId, true);
        assert.equal(withArchived.length, 2);
        assert.equal(new URL(requests[1]!.url).search, "?includeArchived=true");

        const createdString = await createAttendeeField(eventId, {
          fieldKey: "company",
          fieldName: "Company",
          dataType: "STRING",
          isRequired: false,
          options: ["IGNORED"],
        });
        assert.equal(createdString.field.fieldKey, "company");
        const stringBody = JSON.parse(requests[2]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("options" in stringBody, false);

        const createdSelect = await createAttendeeField(eventId, {
          fieldKey: "meal_preference",
          fieldName: "Meal Preference",
          dataType: "SELECT",
          isRequired: true,
          options: ["VEG", "NON_VEG"],
          defaultValue: "VEG",
        });
        const selectBody = JSON.parse(requests[3]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.deepEqual(selectBody.options, ["VEG", "NON_VEG"]);
        assert.equal(createdSelect.field.defaultValue, "VEG");

        await assert.rejects(
          () =>
            createAttendeeField(eventId, {
              fieldKey: "duplicate_key",
              fieldName: "Dup",
              dataType: "STRING",
            }),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "DUPLICATE_FIELD_KEY",
        );

        const patched = await updateAttendeeField(eventId, "fld-2", {
          fieldName: "Organization",
          defaultValue: null,
        });
        assert.equal(patched.field.fieldName, "Organization");
        const patchBody = JSON.parse(requests[5]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("fieldKey" in patchBody, false);
        assert.equal(patchBody.defaultValue, null);

        const reordered = await reorderAttendeeFields(eventId, ["meal_preference", "company"]);
        assert.equal(reordered.fields[0]?.fieldKey, "meal_preference");
        assert.deepEqual(JSON.parse(requests[6]?.bodyText ?? "{}"), {
          fieldKeys: ["meal_preference", "company"],
        });

        const archived = await archiveAttendeeField(eventId, "fld-2");
        assert.equal(archived.field.isActive, false);

        const restored = await restoreAttendeeField(eventId, "fld-2");
        assert.equal(restored.field.isActive, true);

        await assert.rejects(
          () => restoreAttendeeField(eventId, "fld-bad"),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "FIELD_CHANGE_INCOMPATIBLE",
        );
      },
      (req) => {
        const u = new URL(req.url);
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields`) && req.method === "GET") {
          const all = u.searchParams.get("includeArchived") === "true";
          const list = all ? [SAMPLE_FIELDS[0], { ...SAMPLE_FIELDS[1], isActive: false }] : [SAMPLE_FIELDS[0]];
          return jsonResponse(200, { success: true, message: "OK", data: list as unknown as Record<string, unknown> });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields`) && req.method === "POST") {
          const b = JSON.parse(req.bodyText ?? "{}") as Record<string, unknown>;
          if (b.fieldKey === "duplicate_key") {
            return jsonResponse(409, {
              success: false,
              message: "Duplicate key",
              error: { code: "DUPLICATE_FIELD_KEY" },
            });
          }
          return jsonResponse(201, {
            success: true,
            message: "Field created",
            data: {
              id: "fld-new",
              eventId,
              isActive: true,
              createdAt: "",
              updatedAt: "",
              ...b,
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2`) && req.method === "PATCH") {
          const b = JSON.parse(req.bodyText ?? "{}") as Record<string, unknown>;
          return jsonResponse(200, {
            success: true,
            message: "Updated",
            data: { id: "fld-2", eventId, fieldKey: "company", dataType: "STRING", isActive: true, ...b },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields/order`) && req.method === "PUT") {
          return jsonResponse(200, {
            success: true,
            message: "Reordered",
            data: [SAMPLE_FIELDS[0]] as unknown as Record<string, unknown>,
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2/archive`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Archived",
            data: { id: "fld-2", isActive: false },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-2/restore`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Restored",
            data: { id: "fld-2", isActive: true },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendee-fields/fld-bad/restore`) && req.method === "POST") {
          return jsonResponse(409, {
            success: false,
            message: "Incompatible",
            error: { code: "FIELD_CHANGE_INCOMPATIBLE" },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });

  test.it("verifies attendee CRUD, auto-generated orderId, typed filters/sorting, restore, activity, audit & export", async () => {
    const eventId = "evt-att-1";
    const sampleAttendee: EventAttendee = {
      id: "att-1",
      eventId,
      orderId: "EVT-000001",
      scanId: "ABCDEFGH23",
      name: "Asha Sharma",
      customValues: { meal_preference: "VEG", age: 29 },
      archivedAt: null,
      createdAt: "2026-12-12T00:00:00Z",
      updatedAt: "2026-12-12T00:00:00Z",
    };

    await withMockFetch(
      async (requests) => {
        // List with default params (should omit includeArchived when undefined)
        const defaultList = await listEventAttendees(eventId, { page: 1, pageSize: 25 });
        assert.equal(defaultList.items[0]?.scanId, "ABCDEFGH23");
        const url0 = new URL(requests[0]!.url);
        assert.equal(url0.searchParams.has("includeArchived"), false);

        // List with dynamic fieldFilters + scanId + sortField + includeArchived=true
        await listEventAttendees(eventId, {
          q: "Asha",
          scanId: "ABCDEFGH23",
          includeArchived: true,
          fieldFilters: { meal_preference: "VEG", age: 29, vip: true },
          sortField: "age",
          sortOrder: "asc",
        });
        const url1 = new URL(requests[1]!.url);
        assert.equal(url1.searchParams.get("q"), "Asha");
        assert.equal(url1.searchParams.get("scanId"), "ABCDEFGH23");
        assert.equal(url1.searchParams.get("includeArchived"), "true");
        assert.equal(url1.searchParams.get("sortField"), "age");
        assert.equal(url1.searchParams.has("sortBy"), false);
        assert.deepEqual(JSON.parse(url1.searchParams.get("fieldFilters") || "{}"), {
          meal_preference: "VEG",
          age: 29,
          vip: true,
        });

        // Filter 422 error formatting
        await assert.rejects(
          () => listEventAttendees(eventId, { fieldFilters: { missing: "x" } }),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 422 &&
            err.code === "UNKNOWN_ATTENDEE_FIELD",
        );

        // Create attendee WITHOUT orderId (system-generated on backend)
        const created = await createEventAttendee(eventId, {
          name: "Asha Sharma",
          customValues: { meal_preference: "VEG", age: 29 },
        });
        assert.equal(created.attendee.orderId, "EVT-000001");
        assert.equal(created.attendee.scanId, "ABCDEFGH23");
        const createBody = JSON.parse(requests[3]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("orderId" in createBody, false);
        assert.equal("scanId" in createBody, false);
        assert.equal(createBody.name, "Asha Sharma");

        // Detail & Activity
        const detail = await getEventAttendee(eventId, "att-1");
        assert.equal(detail.entryStats?.totalEntries, 2);

        const activity = await getEventAttendeeActivity(eventId, "att-1", 1, 50);
        assert.equal(activity.rejectedAttempts[0]?.submittedScanId, "WRONG99999");

        // Update without sending unchanged orderId or scanId
        const updated = await updateEventAttendee(eventId, "att-1", {
          name: "Asha S.",
          customValues: { age: null },
        });
        assert.equal(updated.attendee.name, "Asha S.");
        const updateBody = JSON.parse(requests[6]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal("orderId" in updateBody, false);
        assert.equal("scanId" in updateBody, false);

        // Archive & Restore (success + 422 incompatible schema failure)
        const archived = await archiveEventAttendee(eventId, "att-1");
        assert.equal(archived.archived, true);
        assert.equal(requests[7]?.method, "DELETE");

        const restored = await restoreEventAttendee(eventId, "att-1");
        assert.equal(restored.result.restored, true);

        await assert.rejects(
          () => restoreEventAttendee(eventId, "att-invalid"),
          (err: unknown) => {
            if (!(err instanceof ApiError)) return false;
            const formatted = formatApiErrorDetails(err.details);
            assert.deepEqual(formatted, ["customValues.meal_preference: Required"]);
            return err.status === 422 && err.code === "INVALID_ATTENDEE_FIELDS";
          },
        );

        // Event Audit query parameters
        const audit = await listEventAudit(eventId, {
          page: 1,
          pageSize: 25,
          action: "attendee.restored",
          entityType: "attendee",
          entityId: "att-1",
        });
        assert.equal(audit.items[0]?.action, "attendee.restored");
        const auditUrl = new URL(requests[10]!.url);
        assert.equal(auditUrl.searchParams.get("action"), "attendee.restored");
        assert.equal(auditUrl.searchParams.get("entityType"), "attendee");
        assert.equal(auditUrl.searchParams.get("entityId"), "att-1");

        // Dynamic export flags (independent, never legacy includeArchived)
        await downloadEventAttendeesExport(eventId, {
          includeArchivedAttendees: true,
          includeArchivedFields: false,
        });
        const exportUrl = new URL(requests[11]!.url);
        assert.equal(exportUrl.searchParams.get("includeArchivedAttendees"), "true");
        assert.equal(exportUrl.searchParams.has("includeArchivedFields"), false);
        assert.equal(exportUrl.searchParams.has("includeArchived"), false);
      },
      (req) => {
        const u = new URL(req.url);
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees`) && req.method === "GET") {
          if ((u.searchParams.get("fieldFilters") || "").includes("missing")) {
            return jsonResponse(422, {
              success: false,
              message: "Unknown field",
              error: { code: "UNKNOWN_ATTENDEE_FIELD" },
            });
          }
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              items: [sampleAttendee],
              pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees`) && req.method === "POST") {
          return jsonResponse(201, {
            success: true,
            message: "Created",
            data: sampleAttendee as unknown as Record<string, unknown>,
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/att-1`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              ...sampleAttendee,
              entryStats: { totalEntries: 2, firstEntryAt: "2026-12-12T01:00:00Z", lastEntryAt: "2026-12-12T02:00:00Z" },
              recentEntries: [],
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/att-1/activity`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              attendee: sampleAttendee,
              entries: { items: [], pagination: { page: 1, pageSize: 50, total: 0, totalPages: 1 } },
              rejectedAttempts: [
                {
                  id: "rej-1",
                  submittedOrderId: "EVT-000001",
                  submittedScanId: "WRONG99999",
                  counterId: "C1",
                  deviceId: "DEV1",
                  operator: "Op",
                  status: "REJECTED_UNKNOWN_ID",
                  attemptedAt: "2026-12-12T01:10:00Z",
                },
              ],
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/att-1`) && req.method === "PUT") {
          return jsonResponse(200, {
            success: true,
            message: "Updated",
            data: { ...sampleAttendee, name: "Asha S." },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/att-1`) && req.method === "DELETE") {
          return jsonResponse(200, { success: true, message: "Archived", data: { archived: true } });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/att-1/restore`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Restored",
            data: { attendee: sampleAttendee, restored: true },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/att-invalid/restore`) && req.method === "POST") {
          return jsonResponse(422, {
            success: false,
            message: "Invalid stored values",
            error: {
              code: "INVALID_ATTENDEE_FIELDS",
              details: [{ path: "customValues.meal_preference", message: "Required" }],
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/audit`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              items: [
                {
                  id: "aud-1",
                  eventId,
                  actorIdentifier: "owner@example.com",
                  action: "attendee.restored",
                  entityType: "attendee",
                  entityId: "att-1",
                  before: { archivedAt: "2026-12-12T00:10:00Z" },
                  after: { archivedAt: null },
                  createdAt: "2026-12-12T00:15:00Z",
                },
              ],
              pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/attendees/export`) && req.method === "GET") {
          return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
            status: 200,
            headers: {
              "Content-Type":
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "Content-Disposition": 'attachment; filename="tech-summit-attendees-20261212.xlsx"',
            },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });
});

test.describe("Dynamic field form validation and Scan ID rendering helpers", () => {
  test.it("validates field keys, dates, emails, defaults, and create/edit customValues", () => {
    assert.equal(suggestFieldKey("Meal Preference!"), "meal_preference");
    assert.equal(suggestFieldKey("123 Tier"), "f_123_tier");
    assert.equal(FIELD_KEY_REGEX.test("meal_preference"), true);
    assert.equal(FIELD_KEY_REGEX.test("1bad"), false);

    assert.equal(isValidCalendarDate("1994-06-15"), true);
    assert.equal(isValidCalendarDate("2025-02-29"), false);
    assert.equal(isValidEmail("asha@example.com"), true);
    assert.equal(isValidEmail("invalid-email"), false);

    assert.equal(toFormInputValue(SAMPLE_FIELDS[0]!, undefined), "VEG");
    assert.equal(toFormInputValue(SAMPLE_FIELDS[4]!, true), "true");
    assert.deepEqual(toFormInputValue(SAMPLE_FIELDS[5]!, ["AI"]), ["AI"]);

    const badCreate = buildValidatedCustomValues(
      SAMPLE_FIELDS,
      {
        meal_preference: "",
        age: "not-a-number",
        contact_email: "bad",
        birth_date: "2025-02-30",
        vip: "maybe",
      },
      "create",
    );
    assert.equal(badCreate.errors.length, 5);

    const goodCreate = buildValidatedCustomValues(
      SAMPLE_FIELDS,
      {
        meal_preference: "NON_VEG",
        age: "31",
        contact_email: "asha@example.com",
        birth_date: "1995-05-10",
        vip: "true",
        tracks: ["AI", "CLOUD"],
      },
      "create",
    );
    assert.deepEqual(goodCreate.errors, []);
    assert.deepEqual(goodCreate.customValues, {
      meal_preference: "NON_VEG",
      age: 31,
      contact_email: "asha@example.com",
      birth_date: "1995-05-10",
      vip: true,
      tracks: ["AI", "CLOUD"],
    });

    const clearedEdit = buildValidatedCustomValues(
      SAMPLE_FIELDS,
      {
        meal_preference: "VEG",
        age: "",
        tracks: [],
      },
      "edit",
      {
        meal_preference: "NON_VEG",
        age: 31,
        tracks: ["AI"],
      },
    );
    assert.deepEqual(clearedEdit.errors, []);
    assert.equal(clearedEdit.customValues.age, null);
    assert.equal(clearedEdit.customValues.tracks, null);
  });

  test.it("renders valid Code 128B barcodes and QR Code Model 2 SVGs strictly from scanId", () => {
    for (const scanId of ["EL5ZV75S2L", "ABCD2345EF"]) {
      assert.equal(SCAN_ID_REGEX.test(scanId), true);

      const barcode = encodeCode128B(scanId, { height: 56, quietZone: 10, verticalQuietZone: 4 });
      assert.equal(barcode.totalModules, 165);
      assert.ok(barcode.svg.includes(`Barcode for ${scanId}`));
      assert.ok(barcode.svg.includes('shape-rendering="crispEdges"'));
      assert.ok(barcode.svg.includes('fill="#ffffff"'));
      assert.ok(barcode.svg.includes('<g fill="#090d0a" shape-rendering="crispEdges">'));
      assert.ok(barcode.svg.includes('<rect x="'));

      const qr = encodeQrCode(scanId, 4);
      assert.equal(qr.size, 21);
      assert.ok(qr.svg.includes(`QR Code for ${scanId}`));
      assert.ok(qr.svg.includes('shape-rendering="crispEdges"'));
      assert.ok(qr.svg.includes('fill="#ffffff"'));
      assert.ok(qr.svg.includes('<g fill="#090d0a" shape-rendering="crispEdges">'));
      assert.ok(qr.svg.includes('viewBox="0 0 29 29"'));
    }

    assert.throws(() => encodeCode128B(""), /empty/i);
    assert.throws(() => encodeCode128B("BAD\nCHAR"), /ASCII 32-126/);
    assert.throws(() => encodeCode128B("CAFÉ123456"), /ASCII 32-126/);

    assert.throws(() => encodeQrCode(""), /empty/i);
    assert.throws(() => encodeQrCode("A".repeat(43)), /Version 3 capacity/i);
  });
});
