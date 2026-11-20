import { getStoredToken, isTokenExpired, notifyUnauthorized } from "./auth";
import { downloadCSV, downloadXLSX } from "./export";
import { fmtTime } from "./format";
import type {
  AdminUser,
  ApiAttendee,
  ApiCounter,
  ApiEvent,
  ApiModerator,
  ApiResponse,
  AttendeeActivityResponse,
  AttendeeDetailResponse,
  CheckInEntryItem,
  CounterActivityResponse,
  CreateAttendeeInput,
  CreateCounterInput,
  CreateEventInput,
  CreateModeratorInput,
  ImportConfirmResponse,
  ImportPreviewResponse,
  ListAttendeesParams,
  ListAttendeesResponse,
  ListCheckInEntriesParams,
  ListCheckInEntriesResponse,
  ListCountersParams,
  ListCountersResponse,
  ListScanAttemptsParams,
  ListScanAttemptsResponse,
  LoginResponseData,
  ScanAttemptItem,
  UpdateAttendeeInput,
  UpdateCounterInput,
  UpdateEventInput,
  UpdateModeratorInput,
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
} from "./types";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  retryAfter?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
    retryAfter?: number
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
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
      else if (status === 403) message = "Access denied. Administrator privileges required.";
      else if (status === 404) message = "Resource not found.";
      else if (status === 409) message = "Resource already exists.";
      else if (status === 422) message = "Validation failed. Please check the entered data.";
      else message = `Request failed with status ${status}`;
    }

    // Handle token expiry / invalidation
    if (requiresAuth && status === 401) {
      notifyUnauthorized();
    }

    throw new ApiError(message, status, errorCode, details, retryAfter);
  }

  if (!json) {
    return { data: {} as T, message: "Success" };
  }

  const payload = json.data !== undefined ? json.data : json;
  return { data: payload as T, message: json.message || "Success" };
}

// ----------------------------------------------------
// Admin & Moderator Authentication APIs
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
  return res.data;
}

export async function getAdminProfile(): Promise<AdminUser> {
  const res = await request<AdminUser>("/auth/admin/me", {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

// ----------------------------------------------------
// Moderator Management APIs
// ----------------------------------------------------

export async function listModerators(): Promise<ApiModerator[]> {
  const res = await request<ApiModerator[]>("/admin/moderators", {
    method: "GET",
    requiresAuth: true,
  });
  return res.data || [];
}

export async function createModerator(payload: CreateModeratorInput): Promise<ApiModerator> {
  const identifier = (payload.email || payload.loginId || "").trim();
  const body: Record<string, string> = {
    password: payload.password,
  };
  if (payload.email) body.email = payload.email.trim();
  if (payload.loginId) body.loginId = payload.loginId.trim();
  if (!body.email && identifier) body.email = identifier;
  if (!body.loginId && identifier) body.loginId = identifier;

  const res = await request<ApiModerator>("/admin/moderators", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return res.data;
}

export async function updateModerator(
  id: string,
  payload: UpdateModeratorInput
): Promise<ApiModerator> {
  const body: Record<string, string> = {};
  const identifier = (payload.email || payload.loginId || "").trim();
  if (payload.email !== undefined && payload.email.trim()) {
    body.email = payload.email.trim();
  }
  if (payload.loginId !== undefined && payload.loginId.trim()) {
    body.loginId = payload.loginId.trim();
  }
  if (identifier && !body.email) body.email = identifier;
  if (identifier && !body.loginId) body.loginId = identifier;

  if (payload.password !== undefined && payload.password) {
    body.password = payload.password;
  }

  const res = await request<ApiModerator>(`/admin/moderators/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return res.data;
}

export async function deleteModerator(id: string): Promise<boolean> {
  const res = await request<{ deleted: boolean }>(`/admin/moderators/${encodeURIComponent(id)}`, {
    method: "DELETE",
    requiresAuth: true,
  });
  return res.data?.deleted ?? true;
}

// ----------------------------------------------------
// Event Management APIs
// ----------------------------------------------------

export async function getEvent(): Promise<ApiEvent> {
  const res = await request<ApiEvent>("/admin/event", {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function createEvent(payload: CreateEventInput): Promise<{ event: ApiEvent; message: string }> {
  const body: Record<string, string> = {
    eventName: payload.eventName.trim(),
    day1Date: payload.day1Date,
    day2Date: payload.day2Date,
  };
  if (payload.timezone && payload.timezone.trim()) {
    body.timezone = payload.timezone.trim();
  }

  const res = await request<ApiEvent>("/admin/event", {
    method: "POST",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { event: res.data, message: res.message };
}

export async function updateEvent(payload: UpdateEventInput): Promise<{ event: ApiEvent; message: string }> {
  const body: Record<string, string> = {};
  if (payload.eventName !== undefined && payload.eventName.trim()) {
    body.eventName = payload.eventName.trim();
  }
  if (payload.day1Date !== undefined) {
    body.day1Date = payload.day1Date;
  }
  if (payload.day2Date !== undefined) {
    body.day2Date = payload.day2Date;
  }
  if (payload.timezone !== undefined && payload.timezone.trim()) {
    body.timezone = payload.timezone.trim();
  }

  const res = await request<ApiEvent>("/admin/event", {
    method: "PUT",
    body: JSON.stringify(body),
    requiresAuth: true,
  });
  return { event: res.data, message: res.message };
}

export async function setEventStatus(status: EventStatus): Promise<{ event: ApiEvent; message: string }> {
  const res = await request<ApiEvent>("/admin/event/status", {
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
    deviceId: payload.deviceId.trim(),
    loginId: payload.loginId.trim(),
    password: payload.password,
    assignedOperator: payload.assignedOperator.trim(),
  };
  if (payload.assignedEventDays && payload.assignedEventDays.length > 0) {
    body.assignedEventDays = payload.assignedEventDays;
  }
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
  if (payload.deviceId !== undefined && payload.deviceId.trim()) {
    body.deviceId = payload.deviceId.trim();
  }
  if (payload.loginId !== undefined && payload.loginId.trim()) {
    body.loginId = payload.loginId.trim();
  }
  if (payload.assignedOperator !== undefined && payload.assignedOperator.trim()) {
    body.assignedOperator = payload.assignedOperator.trim();
  }
  if (payload.assignedEventDays !== undefined && payload.assignedEventDays.length > 0) {
    body.assignedEventDays = payload.assignedEventDays;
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

export async function downloadAttendeeExcelExport(): Promise<void> {
  const token = getStoredToken();
  if (!token || isTokenExpired()) {
    notifyUnauthorized();
    throw new ApiError("Session expired or missing authentication token", 401, "TOKEN_EXPIRED");
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/admin/export/attendees`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream",
      },
    });
  } catch (err: unknown) {
    throw new ApiError(
      "Unable to connect to the server for export. Please check your network connection.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (!res.ok) {
    let errorMsg = `Export failed with status ${res.status}`;
    try {
      const json = await res.json();
      if (json.message) errorMsg = json.message;
    } catch {}
    if (res.status === 401) notifyUnauthorized();
    throw new ApiError(errorMsg, res.status);
  }

  const blob = await res.blob();
  let filename = "attendees.xlsx";
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match && match[1]) {
      filename = match[1];
    }
  }

  if (typeof window !== "undefined") {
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

// ----------------------------------------------------
// All Check-in History / Scan Records APIs
// ----------------------------------------------------

export async function listCheckInEntries(
  params: ListCheckInEntriesParams = {}
): Promise<ListCheckInEntriesResponse> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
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
    "Event Day",
    "Counter ID",
    "Device ID",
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
    "Event Day":
      item.eventDay === "DAY_1"
        ? "Day 1"
        : item.eventDay === "DAY_2"
        ? "Day 2"
        : item.eventDay || "—",
    "Counter ID": item.counterId || "—",
    "Device ID": item.deviceId || "—",
    "Operator": item.operator || "—",
    "Contact Number": item.contactNo || "—",
    "Email Address": item.email || "—",
    "Entry ID": item.entryId || "—",
  }));

  const filename = `kratu-checkin-entries.${format}`;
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
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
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
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
  if (params.counterId && params.counterId !== "all") query.set("counterId", params.counterId.trim());
  if (params.operator && params.operator.trim()) query.set("operator", params.operator.trim());
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", format);

  const token = getStoredToken();
  if (!token || isTokenExpired()) {
    notifyUnauthorized();
    throw new ApiError("Session expired", 401, "TOKEN_EXPIRED");
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/reports/attempts?${query.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:
          format === "csv"
            ? "text/csv, application/json"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
      },
    });
  } catch (err: unknown) {
    throw new ApiError(
      "Unable to connect to the server for export. Please check your network connection.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (!res.ok) {
    let errorMsg = `Export failed with status ${res.status}`;
    try {
      const json = await res.json();
      if (json.message) errorMsg = json.message;
    } catch {}
    if (res.status === 401) notifyUnauthorized();
    throw new ApiError(errorMsg, res.status);
  }

  const blob = await res.blob();
  const prefix =
    params.result === "REJECTED"
      ? "kratu-failed-scans"
      : params.result === "ACCEPTED"
      ? "kratu-accepted-scans"
      : "kratu-scan-attempts";
  let filename = `${prefix}.${format}`;
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match && match[1]) {
      filename = match[1];
    }
  }

  if (typeof window !== "undefined") {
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

// ----------------------------------------------------
// Event Reports APIs
// ----------------------------------------------------

export async function getReportSummary(eventDay?: string): Promise<ReportSummaryData> {
  const query = new URLSearchParams();
  if (eventDay && eventDay !== "all") query.set("eventDay", eventDay);
  const qStr = query.toString();
  const endpoint = `/reports/summary${qStr ? `?${qStr}` : ""}`;
  const res = await request<ReportSummaryData>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data;
}

export async function getReportDay(day: "DAY_1" | "DAY_2"): Promise<ReportSummaryData> {
  const endpoint = `/reports/day/${day}`;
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
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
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
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
  if (params.orderId && params.orderId.trim()) query.set("orderId", params.orderId.trim());
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  query.set("format", format);

  const token = getStoredToken();
  if (!token || isTokenExpired()) {
    notifyUnauthorized();
    throw new ApiError("Session expired", 401, "TOKEN_EXPIRED");
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/reports/consolidated?${query.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:
          format === "csv"
            ? "text/csv, application/json"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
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
    let errorMsg = `Export failed with status ${res.status}`;
    try {
      const json = await res.json();
      if (json.message) errorMsg = json.message;
    } catch {}
    if (res.status === 401) notifyUnauthorized();
    throw new ApiError(errorMsg, res.status);
  }

  const blob = await res.blob();
  let filename = `kratu-consolidated-attendees.${format}`;
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match && match[1]) filename = match[1];
  }

  if (typeof window !== "undefined") {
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

export async function listCounterReports(
  params?: CounterReportParams
): Promise<CounterReportItem[]> {
  const query = new URLSearchParams();
  if (params?.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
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
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  query.set("format", format);

  const token = getStoredToken();
  if (!token || isTokenExpired()) {
    notifyUnauthorized();
    throw new ApiError("Session expired", 401, "TOKEN_EXPIRED");
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/reports/counters?${query.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:
          format === "csv"
            ? "text/csv, application/json"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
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
    let errorMsg = `Export failed with status ${res.status}`;
    try {
      const json = await res.json();
      if (json.message) errorMsg = json.message;
    } catch {}
    if (res.status === 401) notifyUnauthorized();
    throw new ApiError(errorMsg, res.status);
  }

  const blob = await res.blob();
  let filename = `kratu-counter-summary.${format}`;
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match && match[1]) filename = match[1];
  }

  if (typeof window !== "undefined") {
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

export async function listOperatorReports(
  params?: OperatorReportParams
): Promise<OperatorReportItem[]> {
  const query = new URLSearchParams();
  if (params?.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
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
  if (params.eventDay && params.eventDay !== "all") query.set("eventDay", params.eventDay);
  if (params.from && params.from.trim()) query.set("from", params.from.trim());
  if (params.to && params.to.trim()) query.set("to", params.to.trim());
  query.set("format", format);

  const token = getStoredToken();
  if (!token || isTokenExpired()) {
    notifyUnauthorized();
    throw new ApiError("Session expired", 401, "TOKEN_EXPIRED");
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/reports/operators?${query.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept:
          format === "csv"
            ? "text/csv, application/json"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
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
    let errorMsg = `Export failed with status ${res.status}`;
    try {
      const json = await res.json();
      if (json.message) errorMsg = json.message;
    } catch {}
    if (res.status === 401) notifyUnauthorized();
    throw new ApiError(errorMsg, res.status);
  }

  const blob = await res.blob();
  let filename = `kratu-operator-summary.${format}`;
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match && match[1]) filename = match[1];
  }

  if (typeof window !== "undefined") {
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

export async function listRecentActivity(limit = 25): Promise<RecentActivityReportItem[]> {
  const endpoint = `/reports/recent?limit=${limit}`;
  const res = await request<{ items: RecentActivityReportItem[] }>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
  return res.data.items;
}

