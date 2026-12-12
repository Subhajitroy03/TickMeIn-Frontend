#!/usr/bin/env node
/**
 * Live end-to-end verification for /attendees API connectivity and operations.
 *
 * Usage:
 *   NEXT_PUBLIC_API_BASE_URL=http://localhost:3000/api/v1 \
 *   ADMIN_EMAIL=owner@example.com \
 *   ADMIN_PASSWORD=secret \
 *   node tests/verify-attendees-live.mjs
 *
 * Optionally pass ADMIN_TOKEN instead of ADMIN_EMAIL/ADMIN_PASSWORD, and EVENT_ID
 * to target a specific event instead of the first returned event.
 *
 * Note: Creates a temporary dynamic field and temporary attendee during verification,
 * then archives both cleanly before exiting.
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const BASE_URL = (
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:3000/api/v1"
).replace(/\/+$/, "");

let token = process.env.ADMIN_TOKEN?.trim() || "";
const email = process.env.ADMIN_EMAIL?.trim() || "";
const password = process.env.ADMIN_PASSWORD || "";
const explicitEventId = process.env.EVENT_ID?.trim() || "";

async function apiFetch(endpoint, init = {}, authToken = token) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = {
    Accept: "application/json",
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(init.headers || {}),
  };
  const res = await fetch(url, { ...init, headers });
  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json() : await res.arrayBuffer();
  if (!res.ok) {
    const errMsg =
      isJson && payload && typeof payload === "object"
        ? `${res.status} ${payload.error?.code || ""} - ${payload.message || "Request failed"}`
        : `${res.status} ${res.statusText}`;
    throw new Error(`${init.method || "GET"} ${endpoint} failed: ${errMsg}`);
  }
  return { status: res.status, headers: res.headers, payload };
}

async function runStep(label, fn) {
  process.stdout.write(`Checking ${label}... `);
  try {
    const res = await fn();
    console.log("PASS");
    return res;
  } catch (err) {
    console.log("FAIL");
    throw err;
  }
}

async function main() {
  console.log(`Target API base URL: ${BASE_URL}`);

  if (!token) {
    if (!email || !password) {
      throw new Error(
        "Provide ADMIN_TOKEN or both ADMIN_EMAIL and ADMIN_PASSWORD environment variables."
      );
    }
    await runStep("POST /auth/admin/login", async () => {
      const { payload } = await apiFetch(
        "/auth/admin/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        },
        ""
      );
      assert.ok(payload.data?.token, "Login response missing token");
      token = payload.data.token;
    });
  }

  const me = await runStep("GET /auth/admin/me", async () => {
    const { payload } = await apiFetch("/auth/admin/me");
    return payload.data;
  });

  const events = await runStep("GET /admin/events", async () => {
    const { payload } = await apiFetch("/admin/events");
    const items = Array.isArray(payload.data) ? payload.data : payload.data?.items || [];
    assert.ok(items.length > 0, "No events found in backend");
    return items;
  });

  const eventId = explicitEventId || events[0].id;
  console.log(`Using Event ID: ${eventId}`);

  const config = await runStep(`GET /admin/events/${eventId}/attendee-config`, async () => {
    const { payload } = await apiFetch(`/admin/events/${eventId}/attendee-config`);
    assert.ok(payload.data.orderIdConfig, "Missing orderIdConfig");
    assert.ok(
      payload.data.codeFormat === "BARCODE" || payload.data.codeFormat === "QR",
      "Invalid codeFormat"
    );
    return payload.data;
  });

  await runStep(`PUT /admin/events/${eventId}/attendee-config (idempotent roundtrip)`, async () => {
    await apiFetch(`/admin/events/${eventId}/attendee-config`, {
      method: "PUT",
      body: JSON.stringify({
        orderIdConfig: config.orderIdConfig,
        codeFormat: config.codeFormat,
      }),
    });
  });

  const activeFieldsBefore = await runStep(
    `GET /admin/events/${eventId}/attendee-fields`,
    async () => {
      const { payload } = await apiFetch(`/admin/events/${eventId}/attendee-fields`);
      return Array.isArray(payload.data) ? payload.data : payload.data?.items || [];
    }
  );

  const testFieldKey = `e2e_check_${Date.now().toString().slice(-6)}`;
  let createdFieldId = null;

  try {
    const createdField = await runStep(
      `POST /admin/events/${eventId}/attendee-fields`,
      async () => {
        const { payload } = await apiFetch(`/admin/events/${eventId}/attendee-fields`, {
          method: "POST",
          body: JSON.stringify({
            fieldKey: testFieldKey,
            fieldName: "E2E Smoke Field",
            dataType: "STRING",
            isRequired: false,
            displayOrder: activeFieldsBefore.length + 1,
          }),
        });
        assert.equal(payload.data.fieldKey, testFieldKey);
        createdFieldId = payload.data.id;
        return payload.data;
      }
    );

    await runStep(`PATCH /admin/events/${eventId}/attendee-fields/${createdField.id}`, async () => {
      const { payload } = await apiFetch(
        `/admin/events/${eventId}/attendee-fields/${encodeURIComponent(createdField.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ fieldName: "E2E Smoke Field Updated" }),
        }
      );
      assert.equal(payload.data.fieldName, "E2E Smoke Field Updated");
    });

    await runStep(`PUT /admin/events/${eventId}/attendee-fields/order`, async () => {
      const keys = [...activeFieldsBefore.map((f) => f.fieldKey), testFieldKey];
      await apiFetch(`/admin/events/${eventId}/attendee-fields/order`, {
        method: "PUT",
        body: JSON.stringify({ fieldKeys: keys }),
      });
    });

    const missingRequiredDefaults = {};
    for (const f of activeFieldsBefore) {
      if (!f.isRequired) continue;
      if (f.defaultValue !== undefined && f.defaultValue !== null) {
        missingRequiredDefaults[f.fieldKey] = f.defaultValue;
      } else if (f.dataType === "SELECT" && f.options?.length) {
        missingRequiredDefaults[f.fieldKey] = f.options[0];
      } else if (f.dataType === "MULTI_SELECT" && f.options?.length) {
        missingRequiredDefaults[f.fieldKey] = [f.options[0]];
      } else if (f.dataType === "NUMBER") {
        missingRequiredDefaults[f.fieldKey] = 1;
      } else if (f.dataType === "BOOLEAN") {
        missingRequiredDefaults[f.fieldKey] = true;
      } else if (f.dataType === "DATE") {
        missingRequiredDefaults[f.fieldKey] = "2000-01-01";
      } else if (f.dataType === "EMAIL") {
        missingRequiredDefaults[f.fieldKey] = "e2e@example.com";
      } else {
        missingRequiredDefaults[f.fieldKey] = "Sample";
      }
    }

    const createdAttendee = await runStep(
      `POST /admin/events/${eventId}/attendees (omitting orderId for auto-generation)`,
      async () => {
        const { payload } = await apiFetch(`/admin/events/${eventId}/attendees`, {
          method: "POST",
          body: JSON.stringify({
            name: "E2E Verification Attendee",
            customValues: {
              ...missingRequiredDefaults,
              [testFieldKey]: "Verified",
            },
          }),
        });
        assert.ok(payload.data.orderId, "Expected backend auto-generated orderId");
        assert.ok(payload.data.scanId, "Expected backend generated scanId");
        return payload.data;
      }
    );

    await runStep(
      `GET /admin/events/${eventId}/attendees?fieldFilters=...&sortBy=createdAt`,
      async () => {
        const ff = encodeURIComponent(JSON.stringify({ [testFieldKey]: "Verified" }));
        const { payload } = await apiFetch(
          `/admin/events/${eventId}/attendees?page=1&pageSize=10&fieldFilters=${ff}&sortBy=createdAt&sortOrder=desc`
        );
        assert.ok(
          payload.data.items.some((a) => a.id === createdAttendee.id),
          "Created attendee not found via dynamic fieldFilter"
        );
      }
    );

    await runStep(
      `GET /admin/events/${eventId}/attendees?scanId=${createdAttendee.scanId}`,
      async () => {
        const { payload } = await apiFetch(
          `/admin/events/${eventId}/attendees?scanId=${encodeURIComponent(createdAttendee.scanId)}`
        );
        assert.ok(
          payload.data.items.some((a) => a.id === createdAttendee.id),
          "Created attendee not found via ?scanId lookup"
        );
      }
    );

    await runStep(`GET /admin/events/${eventId}/attendees/${createdAttendee.id}`, async () => {
      const { payload } = await apiFetch(
        `/admin/events/${eventId}/attendees/${encodeURIComponent(createdAttendee.id)}`
      );
      assert.equal(payload.data.scanId, createdAttendee.scanId);
    });

    await runStep(`PUT /admin/events/${eventId}/attendees/${createdAttendee.id}`, async () => {
      const { payload } = await apiFetch(
        `/admin/events/${eventId}/attendees/${encodeURIComponent(createdAttendee.id)}`,
        {
          method: "PUT",
          body: JSON.stringify({ name: "E2E Verification Attendee Updated" }),
        }
      );
      assert.equal(payload.data.name, "E2E Verification Attendee Updated");
    });

    await runStep(
      `GET /admin/events/${eventId}/attendees/${createdAttendee.id}/activity`,
      async () => {
        await apiFetch(
          `/admin/events/${eventId}/attendees/${encodeURIComponent(createdAttendee.id)}/activity?page=1&pageSize=10`
        );
      }
    );

    await runStep(
      `DELETE /admin/events/${eventId}/attendees/${createdAttendee.id} (archive)`,
      async () => {
        await apiFetch(
          `/admin/events/${eventId}/attendees/${encodeURIComponent(createdAttendee.id)}`,
          { method: "DELETE" }
        );
      }
    );

    const perms = new Set(me?.permissions || []);
    if (perms.has("*") || perms.has("attendees:restore")) {
      await runStep(
        `POST /admin/events/${eventId}/attendees/${createdAttendee.id}/restore`,
        async () => {
          const { payload } = await apiFetch(
            `/admin/events/${eventId}/attendees/${encodeURIComponent(createdAttendee.id)}/restore`,
            { method: "POST" }
          );
          assert.equal(payload.data.restored, true);
        }
      );
      await apiFetch(
        `/admin/events/${eventId}/attendees/${encodeURIComponent(createdAttendee.id)}`,
        { method: "DELETE" }
      );
    }

    await runStep(`GET /admin/events/${eventId}/attendees/export`, async () => {
      const { headers, payload } = await apiFetch(
        `/admin/events/${eventId}/attendees/export?includeArchivedAttendees=false`
      );
      const ct = headers.get("content-type") || "";
      assert.ok(
        ct.includes("spreadsheetml.sheet") || payload.byteLength > 0,
        "Expected XLSX binary response"
      );
    });

    await runStep(`GET /admin/events/${eventId}/audit`, async () => {
      const { payload } = await apiFetch(`/admin/events/${eventId}/audit?page=1&pageSize=10`);
      assert.ok(Array.isArray(payload.data.items), "Expected audit items array");
    });
  } finally {
    if (createdFieldId) {
      await runStep(
        `POST /admin/events/${eventId}/attendee-fields/${createdFieldId}/archive (cleanup)`,
        async () => {
          await apiFetch(
            `/admin/events/${eventId}/attendee-fields/${encodeURIComponent(createdFieldId)}/archive`,
            { method: "POST" }
          );
        }
      );
    }
  }

  console.log("\nAll /attendees backend APIs and operations verified successfully.");
}

main().catch((err) => {
  console.error("\nVerification failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
