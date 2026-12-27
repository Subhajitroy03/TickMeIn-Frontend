import test from "node:test";
import assert from "node:assert/strict";
import { clearStoredAuth, setStoredAuth } from "../lib/auth";
import {
  NAV_SECTIONS,
  canAccessRoute,
  getAllowedNavSections,
  getDefaultAllowedRoute,
  normalizeAdminProfile,
} from "../lib/permissions";
import { fmtTimeIST } from "../lib/format";
import {
  ApiError,
  cancelMailCampaign,
  createMailCampaign,
  dispatchMailOutbox,
  formatApiErrorDetails,
  formatMailActionError,
  getMailCampaign,
  getMailCampaignProgress,
  getMailCampaignRecipientDetail,
  getMailReadiness,
  listMailCampaignRecipients,
  listMailCampaigns,
  listMailVariables,
  pauseMailCampaign,
  previewMail,
  processMailCampaignBatch,
  reconcileMailCampaign,
  resolveMailCampaignRecipient,
  resumeMailCampaign,
  retryMailCampaign,
  sendTestMail,
  startMailCampaign,
  updateMailCampaign,
} from "../lib/api";
import {
  DEFAULT_EMAIL_LAYOUT,
  editorHtmlToTemplateHtml,
  isSafeEmailUrl,
  renderClientEmailPreview,
  sanitizeEmailHtmlForBackend,
  templateHtmlToEditorHtml,
  validateEmailTemplateSecurity,
  validateTemplatePlaceholdersClient,
} from "../lib/mailTemplate";
import type { MailAudienceSummary, MailCampaign, MailTemplateVariable } from "../lib/types";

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
    "token-mail-test",
    new Date(Date.now() + 3600_000).toISOString(),
    {
      id: "admin-mail",
      email: "mail@example.com",
      isRootAdmin: false,
      permissions: ["attendees:mail"],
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

test.describe("Bulk Mail route gating and permissions", () => {
  test.it("isolates /mail route behind attendees:mail permission", () => {
    const mailNav = NAV_SECTIONS.find((s) => s.href === "/mail");
    assert.ok(mailNav);
    assert.deepEqual(mailNav.requiredAny, ["attendees:mail"]);

    const mailOperator = normalizeAdminProfile({
      id: "u-mail",
      email: "mailer@example.com",
      isRootAdmin: false,
      permissions: ["attendees:mail"],
    });
    assert.deepEqual(
      getAllowedNavSections(mailOperator).map((s) => s.href),
      ["/mail"],
    );
    assert.equal(getDefaultAllowedRoute(mailOperator), "/mail");
    assert.equal(canAccessRoute(mailOperator, "/mail"), true);
    assert.equal(canAccessRoute(mailOperator, "/attendees"), false);
    assert.equal(canAccessRoute(mailOperator, "/import"), false);

    const attendeeViewer = normalizeAdminProfile({
      id: "u-view",
      email: "viewer@example.com",
      isRootAdmin: false,
      permissions: ["attendees:view"],
    });
    assert.equal(canAccessRoute(attendeeViewer, "/mail"), false);
  });
});

test.describe("Bulk Email Campaign API client integration", () => {
  test.it("fetches readiness/variables, renders preview, sends test, and handles confirmation gate", async () => {
    const eventId = "evt-mail-1";
    await withMockFetch(
      async (requests) => {
        const readiness = await getMailReadiness(eventId);
        assert.equal(readiness.canSend, true);
        assert.equal(readiness.quota.remainingToday, 500);

        const vars = await listMailVariables(eventId);
        assert.equal(vars.codeFormat, "QR");
        assert.equal(vars.variables[0]?.token, "{{user_name}}");

        const prev = await previewMail(eventId, {
          subject: "Pass {{order_id}}",
          htmlBody: "<p>Hi {{user_name}}</p>{{code_image}}",
          codeFormat: "QR",
        });
        assert.equal(prev.attachmentFilename, "EVT-0001-code.png");
        assert.ok(prev.codePreviewDataUri.startsWith("data:image/png;base64,"));

        const testRes = await sendTestMail(eventId, {
          toEmail: "admin@example.com",
          subject: "Test",
          htmlBody: "<p>Hi</p>",
          codeFormat: "BARCODE",
        });
        assert.equal(testRes.result.sent, true);
        assert.equal(testRes.result.quota?.testAcceptedToday, 1);
        assert.equal(testRes.result.quota?.campaignAcceptedToday, 0);

        await assert.rejects(
          () =>
            createMailCampaign(eventId, {
              name: "Launch Invite",
              subject: "Pass",
              htmlBody: "<p>Hi</p>",
              audience: { mode: "ALL" },
              confirmExcludeInvalid: false,
            }),
          (err: unknown) => {
            if (!(err instanceof ApiError)) return false;
            assert.equal(err.status, 422);
            assert.equal(err.code, "RECIPIENT_CONFIRMATION_REQUIRED");
            const summary = err.details as MailAudienceSummary;
            assert.equal(summary.excludedCount, 15);
            return true;
          },
        );

        const created = await createMailCampaign(eventId, {
          name: "Launch Invite",
          subject: "Pass",
          htmlBody: "<p>Hi</p>",
          audience: { mode: "ALL" },
          confirmExcludeInvalid: true,
          saveAsDraft: false,
        });
        assert.equal(created.campaign.status, "READY");
        const confirmBody = JSON.parse(requests[5]?.bodyText ?? "{}") as Record<
          string,
          unknown
        >;
        assert.equal(confirmBody.confirmExcludeInvalid, true);

        await assert.rejects(
          () =>
            sendTestMail(eventId, {
              toEmail: "admin@example.com",
              subject: "Test 2",
              htmlBody: "<p>Hi</p>",
            }),
          (err: unknown) => {
            if (!(err instanceof ApiError)) return false;
            assert.equal(err.status, 429);
            assert.equal(err.code, "RATE_LIMIT_EXCEEDED");
            assert.equal(
              (err.details as { retryAfterMs?: number } | undefined)?.retryAfterMs,
              15000,
            );
            return true;
          },
        );
      },
      (() => {
        let testAttempt = 0;
        return (req) => {
          const u = new URL(req.url);
          if (u.pathname.endsWith(`/admin/events/${eventId}/mail/readiness`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "Mail readiness retrieved",
            data: {
              canSend: true,
              smtpConfigured: true,
              blockingCode: null,
              blockingMessage: null,
              summary: {
                hasEmailField: true,
                totalSelected: 250,
                validCount: 235,
                missingEmailCount: 10,
                invalidEmailCount: 3,
                duplicateEmailCount: 2,
                eligibleCount: 235,
                excludedCount: 15,
              },
              quota: {
                quotaDate: "2026-12-12",
                timezone: "Asia/Kolkata",
                dailyLimit: 500,
                acceptedToday: 0,
                reservedToday: 0,
                unknownToday: 0,
                usedToday: 0,
                remainingToday: 500,
                rateLimitPerMinute: 60,
                nextResetAt: "2026-12-12T18:30:00.000Z",
              },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/variables`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              eventId,
              codeFormat: "QR",
              variables: [
                {
                  key: "user_name",
                  token: "{{user_name}}",
                  label: "Name",
                  source: "standard",
                  dataType: "STRING",
                  sampleValue: "Alex",
                },
              ],
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/preview`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              subject: "Pass EVT-0001",
              html: "<p>Hi Alex</p>",
              text: "Hi Alex",
              codeFormat: "QR",
              attachmentFilename: "EVT-0001-code.png",
              codePreviewDataUri: "data:image/png;base64,AAAA",
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/test`) && req.method === "POST") {
          testAttempt += 1;
          if (testAttempt === 1) {
            return jsonResponse(200, {
              success: true,
              message: "Sent",
              data: {
                sent: true,
                messageId: "<test@smtp>",
                codeFormat: "BARCODE",
                attachmentFilename: "EVT-0001-code.png",
                quota: {
                  quotaDate: "2026-12-12",
                  timezone: "Asia/Kolkata",
                  dailyLimit: 500,
                  acceptedToday: 1,
                  campaignAcceptedToday: 0,
                  testAcceptedToday: 1,
                  reservedToday: 0,
                  unknownToday: 0,
                  usedToday: 1,
                  remainingToday: 499,
                  rateLimitPerMinute: 60,
                  nextResetAt: "2026-12-12T18:30:00.000Z",
                },
              },
            });
          }
          return jsonResponse(429, {
            success: false,
            message: "Too many emails per minute",
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              details: { retryAfterMs: 15000 },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns`) && req.method === "POST") {
          const body = JSON.parse(req.bodyText ?? "{}") as { confirmExcludeInvalid?: boolean };
          if (!body.confirmExcludeInvalid) {
            return jsonResponse(422, {
              success: false,
              message: "Confirm exclusion",
              error: {
                code: "RECIPIENT_CONFIRMATION_REQUIRED",
                details: {
                  hasEmailField: true,
                  totalSelected: 250,
                  validCount: 235,
                  missingEmailCount: 10,
                  invalidEmailCount: 3,
                  duplicateEmailCount: 2,
                  eligibleCount: 235,
                  excludedCount: 15,
                },
              },
            });
          }
          return jsonResponse(201, {
            success: true,
            message: "Campaign created",
            data: {
              id: "cmp-1",
              eventId,
              name: "Launch Invite",
              subject: "Pass",
              codeFormat: "QR",
              status: "READY",
              totalPending: 235,
              totalAccepted: 0,
              totalFailed: 0,
              totalUnknown: 0,
              totalSkipped: 15,
              createdAt: "2026-12-12T10:00:00Z",
              updatedAt: "2026-12-12T10:00:00Z",
            },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
        };
      })(),
    );
  });

  test.it("drives campaign lifecycle: list, get, recipients, start, process, pause, resume, retry & cancel", async () => {
    const eventId = "evt-mail-2";
    const campaignId = "cmp-99";
    const makeCampaign = (status: MailCampaign["status"]): MailCampaign => ({
      id: campaignId,
      eventId,
      name: "Pass Dispatch",
      subject: "Your Pass",
      codeFormat: "BARCODE",
      status,
      totalSelected: 600,
      totalEligible: 600,
      totalPending: status === "COMPLETED" ? 0 : 100,
      totalAccepted: 500,
      totalFailed: 0,
      totalUnknown: 0,
      totalSkipped: 0,
      createdAt: "2026-12-12T10:00:00Z",
      updatedAt: "2026-12-12T10:05:00Z",
    });

    await withMockFetch(
      async (requests) => {
        const list = await listMailCampaigns(eventId, { page: 1, pageSize: 10, status: "SENDING" });
        assert.equal(list.items.length, 1);
        assert.equal(new URL(requests[0]!.url).searchParams.get("status"), "SENDING");

        const detail = await getMailCampaign(eventId, campaignId);
        assert.equal(detail.id, campaignId);

        const recipients = await listMailCampaignRecipients(eventId, campaignId, {
          page: 1,
          pageSize: 25,
          status: "FAILED",
          q: "alex",
        });
        assert.equal(recipients.items[0]?.scanId, "ABCD2345EF");
        assert.equal(recipients.items[0]?.failureType, "PERMANENT");
        assert.equal(recipients.items[0]?.retryable, false);
        assert.equal(recipients.items[1]?.status, "UNKNOWN");
        assert.equal(recipients.items[1]?.failureType, "UNKNOWN");
        assert.equal(recipients.items[1]?.retryable, false);
        const recUrl = new URL(requests[2]!.url);
        assert.equal(recUrl.searchParams.get("status"), "FAILED");
        assert.equal(recUrl.searchParams.get("q"), "alex");

        const started = await startMailCampaign(eventId, campaignId);
        assert.equal(started.campaign.status, "SENDING");

        const pausedBatch = await processMailCampaignBatch(eventId, campaignId);
        assert.equal(pausedBatch.result.status, "PAUSED");
        assert.equal(pausedBatch.result.pauseReason, "SMTP authentication failed (535)");
        assert.equal(pausedBatch.result.stoppedReason, "SMTP_AUTH_FAILED");
        assert.equal(pausedBatch.result.quota?.campaignAcceptedToday, 498);
        assert.equal(pausedBatch.result.quota?.testAcceptedToday, 2);
        assert.deepEqual(JSON.parse(requests[4]?.bodyText ?? "{}"), { batchSize: 10 });

        const batch = await processMailCampaignBatch(eventId, campaignId, 10);
        assert.equal(batch.result.status, "PAUSED_DAILY_LIMIT");
        assert.equal(batch.result.hasMore, false);
        assert.deepEqual(JSON.parse(requests[5]?.bodyText ?? "{}"), { batchSize: 10 });

        const paused = await pauseMailCampaign(eventId, campaignId);
        assert.equal(paused.campaign.status, "PAUSED");

        await assert.rejects(
          () => resumeMailCampaign(eventId, campaignId),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 409 &&
            err.code === "DAILY_QUOTA_EXHAUSTED",
        );

        const retried = await retryMailCampaign(eventId, campaignId);
        assert.equal(retried.campaign.status, "READY");

        const cancelled = await cancelMailCampaign(eventId, campaignId);
        assert.equal(cancelled.campaign.status, "CANCELLED");
      },
      (() => {
        let processCalls = 0;
        return (req) => {
          const u = new URL(req.url);
          if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              items: [makeCampaign("SENDING")],
              pagination: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: makeCampaign("SENDING") as unknown as Record<string, unknown>,
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/recipients`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              items: [
                {
                  id: "rec-1",
                  campaignId,
                  attendeeId: "att-1",
                  recipientEmail: "alex@example.com",
                  recipientName: "Alex Doe",
                  orderId: "EVT-1",
                  scanId: "ABCD2345EF",
                  status: "FAILED",
                  failureType: "PERMANENT",
                  retryable: false,
                  attempts: 3,
                  lastError: "550 Mailbox unavailable",
                },
                {
                  id: "rec-2",
                  campaignId,
                  attendeeId: "att-2",
                  recipientEmail: "pat@example.com",
                  recipientName: "Pat Lee",
                  orderId: "EVT-2",
                  scanId: "GHJK2345MN",
                  status: "UNKNOWN",
                  failureType: "UNKNOWN",
                  retryable: false,
                  attempts: 1,
                  lastError: "Socket closed after DATA",
                },
              ],
              pagination: { page: 1, pageSize: 25, total: 2, totalPages: 1 },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/start`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Started",
            data: makeCampaign("SENDING") as unknown as Record<string, unknown>,
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/process`) && req.method === "POST") {
          processCalls += 1;
          if (processCalls === 1) {
            return jsonResponse(200, {
              success: true,
              message: "Campaign paused due to SMTP authentication error",
              data: {
                campaign: {
                  ...makeCampaign("PAUSED"),
                  pauseReason: "SMTP authentication failed (535)",
                  stoppedReason: "SMTP_AUTH_FAILED",
                },
                status: "PAUSED",
                pauseReason: "SMTP authentication failed (535)",
                stoppedReason: "SMTP_AUTH_FAILED",
                processedInBatch: 1,
                acceptedInBatch: 0,
                failedInBatch: 1,
                retriedInBatch: 0,
                unknownInBatch: 0,
                dailyLimit: 500,
                acceptedToday: 498,
                remainingToday: 0,
                quota: {
                  quotaDate: "2026-12-12",
                  timezone: "Asia/Kolkata",
                  dailyLimit: 500,
                  acceptedToday: 500,
                  campaignAcceptedToday: 498,
                  testAcceptedToday: 2,
                  reservedToday: 0,
                  unknownToday: 0,
                  usedToday: 500,
                  remainingToday: 0,
                  rateLimitPerMinute: 60,
                  nextResetAt: "2026-12-12T18:30:00.000Z",
                },
                totalAccepted: 498,
                totalPending: 101,
                totalFailed: 1,
                totalUnknown: 0,
                totalSkipped: 0,
                hasMore: false,
                rateLimited: false,
                nextResetAt: "2026-12-12T18:30:00.000Z",
              },
            });
          }
          return jsonResponse(200, {
            success: true,
            message: "Daily quota reached",
            data: {
              campaign: makeCampaign("PAUSED_DAILY_LIMIT"),
              status: "PAUSED_DAILY_LIMIT",
              processedInBatch: 10,
              acceptedInBatch: 10,
              failedInBatch: 0,
              retriedInBatch: 0,
              unknownInBatch: 0,
              dailyLimit: 500,
              acceptedToday: 500,
              remainingToday: 0,
              totalAccepted: 500,
              totalPending: 100,
              totalFailed: 0,
              totalUnknown: 0,
              totalSkipped: 0,
              hasMore: false,
              rateLimited: false,
              nextResetAt: "2026-12-12T18:30:00.000Z",
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/pause`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Paused",
            data: makeCampaign("PAUSED") as unknown as Record<string, unknown>,
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/resume`) && req.method === "POST") {
          return jsonResponse(409, {
            success: false,
            message: "Daily quota exhausted",
            error: {
              code: "DAILY_QUOTA_EXHAUSTED",
              details: { nextResetAt: "2026-12-12T18:30:00.000Z" },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/retry`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Retrying",
            data: makeCampaign("READY") as unknown as Record<string, unknown>,
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/cancel`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Cancelled",
            data: makeCampaign("CANCELLED") as unknown as Record<string, unknown>,
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
        };
      })(),
    );
  });

  test.it("supports progress polling, campaign editing, retry options, UNKNOWN resolution, reconcile, outbox dispatch & IST formatting", async () => {
    const eventId = "evt-mail-3";
    const campaignId = "cmp-edit-1";
    const recipientId = "rec-unknown-1";

    assert.equal(fmtTimeIST("2026-12-12T18:30:00.000Z"), "13 Dec 2026, 00:00 IST");

    await withMockFetch(
      async (requests) => {
        const progress = await getMailCampaignProgress(eventId, campaignId);
        assert.equal(progress.status, "SENDING");
        assert.equal(progress.counts.totalRecipients, 120);
        assert.equal(progress.counts.acceptedBySmtp, 80);
        assert.equal(progress.counts.processing, 5);
        assert.equal(progress.counts.unknown, 2);
        assert.equal(progress.quota.usedToday, 82);
        assert.equal(progress.quota.rateLimitUsedInWindow, 24);
        assert.equal(progress.quota.rateLimitRemainingInWindow, 36);
        assert.equal(progress.outbox?.pending, 1);
        assert.equal(progress.outbox?.failed, 1);
        assert.equal(progress.timestamps.lastProcessedAt, "2026-12-12T10:05:00.000Z");

        await assert.rejects(
          () =>
            updateMailCampaign(eventId, campaignId, {
              name: "Updated Campaign",
              saveAsDraft: false,
            }),
          (err: unknown) =>
            err instanceof ApiError &&
            err.status === 422 &&
            err.code === "RECIPIENT_CONFIRMATION_REQUIRED",
        );

        const updated = await updateMailCampaign(eventId, campaignId, {
          name: "Updated Campaign",
          subject: "Updated Subject",
          saveAsDraft: false,
          confirmExcludeInvalid: true,
        });
        assert.equal(updated.campaign.name, "Updated Campaign");
        assert.equal(updated.campaign.status, "READY");
        const updateBody = JSON.parse(requests[2]?.bodyText ?? "{}") as Record<string, unknown>;
        assert.equal(updateBody.confirmExcludeInvalid, true);
        assert.equal(updateBody.saveAsDraft, false);

        const retried = await retryMailCampaign(eventId, campaignId, {
          includePermanent: true,
          recipientIds: ["rec-f-1"],
          autoStart: false,
        });
        assert.equal(retried.campaign.status, "READY");
        assert.deepEqual(JSON.parse(requests[3]?.bodyText ?? "{}"), {
          includePermanent: true,
          recipientIds: ["rec-f-1"],
          autoStart: false,
        });

        const recDetail = await getMailCampaignRecipientDetail(eventId, campaignId, recipientId);
        assert.equal(recDetail.recipient.status, "UNKNOWN");
        assert.equal(recDetail.attemptHistory?.length, 1);
        assert.equal(recDetail.quotaReservations?.length, 1);

        const resolvedSent = await resolveMailCampaignRecipient(eventId, campaignId, recipientId, {
          resolution: "MARK_SENT",
          providerMessageId: "<msg-1@smtp>",
          note: "Verified in SMTP logs",
        });
        assert.equal(resolvedSent.result.recipient.status, "SENT");

        await resolveMailCampaignRecipient(eventId, campaignId, recipientId, {
          resolution: "MARK_FAILED",
          releaseQuota: false,
          note: "Confirmed bounce",
        });

        await resolveMailCampaignRecipient(eventId, campaignId, recipientId, {
          resolution: "MARK_SKIPPED",
          releaseQuota: false,
        });

        await resolveMailCampaignRecipient(eventId, campaignId, recipientId, {
          resolution: "REQUEUE",
          confirmNotSent: true,
          autoStart: false,
          note: "Verified unsent",
        });

        const reconciled = await reconcileMailCampaign(eventId, campaignId);
        assert.equal(reconciled.result.recoveredCount, 2);

        const dispatched = await dispatchMailOutbox(eventId, { includeFailed: true, limit: 25 });
        assert.equal(dispatched.result.dispatched, 2);
        assert.deepEqual(JSON.parse(requests[10]?.bodyText ?? "{}"), {
          includeFailed: true,
          limit: 25,
        });

        const batch = await processMailCampaignBatch(eventId, campaignId, 10);
        assert.equal(batch.result.usedToday, 85);
      },
      (req) => {
        const u = new URL(req.url);
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/progress`) && req.method === "GET") {
          return jsonResponse(200, {
            success: true,
            message: "Progress",
            data: {
              status: "SENDING",
              pauseReason: null,
              counts: {
                totalRecipients: 120,
                pending: 33,
                processing: 5,
                acceptedBySmtp: 80,
                failed: 0,
                skipped: 0,
                unknown: 2,
              },
              quota: {
                quotaDate: "2026-12-12",
                timezone: "Asia/Kolkata",
                dailyLimit: 500,
                acceptedToday: 80,
                testAcceptedToday: 0,
                unknownToday: 2,
                reservedToday: 0,
                usedToday: 82,
                remainingToday: 418,
                rateLimitPerMinute: 60,
                rateLimitUsedInWindow: 24,
                rateLimitRemainingInWindow: 36,
                nextResetAt: "2026-12-12T18:30:00.000Z",
              },
              timestamps: {
                createdAt: "2026-12-12T10:00:00.000Z",
                startedAt: "2026-12-12T10:01:00.000Z",
                pausedAt: null,
                lastProcessedAt: "2026-12-12T10:05:00.000Z",
                completedAt: null,
                cancelledAt: null,
                failedAt: null,
              },
              outbox: { pending: 1, failed: 1 },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}`) && req.method === "PUT") {
          const body = JSON.parse(req.bodyText ?? "{}") as { confirmExcludeInvalid?: boolean };
          if (!body.confirmExcludeInvalid) {
            return jsonResponse(422, {
              success: false,
              message: "Confirm exclusion",
              error: {
                code: "RECIPIENT_CONFIRMATION_REQUIRED",
                details: {
                  hasEmailField: true,
                  totalSelected: 100,
                  validCount: 95,
                  missingEmailCount: 5,
                  invalidEmailCount: 0,
                  duplicateEmailCount: 0,
                  eligibleCount: 95,
                  excludedCount: 5,
                },
              },
            });
          }
          return jsonResponse(200, {
            success: true,
            message: "Campaign updated",
            data: {
              id: campaignId,
              eventId,
              name: "Updated Campaign",
              subject: "Updated Subject",
              codeFormat: "QR",
              status: "READY",
              totalPending: 95,
              totalAccepted: 0,
              totalFailed: 0,
              totalUnknown: 0,
              totalSkipped: 5,
              createdAt: "2026-12-12T10:00:00Z",
              updatedAt: "2026-12-12T10:05:00Z",
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/retry`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Retried",
            data: {
              id: campaignId,
              eventId,
              name: "Updated Campaign",
              subject: "Updated Subject",
              codeFormat: "QR",
              status: "READY",
              totalPending: 1,
              totalAccepted: 80,
              totalFailed: 0,
              totalUnknown: 2,
              totalSkipped: 0,
              createdAt: "2026-12-12T10:00:00Z",
              updatedAt: "2026-12-12T10:06:00Z",
            },
          });
        }
        if (
          u.pathname.endsWith(
            `/admin/events/${eventId}/mail/campaigns/${campaignId}/recipients/${recipientId}`,
          ) &&
          req.method === "GET"
        ) {
          return jsonResponse(200, {
            success: true,
            message: "OK",
            data: {
              recipient: {
                id: recipientId,
                campaignId,
                attendeeId: "att-u-1",
                recipientEmail: "pat@example.com",
                recipientName: "Pat Lee",
                orderId: "EVT-2",
                status: "UNKNOWN",
                failureType: "UNKNOWN",
                attempts: 1,
                lastError: "Socket closed after DATA",
              },
              attemptHistory: [
                {
                  id: "att-log-1",
                  attemptNumber: 1,
                  status: "UNKNOWN",
                  errorMessage: "Socket closed after DATA",
                  attemptedAt: "2026-12-12T10:03:00.000Z",
                },
              ],
              quotaReservations: [
                {
                  id: "resv-1",
                  quotaDate: "2026-12-12",
                  status: "UNKNOWN",
                  createdAt: "2026-12-12T10:03:00.000Z",
                },
              ],
            },
          });
        }
        if (
          u.pathname.endsWith(
            `/admin/events/${eventId}/mail/campaigns/${campaignId}/recipients/${recipientId}/resolve`,
          ) &&
          req.method === "POST"
        ) {
          const body = JSON.parse(req.bodyText ?? "{}") as { resolution: string };
          const status =
            body.resolution === "MARK_SENT"
              ? "SENT"
              : body.resolution === "MARK_FAILED"
              ? "FAILED"
              : body.resolution === "MARK_SKIPPED"
              ? "SKIPPED"
              : "PENDING";
          return jsonResponse(200, {
            success: true,
            message: `Resolved as ${body.resolution}`,
            data: {
              recipient: {
                id: recipientId,
                campaignId,
                attendeeId: "att-u-1",
                recipientEmail: "pat@example.com",
                recipientName: "Pat Lee",
                orderId: "EVT-2",
                status,
                attempts: 1,
              },
            },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/reconcile`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Reconciled",
            data: { recoveredCount: 2 },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/outbox/dispatch`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Dispatched",
            data: { dispatched: 2 },
          });
        }
        if (u.pathname.endsWith(`/admin/events/${eventId}/mail/campaigns/${campaignId}/process`) && req.method === "POST") {
          return jsonResponse(200, {
            success: true,
            message: "Processed",
            data: {
              status: "SENDING",
              processedInBatch: 3,
              acceptedInBatch: 3,
              failedInBatch: 0,
              retriedInBatch: 0,
              unknownInBatch: 0,
              dailyLimit: 500,
              acceptedToday: 83,
              usedToday: 85,
              remainingToday: 415,
              totalAccepted: 83,
              totalPending: 30,
              totalFailed: 0,
              totalUnknown: 2,
              totalSkipped: 0,
              hasMore: true,
              rateLimited: false,
            },
          });
        }
        return jsonResponse(404, { success: false, message: "Not found" });
      },
    );
  });
});

test.describe("WYSIWYG email template serialization, validation & preview", () => {
  const sampleVariables: MailTemplateVariable[] = [
    { key: "name", token: "{{name}}", label: "Attendee Name", source: "standard", dataType: "STRING", sampleValue: "Alex Doe" },
    { key: "user_name", token: "{{user_name}}", label: "Attendee Name (alias)", source: "standard", dataType: "STRING", sampleValue: "Alex Doe" },
    { key: "email", token: "{{email}}", label: "Email Address", source: "standard", dataType: "EMAIL", sampleValue: "alex@example.com" },
    { key: "order_id", token: "{{order_id}}", label: "Order ID", source: "standard", dataType: "STRING", sampleValue: "EVT-000125" },
    { key: "scan_id", token: "{{scan_id}}", label: "Scan ID", source: "standard", dataType: "STRING", sampleValue: "ABCD2345EF" },
    { key: "event_name", token: "{{event_name}}", label: "Event Name", source: "standard", dataType: "STRING", sampleValue: "Annual Summit" },
    { key: "event_date", token: "{{event_date}}", label: "Event Date", source: "standard", dataType: "DATE", sampleValue: "2026-11-20" },
    { key: "company", token: "{{company}}", label: "Company", source: "standard", dataType: "STRING", sampleValue: "Acme Corp" },
    { key: "code_image", token: "{{code_image}}", label: "QR / Barcode Inline Image", source: "standard", dataType: "IMAGE", sampleValue: "[QR/Barcode Image]" },
    { key: "meal_preference", token: "{{meal_preference}}", label: "Meal Preference", source: "custom", dataType: "SELECT", sampleValue: "VEG" },
  ];

  test.it("serializes TipTap variable nodes to exact {{token}} syntax, preserves {{code_image}}, and round-trips layout", () => {
    const editorHtml =
      '<h1 style="text-align: center">Pass for <span data-template-var="event_name">{{event_name}}</span></h1>' +
      '<p>Hi <span data-template-var="user_name">{{user_name}}</span> (<span data-template-var="company">{{company}}</span>), ' +
      '<span style="color: #15803d; background-color: #dcfce7; font-family: Georgia, serif; font-size: 16px">Order <span data-template-var="order_id">{{order_id}}</span></span></p>' +
      '<ul><li>Scan ID: <span data-template-var="scan_id">{{scan_id}}</span></li><li>Meal: <span data-template-var="meal_preference">{{meal_preference}}</span></li></ul>' +
      '<p><span data-template-var="code_image">{{code_image}}</span></p>';

    const serialized = editorHtmlToTemplateHtml(editorHtml, {
      ...DEFAULT_EMAIL_LAYOUT,
      widthPx: 680,
      layoutStyle: "CARD",
      density: "RELAXED",
    });

    assert.ok(serialized.includes("max-width: 680px"));
    assert.ok(serialized.includes("{{event_name}}"));
    assert.ok(serialized.includes("{{user_name}}"));
    assert.ok(serialized.includes("{{company}}"));
    assert.ok(serialized.includes("{{order_id}}"));
    assert.ok(serialized.includes("{{scan_id}}"));
    assert.ok(serialized.includes("{{meal_preference}}"));
    assert.ok(serialized.includes("{{code_image}}"));
    assert.ok(!serialized.includes("data-template-var"));
    assert.ok(!/<img\b/i.test(serialized));
    assert.ok(serialized.includes("background-color: #dcfce7"));

    const roundTripped = templateHtmlToEditorHtml(serialized);
    assert.equal(roundTripped.layout.widthPx, 680);
    assert.equal(roundTripped.layout.layoutStyle, "CARD");
    assert.equal(roundTripped.layout.density, "RELAXED");
    assert.ok(roundTripped.editorHtml.includes('<span data-template-var="code_image">{{code_image}}</span>'));
    assert.ok(roundTripped.editorHtml.includes('<span data-template-var="user_name">{{user_name}}</span>'));
  });

  test.it("validates placeholders and rejects scripts, event handlers, unsupported tags, and unsafe URLs", () => {
    assert.equal(isSafeEmailUrl("https://tickmein.app/pass"), true);
    assert.equal(isSafeEmailUrl("mailto:support@tickmein.app"), true);
    assert.equal(isSafeEmailUrl("javascript:alert(1)"), false);
    assert.equal(isSafeEmailUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeEmailUrl("//evil.example/phish"), false);

    const secErrors = validateEmailTemplateSecurity(
      "Hi",
      '<p onclick="steal()">Bad <script>alert(1)</script><a href="javascript:alert(1)">click</a><iframe src="https://x.com"></iframe></p>'
    );
    assert.ok(secErrors.length >= 3);

    const cleaned = sanitizeEmailHtmlForBackend(
      '<p><mark data-color="#fef08a">Hi</mark><script>bad()</script><a href="javascript:alert(1)">no</a><a href="https://ok.test">yes</a></p>'
    );
    assert.ok(!cleaned.includes("<script"));
    assert.ok(!cleaned.includes("<mark"));
    assert.ok(cleaned.includes("background-color: #fef08a"));
    assert.ok(!cleaned.includes("javascript:"));
    assert.ok(cleaned.includes('href="https://ok.test"'));

    const allowed = new Set(sampleVariables.map((v) => v.key));
    const badSubject = validateTemplatePlaceholdersClient(allowed, {
      subject: "Code {{code_image}}",
      htmlBody: "<p>Hello {{unknown_token}}</p>",
    });
    assert.equal(badSubject.ok, false);
    assert.ok(badSubject.errors.some((e) => e.includes("{{code_image}}")));
    assert.ok(badSubject.errors.some((e) => e.includes("{{unknown_token}}")));

    const malformed = validateTemplatePlaceholdersClient(allowed, {
      subject: "Hi {{name",
      htmlBody: "<p>Hello</p>",
    });
    assert.equal(malformed.ok, false);
  });

  test.it("escapes sample attendee values and replaces all placeholders in live preview", () => {
    const htmlBody = editorHtmlToTemplateHtml(
      '<p>Hello <span data-template-var="user_name">{{user_name}}</span> from <span data-template-var="company">{{company}}</span></p>' +
        '<p>Order: <span data-template-var="order_id">{{order_id}}</span> · Meal: <span data-template-var="meal_preference">{{meal_preference}}</span></p>' +
        '<p><span data-template-var="code_image">{{code_image}}</span></p>',
      DEFAULT_EMAIL_LAYOUT
    );

    const preview = renderClientEmailPreview(
      { subject: "Pass for {{name}} ({{order_id}})", htmlBody },
      sampleVariables,
      {
        codeFormat: "QR",
        eventName: "Launch Night",
        eventDate: "2026-12-20",
        attendee: {
          name: 'Alex <script>alert("xss")</script>',
          email: "alex@example.com",
          orderId: "EVT-900",
          scanId: "ABCD2345EF",
          company: "A & B <Org>",
          customValues: { meal_preference: "NON_VEG" },
        },
      }
    );

    assert.equal(preview.subject, 'Pass for Alex <script>alert("xss")</script> (EVT-900)');
    assert.deepEqual(preview.unresolvedPlaceholders, []);
    assert.equal(preview.hasCodePlaceholder, true);
    assert.ok(preview.html.includes("Alex &lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
    assert.ok(preview.html.includes("A &amp; B &lt;Org&gt;"));
    assert.ok(preview.html.includes("NON_VEG"));
    assert.ok(preview.html.includes("data:image/svg+xml;charset=utf-8,"));
    assert.ok(!preview.html.includes("{{code_image}}"));
    assert.ok(!preview.html.includes("{{user_name}}"));
    assert.ok(preview.text.includes("[Check-in Code attached: EVT-900-code.png]"));
  });

  test.it("formats mail action errors (503 SMTP_NOT_CONFIGURED, 409 DAILY_QUOTA_EXHAUSTED) and non-array error details", () => {
    const smtpErr = new ApiError("SMTP is not configured", 503, "SMTP_NOT_CONFIGURED");
    assert.equal(formatMailActionError(smtpErr, "Fallback"), "SMTP is not configured");

    const smtpEmptyErr = new ApiError("", 503, "SMTP_NOT_CONFIGURED");
    assert.match(formatMailActionError(smtpEmptyErr, "Fallback"), /SMTP is not configured/i);

    const quotaErr = new ApiError(
      "Daily quota exhausted.",
      409,
      "DAILY_QUOTA_EXHAUSTED",
      { nextResetAt: "2026-12-28T00:00:00+05:30" }
    );
    const quotaMsg = formatMailActionError(quotaErr, "Fallback");
    assert.ok(quotaMsg.includes("Daily quota exhausted."));
    assert.ok(quotaMsg.includes("IST"));

    assert.deepEqual(
      formatApiErrorDetails(["a", { path: "customValues.diet", message: "Unknown key" }]),
      ["a", "customValues.diet: Unknown key"]
    );
    assert.deepEqual(
      formatApiErrorDetails({ unknownKeys: ["diet"], archivedKeys: ["vip_tier"] }),
      ["unknownKeys: diet", "archivedKeys: vip_tier"]
    );
    assert.deepEqual(formatApiErrorDetails("Single error detail"), ["Single error detail"]);
  });
});
