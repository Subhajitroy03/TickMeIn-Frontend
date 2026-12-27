import { getStoredToken, isTokenExpired, notifyUnauthorized } from "./auth";
import { downloadCSV, downloadXLSX } from "./export";
import { fmtTime, fmtTimeIST } from "./format";
import { normalizeAdminProfile } from "./permissions";
import type {
  AdminUser,
  ApiAdminUser,
  ApiAttendee,
  ApiCounter,
  ApiEvent,
  ApiPermission,
  ApiResponse,
  ApiRole,
  AttendeeActivityResponse,
  AttendeeDetailResponse,
  AttendeeFieldDefinition,
  CheckInEntryItem,
  CounterActivityResponse,
  CreateAdminUserInput,
  CreateAttendeeFieldInput,
  CreateAttendeeInput,
  CreateCounterInput,
  CreateEventAttendeeInput,
  CreateEventInput,
  CreateRoleInput,
  EventAttendee,
  EventAttendeeActivityResponse,
  EventAttendeeConfig,
  EventAttendeeDetailResponse,
  EventImportHistoryItem,
  EventImportPreviewResponse,
  GenerateOrderIdsResponse,
  ImportConfirmResponse,
  ImportPreviewResponse,
  ListAttendeesParams,
  ListAttendeesResponse,
  ListCheckInEntriesParams,
  ListCheckInEntriesResponse,
  ListCountersParams,
  ListCountersResponse,
  ListEventAttendeesParams,
  ListEventAttendeesResponse,
  ListEventAuditParams,
  ListEventAuditResponse,
  ListScanAttemptsParams,
  ListScanAttemptsResponse,
  LoginResponseData,
  ScanAttemptItem,
  UpdateAdminUserInput,
  UpdateAttendeeFieldInput,
  UpdateAttendeeInput,
  UpdateCounterInput,
  UpdateEventAttendeeConfigInput,
  UpdateEventAttendeeInput,
  UpdateEventInput,
  UpdateRoleInput,
  VoidOrderIdResponse,
  RestoreEventAttendeeResponse,
  EventStatus,
  ReportSummaryData,
  ConsolidatedAttendeeItem,
  ListConsolidatedParams,
  ListConsolidatedResponse,
  CounterReportItem,
  CounterReportParams,
  OperatorReportItem,
  OperatorReportParams,
  RecentActivityReportItem,
  CreateMailCampaignInput,
  ListMailCampaignsParams,
  ListMailCampaignsResponse,
  ListMailRecipientsParams,
  ListMailRecipientsResponse,
  MailCampaign,
  MailCampaignProgressResponse,
  MailPreviewInput,
  MailPreviewResponse,
  MailReadinessResponse,
  MailRecipientDetailResponse,
  MailTestSendInput,
  MailTestSendResponse,
  MailVariablesResponse,
  OutboxDispatchInput,
  OutboxDispatchResponse,
  ProcessMailBatchResponse,
  ReconcileMailCampaignResponse,
  ResolveUnknownRecipientInput,
  ResolveUnknownRecipientResponse,
  RetryMailCampaignInput,
  UpdateMailCampaignInput,
} from "./types";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  retryAfter?: number;
  rawError?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
    retryAfter?: number,
    rawError?: unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
    this.rawError = rawError;
  }
}

export function formatApiErrorDetails(details: unknown): string[] {
  if (typeof details === "string") {
    return details.trim() ? [details.trim()] : [];
  }
  if (Array.isArray(details)) {
    return details
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const obj = item as { path?: unknown; field?: unknown; message?: unknown };
          const path =
            typeof obj.path === "string"
              ? obj.path
              : typeof obj.field === "string"
              ? obj.field
              : "";
          const msg = typeof obj.message === "string" ? obj.message : "";
          if (path && msg) return `${path}: ${msg}`;
          if (msg) return msg;
        }
        return JSON.stringify(item);
      })
      .filter(Boolean);
  }
  if (details && typeof details === "object") {
    const entries: string[] = [];
    for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
      if (value === undefined || value === null || value === "") continue;
      if (Array.isArray(value)) {
        const items = value
          .map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
          .filter(Boolean);
        if (items.length > 0) entries.push(`${key}: ${items.join(", ")}`);
      } else if (typeof value === "object") {
        entries.push(`${key}: ${JSON.stringify(value)}`);
      } else {
        entries.push(`${key}: ${String(value)}`);
      }
    }
    return entries;
  }
  return [];
}

export function formatMailActionError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.code === "DAILY_QUOTA_EXHAUSTED" || (err.status === 409 && err.code === "DAILY_QUOTA_EXHAUSTED")) {
      const nextReset = (err.details as { nextResetAt?: string } | undefined)?.nextResetAt;
      const base = err.message || "Daily email quota is exhausted.";
      return nextReset ? `${base} Resets at ${fmtTimeIST(nextReset)}.` : base;
    }
    if (err.code === "SMTP_NOT_CONFIGURED" || (err.status === 503 && err.code === "SMTP_NOT_CONFIGURED")) {
      return err.message || "SMTP is not configured on the server. Configure email credentials before starting or retrying.";
    }
    return err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function getApiBaseUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  const url = envUrl && envUrl.trim() ? envUrl.trim() : "http://localhost:3000/api/v1";
  return url.replace(/\/+$/, "");
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<{ data: T; message: string }> {
  const { requiresAuth = true, headers = {}, ...rest } = options;
  const baseUrl = getApiBaseUrl();
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${normalizedEndpoint}`;

  const reqHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(headers as Record<string, string>),
  };

  if (rest.body && !(rest.body instanceof FormData)) {
    reqHeaders["Content-Type"] = "application/json";
  }

  if (requiresAuth) {
    const token = getStoredToken();
    if (!token || isTokenExpired()) {
      notifyUnauthorized();
      throw new ApiError("Session expired or missing authentication token", 401, "TOKEN_EXPIRED");
    }
    reqHeaders["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: reqHeaders,
    });
  } catch (err: unknown) {
    const networkMsg = err instanceof Error ? err.message : "Network error occurred";
    throw new ApiError(
      "Unable to connect to the server. Please check your network connection and verify the backend is running.",
      0,
      "NETWORK_ERROR"
    );
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok) {
    const status = res.status;
    const errorCode = json?.error?.code;
    const details = json?.error?.details;
    let message = json?.message;

    // Parse Retry-After header for HTTP 429
    let retryAfter: number | undefined;
    if (status === 429) {
      const retryHeader = res.headers.get("Retry-After");
      if (retryHeader) {
        const parsed = parseInt(retryHeader, 10);
        if (!Number.isNaN(parsed)) retryAfter = parsed;
      }
      if (!message) {
        message = retryAfter
          ? `Too many attempts. Please try again in ${retryAfter} seconds.`
          : "Too many attempts. Please slow down and try again later.";
      }
    }

    if (!message) {
      if (status === 401) message = "Invalid credentials or session expired.";
      else if (status === 403) message = "Access denied. You do not have permission to perform this action.";
      else if (status === 404) message = "Resource not found.";
      else if (status === 409) message = "Resource already exists.";
      else if (status === 422) message = "Validation failed. Please check the entered data.";
      else message = `Request failed with status ${status}`;
    }

    // Handle token expiry / invalidation
    if (requiresAuth && status === 401) {
      notifyUnauthorized();
    }

    throw new ApiError(message, status, errorCode, details, retryAfter, json);
  }

  if (!json) {
    return { data: {} as T, message: "Success" };
  }

  const payload = json.data !== undefined ? json.data : json;
  return { data: payload as T, message: json.message || "Success" };
}

// ----------------------------------------------------
// Admin Authentication APIs
// ----------------------------------------------------

export async function adminLogin(credentials: {
  email: string;
  password: string;
}): Promise<LoginResponseData> {
  const res = await request<LoginResponseData>("/auth/admin/login", {
    method: "POST",
    body: JSON.stringify({
      email: credentials.email.trim(),
      password: credentials.password,
    }),
    requiresAuth: false,
  });
  const normalizedAdmin =
    normalizeAdminProfile(res.data.admin) || {
      email: credentials.email.trim(),
      permissions: [],
    };
  return {
    ...res.data,
    admin: normalizedAdmin,
  };
}

export async function getAdminProfile(): Promise<AdminUser> {
  const res = await request<AdminUser | { admin?: unknown }>("/auth/admin/me", {
    method: "GET",
    requiresAuth: true,
  });
  const payload =
    res.data &&
    typeof res.data === "object" &&
    "admin" in res.data &&
    res.data.admin &&
    typeof res.data.admin === "object"
      ? res.data.admin
      : res.data;
  return normalizeAdminProfile(payload) || { email: "", permissions: [] };
}

// ----------------------------------------------------
// Permission Catalog & Role Management APIs
// ----------------------------------------------------

export async function listPermissions(): Promise<ApiPermission[]> {
  const res = await request<ApiPermission[] | { items?: ApiPermission[] }>("/admin/permissions", {
    method: "GET",
    requiresAuth: true,
  });
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  return [];
}

export async function listRoles(): Promise<ApiRole[]> {
  const res = await request<ApiRole[] | { items?: ApiRole[] }>("/admin/roles", {
    method: "GET",
    requiresAuth: true,
  });
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  return [];
}

export async function getRole(id: string): Promise<ApiRole> {
  const res = await request<ApiRole>(`/admin/roles/${encodeURIComponent(id)}`, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function createRole(
  payload: CreateRoleInput
): Promise<{ role: ApiRole; message: string }> {
  const body: Record<string, unknown> = {
    name: payload.name.trim(),
  };
  if (payload.description !== undefined && payload.description !== null && payload.description.trim()) {
    body.description = payload.description.trim();
  }
  if (Array.isArray(payload.permissionIds) && payload.permissionIds.length > 0) {
    body.permissionIds = payload.permissionIds;
  }

  const res = await request<ApiRole>("/admin/roles", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { role: res.data, message: res.message };
}

export async function updateRole(
  id: string,
  payload: UpdateRoleInput
): Promise<{ role: ApiRole; message: string }> {
  const body: Record<string, unknown> = {};
  if (payload.name !== undefined) {
    body.name = payload.name.trim();
  }
  if (payload.description !== undefined) {
    body.description = payload.description ? payload.description.trim() : "";
  }
  if (payload.permissionIds !== undefined) {
    body.permissionIds = payload.permissionIds;
  }

  const res = await request<ApiRole>(`/admin/roles/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { role: res.data, message: res.message };
}

export async function deleteRole(id: string): Promise<{ deleted: boolean; message: string }> {
  const res = await request<unknown>(`/admin/roles/${encodeURIComponent(id)}`, {
    method: "DELETE",
    requiresAuth: true,
  });
  return { deleted: true, message: res.message };
}

// ----------------------------------------------------
// Admin User Management APIs
// ----------------------------------------------------

export async function listAdminUsers(): Promise<ApiAdminUser[]> {
  const res = await request<ApiAdminUser[] | { items?: ApiAdminUser[] }>("/admin/users", {
    method: "GET",
    requiresAuth: true,
  });
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  return [];
}

export async function createAdminUser(
  payload: CreateAdminUserInput
): Promise<{ user: ApiAdminUser; message: string }> {
  const body = {
    email: payload.email.trim(),
    password: payload.password,
    roleId: payload.roleId,
  };

  const res = await request<ApiAdminUser>("/admin/users", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { user: res.data, message: res.message };
}

export async function updateAdminUser(
  id: string,
  payload: UpdateAdminUserInput
): Promise<{ user: ApiAdminUser; message: string }> {
  const body: Record<string, string> = {};
  if (payload.email !== undefined && payload.email.trim()) {
    body.email = payload.email.trim();
  }
  if (payload.password !== undefined && payload.password) {
    body.password = payload.password;
  }
  if (payload.roleId !== undefined && payload.roleId) {
    body.roleId = payload.roleId;
  }

  const res = await request<ApiAdminUser>(`/admin/users/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { user: res.data, message: res.message };
}

export async function deleteAdminUser(id: string): Promise<{ deleted: boolean; message: string }> {
  const res = await request<unknown>(`/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    requiresAuth: true,
  });
  return { deleted: true, message: res.message };
}

// ----------------------------------------------------
// Event Management APIs
// ----------------------------------------------------

export async function listEvents(): Promise<ApiEvent[]> {
  const res = await request<ApiEvent[] | { items?: ApiEvent[] }>("/admin/events", {
    method: "GET",
    requiresAuth: true,
  });
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  return [];
}

export async function getActiveEvent(): Promise<ApiEvent | null> {
  const res = await request<ApiEvent | null>("/admin/events/active", {
    method: "GET",
    requiresAuth: true,
  });
  return res.data ?? null;
}

export async function getEvent(id: string): Promise<ApiEvent> {
  const res = await request<ApiEvent>(`/admin/events/${encodeURIComponent(id)}`, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function createEvent(payload: CreateEventInput): Promise<{ event: ApiEvent; message: string }> {
  const body: Record<string, string> = {
    eventName: payload.eventName.trim(),
    eventDate: payload.eventDate,
  };
  if (payload.timezone && payload.timezone.trim()) {
    body.timezone = payload.timezone.trim();
  }

  const res = await request<ApiEvent>("/admin/events", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { event: res.data, message: res.message };
}

export async function updateEvent(
  id: string,
  payload: UpdateEventInput
): Promise<{ event: ApiEvent; message: string }> {
  const body: Record<string, string> = {};
  if (payload.eventName !== undefined && payload.eventName.trim()) {
    body.eventName = payload.eventName.trim();
  }
  if (payload.eventDate !== undefined && payload.eventDate.trim()) {
    body.eventDate = payload.eventDate.trim();
  }
  if (payload.timezone !== undefined && payload.timezone.trim()) {
    body.timezone = payload.timezone.trim();
  }

  const res = await request<ApiEvent>(`/admin/events/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { event: res.data, message: res.message };
}

export async function setEventStatus(
  id: string,
  status: EventStatus
): Promise<{ event: ApiEvent; message: string }> {
  const res = await request<ApiEvent>(`/admin/events/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
    requiresAuth: true,
  });
  return { event: res.data, message: res.message };
}

// ----------------------------------------------------
// Admin Counter Management APIs
// ----------------------------------------------------

export async function listCounters(params: ListCountersParams = {}): Promise<ListCountersResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.q && params.q.trim()) query.set("q", params.q.trim());
  if (params.isEnabled !== undefined && params.isEnabled !== "") query.set("isEnabled", params.isEnabled);
  if (params.liveStatus && params.liveStatus !== "") query.set("liveStatus", params.liveStatus);
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);

  const qs = query.toString();
  const endpoint = qs ? `/admin/counters?${qs}` : "/admin/counters";
  const res = await request<ListCountersResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function getCounter(id: string): Promise<ApiCounter> {
  const res = await request<ApiCounter>(`/admin/counters/${encodeURIComponent(id)}`, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function createCounter(payload: CreateCounterInput): Promise<{ counter: ApiCounter; message: string }> {
  const body: Record<string, unknown> = {
    counterId: payload.counterId.trim(),
    loginId: payload.loginId.trim(),
    password: payload.password,
    assignedOperator: payload.assignedOperator.trim(),
    eventId: payload.eventId.trim(),
  };
  if (payload.isEnabled !== undefined) {
    body.isEnabled = payload.isEnabled;
  }
  if (payload.allowMultipleSessions !== undefined) {
    body.allowMultipleSessions = payload.allowMultipleSessions;
  }

  const res = await request<ApiCounter>("/admin/counters", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { counter: res.data, message: res.message };
}

export async function updateCounter(
  id: string,
  payload: UpdateCounterInput
): Promise<{ counter: ApiCounter; message: string }> {
  const body: Record<string, unknown> = {};
  if (payload.counterId !== undefined && payload.counterId.trim()) {
    body.counterId = payload.counterId.trim();
  }
  if (payload.loginId !== undefined && payload.loginId.trim()) {
    body.loginId = payload.loginId.trim();
  }
  if (payload.assignedOperator !== undefined && payload.assignedOperator.trim()) {
    body.assignedOperator = payload.assignedOperator.trim();
  }
  if (payload.eventId !== undefined && payload.eventId.trim()) {
    body.eventId = payload.eventId.trim();
  }
  if (payload.allowMultipleSessions !== undefined) {
    body.allowMultipleSessions = payload.allowMultipleSessions;
  }

  const res = await request<ApiCounter>(`/admin/counters/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { counter: res.data, message: res.message };
}

export async function setCounterStatus(
  id: string,
  isEnabled: boolean
): Promise<{ counter: ApiCounter; message: string }> {
  const res = await request<ApiCounter>(`/admin/counters/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isEnabled }),
    requiresAuth: true,
  });
  return { counter: res.data, message: res.message };
}

export async function resetCounterPassword(
  id: string,
  password: string
): Promise<{ passwordReset: boolean; message: string }> {
  const res = await request<{ passwordReset: boolean }>(
    `/admin/counters/${encodeURIComponent(id)}/reset-password`,
    {
      method: "POST",
      body: JSON.stringify({ password }),
      requiresAuth: true,
    }
  );
  return { passwordReset: res.data.passwordReset, message: res.message };
}

export async function getCounterActivity(
  id: string,
  params: { type?: string; page?: number; pageSize?: number } = {}
): Promise<CounterActivityResponse> {
  const query = new URLSearchParams();
  if (params.type) query.set("type", params.type);
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));

  const qs = query.toString();
  const endpoint = qs
    ? `/admin/counters/${encodeURIComponent(id)}/activity?${qs}`
    : `/admin/counters/${encodeURIComponent(id)}/activity`;

  const res = await request<CounterActivityResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

// ----------------------------------------------------
// Admin Attendee Management APIs
// ----------------------------------------------------

export async function listAttendees(params: ListAttendeesParams = {}): Promise<ListAttendeesResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.q && params.q.trim()) query.set("q", params.q.trim());
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.name && params.name.trim()) query.set("name", params.name.trim());
  if (params.contactNo && params.contactNo.trim()) query.set("contactNo", params.contactNo.trim());
  if (params.registrationType && params.registrationType.trim()) query.set("registrationType", params.registrationType.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);

  const qs = query.toString();
  const endpoint = qs ? `/admin/attendees?${qs}` : "/admin/attendees";
  const res = await request<ListAttendeesResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function getAttendee(id: string): Promise<AttendeeDetailResponse> {
  const res = await request<AttendeeDetailResponse>(`/admin/attendees/${encodeURIComponent(id)}`, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function createAttendee(payload: CreateAttendeeInput): Promise<{ attendee: ApiAttendee; message: string }> {
  const body: Record<string, unknown> = {
    orderId: payload.orderId.trim(),
    name: payload.name.trim(),
  };
  if (payload.company !== undefined && payload.company !== null && payload.company.trim()) {
    body.company = payload.company.trim();
  }
  if (payload.contactNo !== undefined && payload.contactNo !== null && payload.contactNo.trim()) {
    body.contactNo = payload.contactNo.trim();
  }
  if (payload.registrationType !== undefined && payload.registrationType !== null && payload.registrationType.trim()) {
    body.registrationType = payload.registrationType.trim();
  }
  if (payload.email !== undefined && payload.email !== null && payload.email.trim()) {
    body.email = payload.email.trim();
  }
  if (payload.mealPreference) {
    body.mealPreference = payload.mealPreference;
  }

  const res = await request<ApiAttendee>("/admin/attendees", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { attendee: res.data, message: res.message };
}

export async function updateAttendee(
  id: string,
  payload: UpdateAttendeeInput
): Promise<{ attendee: ApiAttendee; message: string }> {
  const body: Record<string, unknown> = {};
  if (payload.orderId !== undefined) body.orderId = payload.orderId.trim();
  if (payload.name !== undefined) body.name = payload.name.trim();
  if (payload.company !== undefined) body.company = payload.company ? payload.company.trim() : null;
  if (payload.contactNo !== undefined) body.contactNo = payload.contactNo ? payload.contactNo.trim() : null;
  if (payload.registrationType !== undefined) body.registrationType = payload.registrationType ? payload.registrationType.trim() : null;
  if (payload.email !== undefined) body.email = payload.email ? payload.email.trim() : null;
  if (payload.mealPreference !== undefined) body.mealPreference = payload.mealPreference || null;

  const res = await request<ApiAttendee>(`/admin/attendees/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { attendee: res.data, message: res.message };
}

export async function deleteAttendee(id: string): Promise<{ deleted: boolean; message: string }> {
  const res = await request<{ deleted: boolean }>(`/admin/attendees/${encodeURIComponent(id)}`, {
    method: "DELETE",
    requiresAuth: true,
  });
  return { deleted: res.data.deleted, message: res.message };
}

export async function getAttendeeActivity(
  id: string,
  page = 1,
  pageSize = 25
): Promise<AttendeeActivityResponse> {
  const res = await request<AttendeeActivityResponse>(
    `/admin/attendees/${encodeURIComponent(id)}/activity?page=${page}&pageSize=${pageSize}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

// ----------------------------------------------------
// Excel Attendee Import APIs
// ----------------------------------------------------

export async function importAttendeesPreview(file: File): Promise<ImportPreviewResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await request<ImportPreviewResponse>("/admin/attendees/import/preview", {
    method: "POST",
    body: formData,
    requiresAuth: true,
  });
  return res.data;
}

export async function importAttendeesConfirm(importId: string): Promise<ImportConfirmResponse> {
  const res = await request<ImportConfirmResponse>("/admin/attendees/import/confirm", {
    method: "POST",
    body: JSON.stringify({
      importId,
      confirm: true,
    }),
    requiresAuth: true,
  });
  return res.data;
}

async function downloadAuthenticatedBlob(
  endpoint: string,
  defaultFilename: string,
  acceptHeader: string
): Promise<void> {
  const token = getStoredToken();
  if (!token || isTokenExpired()) {
    notifyUnauthorized();
    throw new ApiError("Session expired or missing authentication token", 401, "TOKEN_EXPIRED");
  }

  const baseUrl = getApiBaseUrl();
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${normalizedEndpoint}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: acceptHeader,
      },
    });
  } catch {
    throw new ApiError(
      "Unable to connect to the server for export. Please check your network connection.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (!res.ok) {
    let errorMsg =
      res.status === 403
        ? "Access denied. You do not have permission to export this data."
        : res.status === 401
        ? "Invalid credentials or session expired."
        : `Export failed with status ${res.status}`;
    let errorCode: string | undefined;
    let details: unknown;
    try {
      const json = (await res.json()) as ApiResponse<unknown>;
      if (json?.message) errorMsg = json.message;
      errorCode = json?.error?.code;
      details = json?.error?.details;
    } catch {}
    if (res.status === 401) notifyUnauthorized();
    throw new ApiError(errorMsg, res.status, errorCode, details);
  }

  const blob = await res.blob();
  let filename = defaultFilename;
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match && match[1]) {
      filename = match[1];
    }
  }

  if (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof window.URL?.createObjectURL === "function"
  ) {
    const objectUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(objectUrl);
  }
}

/** @deprecated Legacy global attendee export retained only for compatibility. Use downloadEventAttendeesExport instead. */
export async function downloadAttendeeExcelExport(): Promise<void> {
  return downloadAuthenticatedBlob(
    "/admin/export/attendees",
    "attendees.xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream"
  );
}

// ----------------------------------------------------
// Event-Scoped Attendee Configuration APIs
// ----------------------------------------------------

export async function getEventAttendeeConfig(eventId: string): Promise<EventAttendeeConfig> {
  const res = await request<EventAttendeeConfig>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-config`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function updateEventAttendeeConfig(
  eventId: string,
  payload: UpdateEventAttendeeConfigInput
): Promise<{ config: EventAttendeeConfig; message: string }> {
  const body: Record<string, unknown> = {};
  if (payload.orderIdConfig !== undefined) {
    body.orderIdConfig = {
      preset: payload.orderIdConfig.preset,
      method: payload.orderIdConfig.method,
      length: payload.orderIdConfig.length,
      uppercase: payload.orderIdConfig.uppercase,
      lowercase: payload.orderIdConfig.lowercase,
      numbers: payload.orderIdConfig.numbers,
      specialCharacters: payload.orderIdConfig.specialCharacters,
      specialCharacterSet: payload.orderIdConfig.specialCharacterSet,
      prefix: payload.orderIdConfig.prefix,
      separator: payload.orderIdConfig.separator,
    };
  }
  if (payload.codeFormat !== undefined) {
    body.codeFormat = payload.codeFormat;
  }
  if (payload.orderIdExcelAliases !== undefined) {
    body.orderIdExcelAliases = payload.orderIdExcelAliases;
  }
  if (payload.nameExcelAliases !== undefined) {
    body.nameExcelAliases = payload.nameExcelAliases;
  }

  const res = await request<EventAttendeeConfig>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-config`,
    {
      method: "PUT",
      body: JSON.stringify(body),
      requiresAuth: true,
    }
  );
  return { config: res.data, message: res.message };
}

// ----------------------------------------------------
// Event-Scoped Dynamic Attendee Fields APIs
// ----------------------------------------------------

export async function listAttendeeFields(
  eventId: string,
  includeArchived = false
): Promise<AttendeeFieldDefinition[]> {
  const qs = includeArchived ? "?includeArchived=true" : "";
  const res = await request<AttendeeFieldDefinition[] | { items?: AttendeeFieldDefinition[] }>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-fields${qs}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  return [];
}

export async function createAttendeeField(
  eventId: string,
  payload: CreateAttendeeFieldInput
): Promise<{ field: AttendeeFieldDefinition; message: string }> {
  const isChoiceType = payload.dataType === "SELECT" || payload.dataType === "MULTI_SELECT";
  const body: Record<string, unknown> = {
    fieldKey: payload.fieldKey.trim(),
    fieldName: payload.fieldName.trim(),
    dataType: payload.dataType,
    isRequired: payload.isRequired ?? false,
    excelAliases: payload.excelAliases ?? [],
    displayOrder: payload.displayOrder ?? 0,
  };
  if (isChoiceType) {
    body.options = payload.options ?? [];
  }
  if (payload.defaultValue !== undefined && payload.defaultValue !== null) {
    body.defaultValue = payload.defaultValue;
  }

  const res = await request<AttendeeFieldDefinition>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-fields`,
    {
      method: "POST",
      body: JSON.stringify(body),
      requiresAuth: true,
    }
  );
  return { field: res.data, message: res.message };
}

export async function updateAttendeeField(
  eventId: string,
  fieldId: string,
  payload: UpdateAttendeeFieldInput
): Promise<{ field: AttendeeFieldDefinition; message: string }> {
  const body: Record<string, unknown> = {};
  if (payload.fieldName !== undefined) body.fieldName = payload.fieldName.trim();
  if (payload.dataType !== undefined) body.dataType = payload.dataType;
  if (payload.isRequired !== undefined) body.isRequired = payload.isRequired;
  if (payload.excelAliases !== undefined) body.excelAliases = payload.excelAliases;
  if (payload.displayOrder !== undefined) body.displayOrder = payload.displayOrder;

  const isChoiceType =
    payload.dataType === undefined ||
    payload.dataType === "SELECT" ||
    payload.dataType === "MULTI_SELECT";
  if (payload.options !== undefined && isChoiceType) {
    body.options = payload.options;
  }
  if (payload.defaultValue !== undefined) {
    body.defaultValue = payload.defaultValue;
  }

  const res = await request<AttendeeFieldDefinition>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-fields/${encodeURIComponent(fieldId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
      requiresAuth: true,
    }
  );
  return { field: res.data, message: res.message };
}

export async function reorderAttendeeFields(
  eventId: string,
  fieldKeys: string[]
): Promise<{ fields: AttendeeFieldDefinition[]; message: string }> {
  const res = await request<AttendeeFieldDefinition[] | { items?: AttendeeFieldDefinition[] }>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-fields/order`,
    {
      method: "PUT",
      body: JSON.stringify({ fieldKeys }),
      requiresAuth: true,
    }
  );
  const fields = Array.isArray(res.data)
    ? res.data
    : res.data && Array.isArray(res.data.items)
    ? res.data.items
    : [];
  return { fields, message: res.message };
}

export async function archiveAttendeeField(
  eventId: string,
  fieldId: string
): Promise<{ field: AttendeeFieldDefinition; message: string }> {
  const res = await request<AttendeeFieldDefinition>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-fields/${encodeURIComponent(fieldId)}/archive`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { field: res.data, message: res.message };
}

export async function restoreAttendeeField(
  eventId: string,
  fieldId: string
): Promise<{ field: AttendeeFieldDefinition; message: string }> {
  const res = await request<AttendeeFieldDefinition>(
    `/admin/events/${encodeURIComponent(eventId)}/attendee-fields/${encodeURIComponent(fieldId)}/restore`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { field: res.data, message: res.message };
}

// ----------------------------------------------------
// Event-Scoped Order ID Generation & Management APIs
// ----------------------------------------------------

export async function generateEventOrderIds(
  eventId: string,
  count: number
): Promise<{ result: GenerateOrderIdsResponse; message: string }> {
  const res = await request<GenerateOrderIdsResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/order-ids/generate`,
    {
      method: "POST",
      body: JSON.stringify({ count }),
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function voidEventOrderId(
  eventId: string,
  orderId: string
): Promise<{ result: VoidOrderIdResponse; message: string }> {
  const res = await request<VoidOrderIdResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/order-ids/${encodeURIComponent(orderId)}/void`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

// ----------------------------------------------------
// Event-Scoped Attendee Management APIs
// ----------------------------------------------------

export async function listEventAttendees(
  eventId: string,
  params: ListEventAttendeesParams = {}
): Promise<ListEventAttendeesResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.q && params.q.trim()) query.set("q", params.q.trim());
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.scanId && params.scanId.trim()) query.set("scanId", params.scanId.trim());
  if (params.name && params.name.trim()) query.set("name", params.name.trim());
  if (params.contactNo && params.contactNo.trim()) query.set("contactNo", params.contactNo.trim());
  if (params.registrationType && params.registrationType.trim()) {
    query.set("registrationType", params.registrationType.trim());
  }
  if (params.includeArchived !== undefined) {
    query.set("includeArchived", params.includeArchived ? "true" : "false");
  }
  if (params.fieldFilters && Object.keys(params.fieldFilters).length > 0) {
    query.set("fieldFilters", JSON.stringify(params.fieldFilters));
  }
  // sortBy and sortField are mutually exclusive per backend contract
  if (params.sortField && params.sortField.trim()) {
    query.set("sortField", params.sortField.trim());
  } else if (params.sortBy) {
    query.set("sortBy", params.sortBy);
  }
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);

  const qs = query.toString();
  const base = `/admin/events/${encodeURIComponent(eventId)}/attendees`;
  const endpoint = qs ? `${base}?${qs}` : base;
  const res = await request<ListEventAttendeesResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function getEventAttendee(
  eventId: string,
  attendeeId: string
): Promise<EventAttendeeDetailResponse> {
  const res = await request<EventAttendeeDetailResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/${encodeURIComponent(attendeeId)}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function createEventAttendee(
  eventId: string,
  payload: CreateEventAttendeeInput
): Promise<{ attendee: EventAttendee; message: string }> {
  const body: Record<string, unknown> = {
    name: payload.name.trim(),
  };
  const trimmedOrderId = payload.orderId?.trim();
  if (trimmedOrderId) {
    body.orderId = trimmedOrderId;
  }
  if (payload.customValues && Object.keys(payload.customValues).length > 0) {
    body.customValues = payload.customValues;
  }

  const res = await request<EventAttendee>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees`,
    {
      method: "POST",
      body: JSON.stringify(body),
      requiresAuth: true,
    }
  );
  return { attendee: res.data, message: res.message };
}

export async function updateEventAttendee(
  eventId: string,
  attendeeId: string,
  payload: UpdateEventAttendeeInput
): Promise<{ attendee: EventAttendee; message: string }> {
  const body: Record<string, unknown> = {};
  if (payload.orderId !== undefined) body.orderId = payload.orderId.trim();
  if (payload.name !== undefined) body.name = payload.name.trim();
  if (payload.customValues !== undefined) body.customValues = payload.customValues;

  const res = await request<EventAttendee>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/${encodeURIComponent(attendeeId)}`,
    {
      method: "PUT",
      body: JSON.stringify(body),
      requiresAuth: true,
    }
  );
  return { attendee: res.data, message: res.message };
}

export async function archiveEventAttendee(
  eventId: string,
  attendeeId: string
): Promise<{ archived: boolean; message: string }> {
  const res = await request<{ archived?: boolean; deleted?: boolean }>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/${encodeURIComponent(attendeeId)}`,
    {
      method: "DELETE",
      requiresAuth: true,
    }
  );
  return { archived: Boolean(res.data?.archived ?? res.data?.deleted ?? true), message: res.message };
}

export async function restoreEventAttendee(
  eventId: string,
  attendeeId: string
): Promise<{ result: RestoreEventAttendeeResponse; message: string }> {
  const res = await request<RestoreEventAttendeeResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/${encodeURIComponent(attendeeId)}/restore`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function getEventAttendeeActivity(
  eventId: string,
  attendeeId: string,
  page = 1,
  pageSize = 25
): Promise<EventAttendeeActivityResponse> {
  const res = await request<EventAttendeeActivityResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/${encodeURIComponent(attendeeId)}/activity?page=${page}&pageSize=${pageSize}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function listEventAudit(
  eventId: string,
  params: ListEventAuditParams = {}
): Promise<ListEventAuditResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.action && params.action.trim()) query.set("action", params.action.trim());
  if (params.entityType && params.entityType.trim()) {
    query.set("entityType", params.entityType.trim());
  }
  if (params.entityId && params.entityId.trim()) {
    query.set("entityId", params.entityId.trim());
  }

  const qs = query.toString();
  const base = `/admin/events/${encodeURIComponent(eventId)}/audit`;
  const endpoint = qs ? `${base}?${qs}` : base;
  const res = await request<ListEventAuditResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function importEventAttendeesPreview(
  eventId: string,
  file: File,
  mapping?: Record<string, string>
): Promise<EventImportPreviewResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (mapping && Object.keys(mapping).length > 0) {
    formData.append("mapping", JSON.stringify(mapping));
  }

  const res = await request<EventImportPreviewResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/import/preview`,
    {
      method: "POST",
      body: formData,
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function importEventAttendeesConfirm(
  eventId: string,
  importId: string
): Promise<ImportConfirmResponse> {
  const res = await request<ImportConfirmResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/import/confirm`,
    {
      method: "POST",
      body: JSON.stringify({
        importId,
        confirm: true,
      }),
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function listEventImportHistory(
  eventId: string
): Promise<EventImportHistoryItem[]> {
  const res = await request<EventImportHistoryItem[] | { items?: EventImportHistoryItem[] }>(
    `/admin/events/${encodeURIComponent(eventId)}/attendees/import/history`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  return [];
}

export async function downloadEventAttendeesExport(
  eventId: string,
  options: {
    includeArchivedAttendees?: boolean;
    includeArchivedFields?: boolean;
  } = {}
): Promise<void> {
  const query = new URLSearchParams();
  if (options.includeArchivedAttendees) {
    query.set("includeArchivedAttendees", "true");
  }
  if (options.includeArchivedFields) {
    query.set("includeArchivedFields", "true");
  }
  const qs = query.toString();
  const base = `/admin/events/${encodeURIComponent(eventId)}/attendees/export`;
  return downloadAuthenticatedBlob(
    qs ? `${base}?${qs}` : base,
    "event-attendees.xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream"
  );
}

// ----------------------------------------------------
// All Check-in History / Scan Records APIs
// ----------------------------------------------------

export async function listCheckInEntries(
  params: ListCheckInEntriesParams = {}
): Promise<ListCheckInEntriesResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId.trim());
  if (params.counterId && params.counterId !== "all") query.set("counterId", params.counterId.trim());
  if (params.operator && params.operator.trim()) query.set("operator", params.operator.trim());
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", "json");

  const endpoint = `/reports/entries?${query.toString()}`;
  const res = await request<ListCheckInEntriesResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function downloadCheckInEntriesExport(
  params: Omit<ListCheckInEntriesParams, "format">,
  format: "csv" | "xlsx"
): Promise<void> {
  const allItems: CheckInEntryItem[] = [];
  let currentPage = 1;
  let totalPages = 1;

  do {
    const res = await listCheckInEntries({
      ...params,
      page: currentPage,
      pageSize: 100,
    });
    allItems.push(...res.items);
    totalPages = res.pagination.totalPages || 1;
    currentPage++;
  } while (currentPage <= totalPages && currentPage <= 50);

  const defaultCols = [
    "Scanned Time",
    "Order ID",
    "Attendee Name",
    "Company",
    "Registration Type",
    "Meal Preference",
    "Status",
    "Event",
    "Counter ID",
    "Operator",
    "Contact Number",
    "Email Address",
    "Entry ID",
  ];

  const rows: Record<string, string | number>[] = allItems.map((item) => ({
    "Scanned Time": fmtTime(item.scannedAt),
    "Order ID": item.orderId || "—",
    "Attendee Name": item.attendeeName || "—",
    "Company": item.company || "—",
    "Registration Type": item.registrationType || "—",
    "Meal Preference": item.mealPreference || "—",
    "Status": item.result || item.status || "ACCEPTED",
    "Event": item.eventName || item.eventId || "—",
    "Counter ID": item.counterId || "—",
    "Operator": item.operator || "—",
    "Contact Number": item.contactNo || "—",
    "Email Address": item.email || "—",
    "Entry ID": item.entryId || "—",
  }));

  const filename = `tickmein-checkin-entries.${format}`;
  if (format === "xlsx") {
    await downloadXLSX(rows, filename, "Check-in Entries", defaultCols);
  } else {
    downloadCSV(rows, filename, defaultCols);
  }
}

// ----------------------------------------------------
// All Scan Attempts (Accepted + Rejected) APIs
// ----------------------------------------------------

export async function listScanAttempts(
  params: ListScanAttemptsParams = {}
): Promise<ListScanAttemptsResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.result) query.set("result", params.result);
  if (params.status && params.status !== "all") query.set("status", params.status);
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId.trim());
  if (params.counterId && params.counterId !== "all") query.set("counterId", params.counterId.trim());
  if (params.operator && params.operator.trim()) query.set("operator", params.operator.trim());
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", "json");

  const endpoint = `/reports/attempts?${query.toString()}`;
  const res = await request<ListScanAttemptsResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function updateScanAttemptStatus(
  attemptId: string,
  payload: { status: string; rejectionReason?: string }
): Promise<{ result: string; status: string; rejectionReason?: string }> {
  const endpoint = `/reports/attempts/${encodeURIComponent(attemptId)}/status`;
  const res = await request<{ result: string; status: string; rejectionReason?: string }>(endpoint, {
    method: "PATCH",
    body: JSON.stringify(payload),
    requiresAuth: true,
  });
  return res.data;
}

export async function downloadScanAttemptsExport(
  params: Omit<ListScanAttemptsParams, "format">,
  format: "csv" | "xlsx"
): Promise<void> {
  const query = new URLSearchParams();
  if (params.result) query.set("result", params.result);
  if (params.status && params.status !== "all") query.set("status", params.status);
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId.trim());
  if (params.counterId && params.counterId !== "all") query.set("counterId", params.counterId.trim());
  if (params.operator && params.operator.trim()) query.set("operator", params.operator.trim());
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", format);

  const prefix =
    params.result === "REJECTED"
      ? "tickmein-failed-scans"
      : params.result === "ACCEPTED"
      ? "tickmein-accepted-scans"
      : "tickmein-scan-attempts";

  return downloadAuthenticatedBlob(
    `/reports/attempts?${query.toString()}`,
    `${prefix}.${format}`,
    format === "csv"
      ? "text/csv, application/json"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json"
  );
}

// ----------------------------------------------------
// Event Reports APIs
// ----------------------------------------------------

export async function getReportSummary(eventId?: string): Promise<ReportSummaryData> {
  const query = new URLSearchParams();
  if (eventId && eventId !== "all") query.set("eventId", eventId);
  const qStr = query.toString();
  const endpoint = `/reports/summary${qStr ? `?${qStr}` : ""}`;
  const res = await request<ReportSummaryData>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function listConsolidatedAttendees(
  params: ListConsolidatedParams
): Promise<ListConsolidatedResponse> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId);
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", "json");

  const endpoint = `/reports/consolidated?${query.toString()}`;
  const res = await request<ListConsolidatedResponse>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function downloadConsolidatedExport(
  params: Omit<ListConsolidatedParams, "format">,
  format: "csv" | "xlsx"
): Promise<void> {
  const query = new URLSearchParams();
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId);
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", format);

  return downloadAuthenticatedBlob(
    `/reports/consolidated?${query.toString()}`,
    `tickmein-consolidated-attendees.${format}`,
    format === "csv"
      ? "text/csv, application/json"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json"
  );
}

export async function listCounterReports(
  params?: CounterReportParams
): Promise<CounterReportItem[]> {
  const query = new URLSearchParams();
  if (params?.eventId && params.eventId !== "all") query.set("eventId", params.eventId);
  if (params?.from && params.from.trim()) query.set("from", params.from.trim());
  if (params?.to && params.to.trim()) query.set("to", params.to.trim());
  query.set("format", "json");

  const endpoint = `/reports/counters?${query.toString()}`;
  const res = await request<{ items: CounterReportItem[] }>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data.items;
}

export async function downloadCounterReportsExport(
  params: Omit<CounterReportParams, "format">,
  format: "csv" | "xlsx"
): Promise<void> {
  const query = new URLSearchParams();
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId);
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  query.set("format", format);

  return downloadAuthenticatedBlob(
    `/reports/counters?${query.toString()}`,
    `tickmein-counter-summary.${format}`,
    format === "csv"
      ? "text/csv, application/json"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json"
  );
}

export async function listOperatorReports(
  params?: OperatorReportParams
): Promise<OperatorReportItem[]> {
  const query = new URLSearchParams();
  if (params?.eventId && params.eventId !== "all") query.set("eventId", params.eventId);
  if (params?.from && params.from.trim()) query.set("from", params.from.trim());
  if (params?.to && params.to.trim()) query.set("to", params.to.trim());
  query.set("format", "json");

  const endpoint = `/reports/operators?${query.toString()}`;
  const res = await request<{ items: OperatorReportItem[] }>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data.items;
}

export async function downloadOperatorReportsExport(
  params: Omit<OperatorReportParams, "format">,
  format: "csv" | "xlsx"
): Promise<void> {
  const query = new URLSearchParams();
  if (params.eventId && params.eventId !== "all") query.set("eventId", params.eventId);
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  query.set("format", format);

  return downloadAuthenticatedBlob(
    `/reports/operators?${query.toString()}`,
    `tickmein-operator-summary.${format}`,
    format === "csv"
      ? "text/csv, application/json"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json"
  );
}

export async function listRecentActivity(limit = 25): Promise<RecentActivityReportItem[]> {
  const endpoint = `/reports/recent?limit=${limit}`;
  const res = await request<{ items: RecentActivityReportItem[] }>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data.items;
}

// ----------------------------------------------------
// Event-Scoped Bulk Email Campaign APIs
// ----------------------------------------------------

export async function getMailReadiness(eventId: string): Promise<MailReadinessResponse> {
  const res = await request<MailReadinessResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/readiness`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function listMailVariables(eventId: string): Promise<MailVariablesResponse> {
  const res = await request<MailVariablesResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/variables`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function previewMail(
  eventId: string,
  payload: MailPreviewInput
): Promise<MailPreviewResponse> {
  const res = await request<MailPreviewResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/preview`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function sendTestMail(
  eventId: string,
  payload: MailTestSendInput
): Promise<{ result: MailTestSendResponse; message: string }> {
  const res = await request<MailTestSendResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/test`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function createMailCampaign(
  eventId: string,
  payload: CreateMailCampaignInput
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

export async function updateMailCampaign(
  eventId: string,
  campaignId: string,
  payload: UpdateMailCampaignInput
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

export async function listMailCampaigns(
  eventId: string,
  params: ListMailCampaignsParams = {}
): Promise<ListMailCampaignsResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.status) query.set("status", params.status);

  const qs = query.toString();
  const base = `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns`;
  const res = await request<ListMailCampaignsResponse>(qs ? `${base}?${qs}` : base, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function getMailCampaign(
  eventId: string,
  campaignId: string
): Promise<MailCampaign> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function getMailCampaignProgress(
  eventId: string,
  campaignId: string
): Promise<MailCampaignProgressResponse> {
  const res = await request<MailCampaignProgressResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/progress`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function getMailCampaignRecipientDetail(
  eventId: string,
  campaignId: string,
  recipientId: string
): Promise<MailRecipientDetailResponse> {
  const res = await request<MailRecipientDetailResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/recipients/${encodeURIComponent(recipientId)}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
  return res.data;
}

export async function resolveMailCampaignRecipient(
  eventId: string,
  campaignId: string,
  recipientId: string,
  payload: ResolveUnknownRecipientInput
): Promise<{ result: ResolveUnknownRecipientResponse; message: string }> {
  const res = await request<ResolveUnknownRecipientResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/recipients/${encodeURIComponent(recipientId)}/resolve`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function listMailCampaignRecipients(
  eventId: string,
  campaignId: string,
  params: ListMailRecipientsParams = {}
): Promise<ListMailRecipientsResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.status) query.set("status", params.status);
  if (params.q && params.q.trim()) query.set("q", params.q.trim());

  const qs = query.toString();
  const base = `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/recipients`;
  const res = await request<ListMailRecipientsResponse>(qs ? `${base}?${qs}` : base, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function startMailCampaign(
  eventId: string,
  campaignId: string
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/start`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

export async function processMailCampaignBatch(
  eventId: string,
  campaignId: string,
  batchSize = 10
): Promise<{ result: ProcessMailBatchResponse; message: string }> {
  const res = await request<ProcessMailBatchResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/process`,
    {
      method: "POST",
      body: JSON.stringify({ batchSize }),
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function pauseMailCampaign(
  eventId: string,
  campaignId: string
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/pause`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

export async function resumeMailCampaign(
  eventId: string,
  campaignId: string
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/resume`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

export async function retryMailCampaign(
  eventId: string,
  campaignId: string,
  payload: RetryMailCampaignInput = {}
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/retry`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

export async function reconcileMailCampaign(
  eventId: string,
  campaignId: string
): Promise<{ result: ReconcileMailCampaignResponse; message: string }> {
  const res = await request<ReconcileMailCampaignResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/reconcile`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function dispatchMailOutbox(
  eventId: string,
  payload: OutboxDispatchInput = {}
): Promise<{ result: OutboxDispatchResponse; message: string }> {
  const res = await request<OutboxDispatchResponse>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/outbox/dispatch`,
    {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    }
  );
  return { result: res.data, message: res.message };
}

export async function cancelMailCampaign(
  eventId: string,
  campaignId: string
): Promise<{ campaign: MailCampaign; message: string }> {
  const res = await request<MailCampaign>(
    `/admin/events/${encodeURIComponent(eventId)}/mail/campaigns/${encodeURIComponent(campaignId)}/cancel`,
    {
      method: "POST",
      requiresAuth: true,
    }
  );
  return { campaign: res.data, message: res.message };
}

