export type EventStatus = "ACTIVE" | "INACTIVE";
export type EventDay = 1 | 2;
export type AssignedEventDay = "DAY_1" | "DAY_2";
export type MealPreference = "VEG" | "NON_VEG";

export interface ApiEvent {
  id: string;
  eventName: string;
  day1Date: string; // YYYY-MM-DD
  day2Date: string; // YYYY-MM-DD
  timezone: string;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  id?: string;
  email?: string;
  loginId?: string;
  role?: "admin" | "moderator" | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginResponseData {
  token: string;
  tokenType: string;
  expiresAt: string;
  admin?: AdminUser;
  moderator?: {
    id: string;
    loginId?: string;
    email?: string;
    role: string;
  };
}

export interface ApiModerator {
  id: string;
  loginId?: string;
  email?: string;
  role: "moderator" | string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateModeratorInput {
  loginId?: string;
  email?: string;
  password: string;
}

export interface UpdateModeratorInput {
  loginId?: string;
  email?: string;
  password?: string;
}

export interface CreateEventInput {
  eventName: string;
  day1Date: string;
  day2Date: string;
  timezone?: string;
}

export interface UpdateEventInput {
  eventName?: string;
  day1Date?: string;
  day2Date?: string;
  timezone?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  error?: {
    code: string;
    details?: unknown;
  };
}

// ----------------------------------------------------
// Counter Types
// ----------------------------------------------------

export interface ApiCounter {
  id: string; // UUID
  counterId: string;
  deviceId: string;
  loginId: string;
  assignedOperator: string;
  isEnabled: boolean;
  liveStatus: "ACTIVE" | "INACTIVE";
  assignedEventDays: AssignedEventDay[];
  allowMultipleSessions: boolean;
  createdAt: string;
  updatedAt: string;
  activeSessions?: number;
  totalEntries?: number;
  lastLoginAt?: string | null;
  lastLogoutAt?: string | null;
  lastActivityAt?: string | null;
}

export interface CounterSummary {
  active: number;
  inactive: number;
  enabled: number;
  disabled: number;
}

export interface CounterPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListCountersResponse {
  items: ApiCounter[];
  pagination: CounterPagination;
  summary: CounterSummary;
}

export interface ListCountersParams {
  page?: number;
  pageSize?: number;
  q?: string;
  isEnabled?: string;
  liveStatus?: string;
  sortBy?: "counterId" | "deviceId" | "assignedOperator" | "createdAt";
  sortOrder?: "asc" | "desc";
}

export interface CreateCounterInput {
  counterId: string;
  deviceId: string;
  loginId: string;
  password: string;
  assignedOperator: string;
  assignedEventDays?: AssignedEventDay[];
  isEnabled?: boolean;
  allowMultipleSessions?: boolean;
}

export interface UpdateCounterInput {
  counterId?: string;
  deviceId?: string;
  loginId?: string;
  assignedOperator?: string;
  assignedEventDays?: AssignedEventDay[];
  allowMultipleSessions?: boolean;
}

export interface CounterSessionItem {
  id: string;
  status: string;
  deviceId: string;
  operator: string;
  loginIp?: string;
  loginAt: string;
  lastActivityAt?: string | null;
  expiresAt?: string;
  logoutAt?: string | null;
  endReason?: string | null;
}

export interface CounterEntryItem {
  id: string;
  attendeeId?: string;
  eventDay: string;
  orderId?: string;
  attendeeName?: string;
  counterId: string;
  deviceId: string;
  operator: string;
  scannedAt: string;
}

export interface CounterAttemptItem {
  id: string;
  status: string;
  accepted: boolean;
  rejectionReason?: string | null;
  submittedOrderId?: string;
  attendeeId?: string;
  eventDay: string;
  eventStatusAtAttempt?: string;
  counterId: string;
  deviceId: string;
  operator: string;
  entryId?: string;
  attemptedAt: string;
}

export interface CounterActivityResponse {
  counter: ApiCounter;
  sessions?: {
    items: CounterSessionItem[];
    pagination: CounterPagination;
  };
  entries?: {
    items: CounterEntryItem[];
    pagination: CounterPagination;
  };
  attempts?: {
    items: CounterAttemptItem[];
    pagination: CounterPagination;
  };
}

// ----------------------------------------------------
// Attendee Types
// ----------------------------------------------------

export interface ApiAttendee {
  id: string; // UUID
  orderId: string;
  name: string;
  company?: string | null;
  contactNo?: string | null;
  registrationType?: string | null;
  email?: string | null;
  mealPreference?: MealPreference | string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendeeEntryStats {
  totalEntries: number;
  day1Entries: number;
  day2Entries: number;
  firstEntryAt?: string | null;
  lastEntryAt?: string | null;
}

export interface AttendeeRecentEntry {
  id: string;
  attendeeId: string;
  eventDay: string;
  orderId: string;
  attendeeName: string;
  counterId: string;
  deviceId: string;
  operator: string;
  scannedAt: string;
}

export interface AttendeeDetailResponse extends ApiAttendee {
  entryStats?: AttendeeEntryStats;
  recentEntries?: AttendeeRecentEntry[];
}

export interface AttendeeActivityRejectedAttempt {
  id: string;
  status: string;
  accepted: boolean;
  rejectionReason?: string | null;
  submittedOrderId: string;
  attendeeId?: string | null;
  eventDay?: string | null;
  eventStatusAtAttempt?: string | null;
  counterId: string;
  deviceId: string;
  operator: string;
  entryId?: string | null;
  attemptedAt: string;
}

export interface AttendeeActivityResponse {
  attendee: ApiAttendee;
  entries: {
    items: AttendeeRecentEntry[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  };
  rejectedAttempts: AttendeeActivityRejectedAttempt[];
}

export interface ListAttendeesParams {
  page?: number;
  pageSize?: number;
  q?: string;
  orderId?: string;
  name?: string;
  contactNo?: string;
  registrationType?: string;
  sortBy?: "orderId" | "name" | "company" | "registrationType" | "createdAt";
  sortOrder?: "asc" | "desc";
}

export interface ListAttendeesResponse {
  items: ApiAttendee[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateAttendeeInput {
  orderId: string;
  name: string;
  company?: string | null;
  contactNo?: string | null;
  registrationType?: string | null;
  email?: string | null;
  mealPreference?: MealPreference | string | null;
}

export interface UpdateAttendeeInput {
  orderId?: string;
  name?: string;
  company?: string | null;
  contactNo?: string | null;
  registrationType?: string | null;
  email?: string | null;
  mealPreference?: MealPreference | string | null;
}

export interface ImportPreviewRow {
  rowNumber?: number;
  orderId: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  company?: string | null;
  contactNo?: string | null;
  registrationType?: string | null;
  email?: string | null;
  mealPreference?: string | null;
  errors?: string[];
}

export interface ImportPreviewInvalidRow {
  rowNumber: number;
  orderId?: string;
  errors: string[] | string;
}

export interface ImportPreviewExistingRow {
  rowNumber: number;
  orderId: string;
  name?: string;
}

export interface ImportPreviewResponse {
  importId: string;
  fileName: string;
  expiresAt: string;
  totalRows: number;
  validCount: number;
  existingCount: number;
  invalidCount: number;
  invalidRows: ImportPreviewInvalidRow[];
  existingRows: ImportPreviewExistingRow[];
  validRows: ImportPreviewRow[];
  validRowsTruncated: boolean;
}

export interface ImportConfirmResponse {
  totalRows: number;
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
  skippedRows: unknown[];
  alreadyConfirmed: boolean;
}

// ----------------------------------------------------
// All Check-in History / Scan Records Types
// ----------------------------------------------------

export interface CheckInEntryItem {
  entryId: string;
  orderId: string;
  attendeeName: string;
  company?: string | null;
  registrationType?: string | null;
  mealPreference?: string | null;
  result?: string | null;
  status?: string | null;
  contactNo?: string | null;
  email?: string | null;
  eventDay: "DAY_1" | "DAY_2" | string;
  counterId: string;
  deviceId: string;
  operator: string;
  scannedAt: string;
}

export interface ListCheckInEntriesParams {
  page?: number;
  pageSize?: number;
  eventDay?: "DAY_1" | "DAY_2" | string;
  counterId?: string;
  operator?: string;
  orderId?: string;
  from?: string;
  to?: string;
  sortBy?: "scannedAt" | "orderId" | "name" | "eventDay" | "counterId" | "operator";
  sortOrder?: "asc" | "desc";
  format?: "json" | "csv" | "xlsx";
}

export interface ListCheckInEntriesResponse {
  items: CheckInEntryItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// ----------------------------------------------------
// All Scan Attempts (Accepted + Rejected) Types
// ----------------------------------------------------

export type ScanAttemptResult = "ACCEPTED" | "REJECTED";

export interface ScanAttemptItem {
  attemptId: string;
  attemptedAt: string;
  submittedOrderId: string;
  result: ScanAttemptResult;
  status: string; // e.g. INVALID_CODE, EVENT_INACTIVE, COUNTER_INACTIVE, RATE_LIMITED, DUPLICATE, etc.
  rejectionReason?: string | null;
  eventStatusAtAttempt?: string | null;
  eventDay?: "DAY_1" | "DAY_2" | string | null;
  counterId: string;
  deviceId: string;
  operator: string;
  attendeeName?: string | null;
  entryId?: string | null;
}

export interface ListScanAttemptsParams {
  page?: number;
  pageSize?: number;
  result?: "ACCEPTED" | "REJECTED";
  status?: string;
  eventDay?: "DAY_1" | "DAY_2" | string;
  counterId?: string;
  operator?: string;
  orderId?: string;
  from?: string;
  to?: string;
  sortBy?: "attemptedAt" | "status" | "orderId" | "counterId";
  sortOrder?: "asc" | "desc";
  format?: "json" | "csv" | "xlsx";
}

export interface ListScanAttemptsResponse {
  items: ScanAttemptItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// ----------------------------------------------------
// Report Types (Summary, Consolidated, Counters, Operators, Recent)
// ----------------------------------------------------

export interface ReportSummaryEvent {
  id: string;
  eventName: string;
  day1Date: string;
  day2Date: string;
  timezone: string;
  status: "ACTIVE" | "INACTIVE" | string;
  createdAt: string;
  updatedAt: string;
}

export interface ReportSummaryCountersWise {
  id: string;
  counterId: string;
  deviceId: string;
  operator: string;
  isEnabled: boolean;
  liveStatus: "ACTIVE" | "INACTIVE" | string;
  entries: number;
  day1Entries: number;
  day2Entries: number;
  uniqueAttendees: number;
  rejectedAttempts: number;
  lastEntryAt?: string | null;
}

export interface ReportSummaryData {
  event: ReportSummaryEvent;
  filter: {
    eventDay?: "DAY_1" | "DAY_2" | string | null;
  };
  attendees: {
    totalRegistered: number;
  };
  entries: {
    total: number;
    day1: number;
    day2: number;
    uniqueAttendees: number;
  };
  attempts: {
    total: number;
    accepted: number;
    rejected: number;
    byStatus: Record<string, number>;
  };
  counters: {
    total: number;
    active: number;
    inactive: number;
    enabled: number;
    disabled: number;
  };
  counterWise: ReportSummaryCountersWise[];
  recentActivity: ReportRecentActivityItem[];
  recentInvalidAttempts: ReportRecentInvalidAttemptItem[];
}

export interface ReportRecentActivityItem {
  id: string;
  attendeeId?: string | null;
  eventDay?: string | null;
  orderId: string;
  attendeeName: string;
  counterId: string;
  deviceId: string;
  operator: string;
  scannedAt: string;
}

export interface ReportRecentInvalidAttemptItem {
  id: string;
  submittedOrderId: string;
  attendeeName?: string | null;
  eventDay?: string | null;
  status: string;
  rejectionReason?: string | null;
  counterId: string;
  deviceId: string;
  operator: string;
  attemptedAt: string;
}

export interface ConsolidatedAttendeeItem {
  orderId: string;
  name: string;
  company?: string | null;
  registrationType?: string | null;
  mealPreference?: string | null;
  contactNo?: string | null;
  email?: string | null;
  day1Entries: number;
  day2Entries: number;
  totalEntries: number;
  firstEntryAt?: string | null;
  lastEntryAt?: string | null;
}

export interface ListConsolidatedParams {
  page?: number;
  pageSize?: number;
  eventDay?: "DAY_1" | "DAY_2" | string;
  orderId?: string;
  from?: string;
  to?: string;
  sortBy?: "orderId" | "name" | "totalEntries" | "lastEntryAt";
  sortOrder?: "asc" | "desc";
  format?: "json" | "csv" | "xlsx";
}

export interface ListConsolidatedResponse {
  items: ConsolidatedAttendeeItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface CounterReportItem {
  id: string;
  counterId: string;
  deviceId: string;
  operator: string;
  isEnabled: boolean;
  liveStatus: "ACTIVE" | "INACTIVE" | string;
  entries: number;
  day1Entries: number;
  day2Entries: number;
  uniqueAttendees: number;
  rejectedAttempts: number;
  lastEntryAt?: string | null;
}

export interface CounterReportParams {
  eventDay?: "DAY_1" | "DAY_2" | string;
  from?: string;
  to?: string;
  format?: "json" | "csv" | "xlsx";
}

export interface OperatorReportItem {
  operator: string;
  entries: number;
  day1Entries: number;
  day2Entries: number;
  uniqueAttendees: number;
  countersUsed: number;
  firstEntryAt?: string | null;
  lastEntryAt?: string | null;
}

export interface OperatorReportParams {
  eventDay?: "DAY_1" | "DAY_2" | string;
  from?: string;
  to?: string;
  format?: "json" | "csv" | "xlsx";
}

export interface RecentActivityReportItem {
  id: string;
  attemptedAt: string;
  status: string;
  submittedOrderId: string;
  rejectionReason?: string | null;
  eventDay?: string | null;
  counterIdentifierSnapshot?: string | null;
  deviceIdSnapshot?: string | null;
  operatorNameSnapshot?: string | null;
}

// Backward compatible Counter model
export interface Counter {
  id: string;
  deviceId: string;
  loginId: string;
  password?: string;
  operator: string;
  status: "Active" | "Inactive";
  lastActive: string;
  days: EventDay[];
  uuid?: string;
  counterId?: string;
  assignedOperator?: string;
  isEnabled?: boolean;
  liveStatus?: "ACTIVE" | "INACTIVE";
  assignedEventDays?: AssignedEventDay[];
  allowMultipleSessions?: boolean;
  activeSessions?: number;
}

export interface Attendee { id: string; name: string; email: string; barcode: string; status: "Present" | "Absent"; }
export interface AttendeeWithStats extends Attendee { entryCount: number; lastEntry: string | null; }
export interface Operator { id: string; name: string; }
export interface Entry {
  id: string; attendeeId: string | null; attendeeName: string | null; barcode: string; day: EventDay;
  counterId: string; operator: string; timestamp: string; status: "Accepted" | "Invalid"; reason?: string;
}
export interface EventSettings {
  name: string;
  start: string;
  end: string;
  timezone: string;
  barcode: string;
  status: EventStatus;
}
