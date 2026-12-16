export type EventStatus = "ACTIVE" | "INACTIVE";
export type MealPreference = "VEG" | "NON_VEG";

export interface ApiEvent {
  id: string;
  eventName: string;
  eventDate: string; // YYYY-MM-DD
  timezone: string;
  status: EventStatus;
  codeFormat?: CodeFormat;
  createdAt: string;
  updatedAt: string;
  day1Date?: string;
  day2Date?: string;
}

export interface ApiPermission {
  id: string;
  section: string;
  action: string;
  label: string;
  description?: string | null;
}

export interface AdminRoleSummary {
  id: string;
  name: string;
  description?: string | null;
  isSystem?: boolean;
  isSystemRole?: boolean;
  permissions?: Array<ApiPermission | string>;
}

export interface ApiRole {
  id: string;
  name: string;
  description?: string | null;
  isSystem?: boolean;
  isSystemRole?: boolean;
  permissions?: Array<ApiPermission | string>;
  permissionIds?: string[];
  userCount?: number;
  _count?: {
    users?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateRoleInput {
  name: string;
  description?: string | null;
  permissionIds?: string[];
}

export interface UpdateRoleInput {
  name?: string;
  description?: string | null;
  permissionIds?: string[];
}

export interface AdminUser {
  id?: string;
  email: string;
  isRootAdmin?: boolean;
  roleId?: string | null;
  role?: AdminRoleSummary | null;
  permissions?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginResponseData {
  token: string;
  tokenType: string;
  expiresAt: string;
  admin: AdminUser;
}

export interface ApiAdminUser {
  id: string;
  email: string;
  roleId?: string;
  role?: AdminRoleSummary | null;
  permissions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateAdminUserInput {
  email: string;
  password: string;
  roleId: string;
}

export interface UpdateAdminUserInput {
  email?: string;
  password?: string;
  roleId?: string;
}

export interface CreateEventInput {
  eventName: string;
  eventDate: string;
  timezone?: string;
}

export interface UpdateEventInput {
  eventName?: string;
  eventDate?: string;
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

export interface CounterEventSummary {
  id: string;
  eventName?: string;
  name?: string;
  eventDate?: string;
  status?: EventStatus;
  codeFormat?: CodeFormat;
}

export interface ApiCounter {
  id: string; // UUID
  counterId: string;
  deviceId: string;
  loginId: string;
  assignedOperator: string;
  eventId?: string | null;
  eventName?: string | null;
  event?: CounterEventSummary | null;
  isEnabled: boolean;
  liveStatus: "ACTIVE" | "INACTIVE";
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
  eventId: string;
  isEnabled?: boolean;
  allowMultipleSessions?: boolean;
}

export interface UpdateCounterInput {
  counterId?: string;
  deviceId?: string;
  loginId?: string;
  assignedOperator?: string;
  eventId?: string;
  allowMultipleSessions?: boolean;
}

export interface CounterSessionItem {
  id: string;
  status: string;
  deviceId: string;
  operator: string;
  eventId?: string | null;
  eventName?: string | null;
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
  eventId?: string;
  eventName?: string;
  orderId?: string;
  scanId?: string | null;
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
  submittedScanId?: string | null;
  scanId?: string | null;
  attendeeId?: string;
  eventId?: string | null;
  eventName?: string | null;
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
  day1Entries?: number;
  day2Entries?: number;
  firstEntryAt?: string | null;
  lastEntryAt?: string | null;
}

export interface AttendeeRecentEntry {
  id: string;
  attendeeId: string;
  eventId?: string;
  eventName?: string;
  orderId: string;
  scanId?: string | null;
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
  submittedScanId?: string | null;
  scanId?: string | null;
  attendeeId?: string | null;
  eventId?: string | null;
  eventName?: string | null;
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

export interface EventImportedRow {
  rowNumber?: number;
  id?: string;
  attendeeId?: string;
  orderId: string;
  scanId?: string;
  name?: string;
  [key: string]: unknown;
}

export interface ImportConfirmResponse {
  totalRows: number;
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
  skippedRows: unknown[];
  importedRows?: EventImportedRow[];
  alreadyConfirmed: boolean;
}

// ----------------------------------------------------
// Event-Scoped Attendee Config, Fields, Order IDs, Attendees, Audit & Import Types
// ----------------------------------------------------

export type OrderIdPreset =
  | "numeric"
  | "alphanumeric"
  | "prefix_sequential"
  | "random_alphanumeric"
  | "custom";

export type OrderIdMethod = "random" | "sequential";

export type CodeFormat = "BARCODE" | "QR";

export interface OrderIdConfig {
  preset: OrderIdPreset;
  method: OrderIdMethod;
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  specialCharacters: boolean;
  specialCharacterSet: string;
  prefix: string;
  separator: string;
}

export interface EventAttendeeConfig {
  id: string;
  orderIdConfig: OrderIdConfig;
  codeFormat: CodeFormat;
  attendeeSchemaVersion: number;
  orderIdExcelAliases: string[];
  nameExcelAliases: string[];
}

export interface UpdateEventAttendeeConfigInput {
  orderIdConfig?: OrderIdConfig;
  codeFormat?: CodeFormat;
  orderIdExcelAliases?: string[];
  nameExcelAliases?: string[];
}

export type AttendeeFieldDataType =
  | "STRING"
  | "NUMBER"
  | "EMAIL"
  | "DATE"
  | "BOOLEAN"
  | "SELECT"
  | "MULTI_SELECT";

export type AttendeeCustomValue = string | number | boolean | string[] | null;

export interface AttendeeFieldDefinition {
  id: string;
  eventId: string;
  fieldKey: string;
  fieldName: string;
  dataType: AttendeeFieldDataType;
  isRequired: boolean;
  excelAliases: string[];
  options?: string[] | null;
  defaultValue?: AttendeeCustomValue;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAttendeeFieldInput {
  fieldKey: string;
  fieldName: string;
  dataType: AttendeeFieldDataType;
  isRequired?: boolean;
  excelAliases?: string[];
  options?: string[];
  defaultValue?: AttendeeCustomValue;
  displayOrder?: number;
}

export interface UpdateAttendeeFieldInput {
  fieldName?: string;
  dataType?: AttendeeFieldDataType;
  isRequired?: boolean;
  excelAliases?: string[];
  options?: string[];
  defaultValue?: AttendeeCustomValue;
  displayOrder?: number;
}

export type OrderIdState = "RESERVED" | "ASSIGNED" | "VOID";

export interface GenerateOrderIdsResponse {
  eventId: string;
  orderIds: string[];
  state: OrderIdState;
}

export interface VoidOrderIdResponse {
  eventId?: string;
  orderId: string;
  state: OrderIdState;
}

export interface EventAttendee {
  id: string;
  eventId?: string;
  orderId: string;
  scanId?: string;
  name: string;
  customValues?: Record<string, AttendeeCustomValue>;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  // Optional fallback fields for older payloads if present
  company?: string | null;
  contactNo?: string | null;
  registrationType?: string | null;
  email?: string | null;
  mealPreference?: MealPreference | string | null;
}

export interface EventAttendeeDetailResponse extends EventAttendee {
  entryStats?: AttendeeEntryStats;
  recentEntries?: AttendeeRecentEntry[];
}

export interface EventAttendeeActivityResponse {
  attendee: EventAttendee;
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

export interface ListEventAttendeesParams {
  page?: number;
  pageSize?: number;
  q?: string;
  orderId?: string;
  scanId?: string;
  name?: string;
  contactNo?: string;
  registrationType?: string;
  includeArchived?: boolean;
  fieldFilters?: Record<string, string | number | boolean>;
  sortBy?: "orderId" | "name" | "company" | "registrationType" | "createdAt";
  sortField?: string;
  sortOrder?: "asc" | "desc";
}

export interface ListEventAttendeesResponse {
  items: EventAttendee[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateEventAttendeeInput {
  orderId?: string;
  name: string;
  customValues?: Record<string, AttendeeCustomValue>;
}

export interface UpdateEventAttendeeInput {
  orderId?: string;
  name?: string;
  customValues?: Record<string, AttendeeCustomValue>;
}

export interface RestoreEventAttendeeResponse {
  attendee: EventAttendee;
  restored: boolean;
}

export interface EventAuditItem {
  id: string;
  eventId: string;
  actorId?: string | null;
  actorIdentifier?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  createdAt: string;
}

export interface ListEventAuditParams {
  page?: number;
  pageSize?: number;
  action?: string;
  entityType?: string;
  entityId?: string;
}

export interface ListEventAuditResponse {
  items: EventAuditItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface EventImportPreviewRow {
  rowNumber?: number;
  orderId?: string | null;
  scanId?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  customValues?: Record<string, AttendeeCustomValue>;
  errors?: string[];
  [key: string]: unknown;
}

export interface EventImportPreviewExistingRow {
  rowNumber: number;
  orderId: string;
  name?: string;
  reason?: string;
  state?: string;
}

export interface EventImportPreviewResponse {
  importId: string;
  fileName: string;
  expiresAt: string;
  totalRows: number;
  validCount: number;
  existingCount: number;
  invalidCount: number;
  invalidRows: ImportPreviewInvalidRow[];
  existingRows: EventImportPreviewExistingRow[];
  validRows: EventImportPreviewRow[];
  validRowsTruncated: boolean;
  proposedMapping?: Record<string, string | null>;
  unmappedColumns?: string[];
}

export interface EventImportHistoryItem {
  id: string;
  importId?: string;
  eventId?: string;
  fileName: string;
  status: string;
  totalRows: number;
  validCount?: number;
  existingCount?: number;
  invalidCount?: number;
  importedCount?: number;
  imported?: number;
  skippedCount?: number;
  skipped?: number;
  failedCount?: number;
  failed?: number;
  actorId?: string | null;
  actorIdentifier?: string | null;
  expiresAt?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

// ----------------------------------------------------
// All Check-in History / Scan Records Types
// ----------------------------------------------------

export interface CheckInEntryItem {
  entryId: string;
  orderId: string;
  scanId?: string | null;
  attendeeName: string;
  company?: string | null;
  registrationType?: string | null;
  mealPreference?: string | null;
  result?: string | null;
  status?: string | null;
  contactNo?: string | null;
  email?: string | null;
  eventId?: string | null;
  eventName?: string | null;
  counterId: string;
  deviceId: string;
  operator: string;
  scannedAt: string;
}

export interface ListCheckInEntriesParams {
  page?: number;
  pageSize?: number;
  eventId?: string;
  counterId?: string;
  operator?: string;
  orderId?: string;
  from?: string;
  to?: string;
  sortBy?: "scannedAt" | "orderId" | "name" | "counterId" | "operator";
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
  submittedScanId?: string | null;
  scanId?: string | null;
  result: ScanAttemptResult;
  status: string; // e.g. INVALID_CODE, EVENT_INACTIVE, COUNTER_INACTIVE, RATE_LIMITED, DUPLICATE, etc.
  rejectionReason?: string | null;
  eventStatusAtAttempt?: string | null;
  eventId?: string | null;
  eventName?: string | null;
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
  eventId?: string;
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
  eventDate: string;
  timezone: string;
  status: "ACTIVE" | "INACTIVE" | string;
  createdAt: string;
  updatedAt: string;
  day1Date?: string;
  day2Date?: string;
}

export interface ReportSummaryCountersWise {
  id: string;
  counterId: string;
  deviceId: string;
  operator: string;
  isEnabled: boolean;
  liveStatus: "ACTIVE" | "INACTIVE" | string;
  entries: number;
  uniqueAttendees: number;
  rejectedAttempts: number;
  lastEntryAt?: string | null;
}

export interface ReportSummaryData {
  event: ReportSummaryEvent | null;
  filter?: {
    eventId?: string | null;
  };
  attendees: {
    totalRegistered: number;
  };
  entries: {
    total: number;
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
  eventId?: string | null;
  eventName?: string | null;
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
  eventId?: string | null;
  eventName?: string | null;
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
  totalEntries: number;
  firstEntryAt?: string | null;
  lastEntryAt?: string | null;
}

export interface ListConsolidatedParams {
  page?: number;
  pageSize?: number;
  eventId?: string;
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
  uniqueAttendees: number;
  rejectedAttempts: number;
  lastEntryAt?: string | null;
}

export interface CounterReportParams {
  eventId?: string;
  from?: string;
  to?: string;
  format?: "json" | "csv" | "xlsx";
}

export interface OperatorReportItem {
  operator: string;
  entries: number;
  uniqueAttendees: number;
  countersUsed: number;
  firstEntryAt?: string | null;
  lastEntryAt?: string | null;
}

export interface OperatorReportParams {
  eventId?: string;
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
  eventId?: string | null;
  eventName?: string | null;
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
  uuid?: string;
  counterId?: string;
  assignedOperator?: string;
  isEnabled?: boolean;
  liveStatus?: "ACTIVE" | "INACTIVE";
  allowMultipleSessions?: boolean;
  activeSessions?: number;
}

export interface Attendee { id: string; name: string; email: string; barcode: string; status: "Present" | "Absent"; }
export interface AttendeeWithStats extends Attendee { entryCount: number; lastEntry: string | null; }
export interface Operator { id: string; name: string; }
export interface Entry {
  id: string; attendeeId: string | null; attendeeName: string | null; barcode: string;
  counterId: string; operator: string; timestamp: string; status: "Accepted" | "Invalid"; reason?: string;
}
export interface EventSettings {
  name: string;
  eventDate: string;
  timezone: string;
  barcode: string;
  status: EventStatus;
}

// ----------------------------------------------------
// Bulk Email Campaign Types
// ----------------------------------------------------

export type MailCampaignStatus =
  | "DRAFT"
  | "READY"
  | "SENDING"
  | "PAUSED"
  | "PAUSED_DAILY_LIMIT"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type MailRecipientStatus =
  | "PENDING"
  | "PROCESSING"
  | "SENT"
  | "FAILED"
  | "SKIPPED"
  | "UNKNOWN";

export type MailFailureType =
  | "TEMPORARY"
  | "PERMANENT"
  | "AUTHENTICATION"
  | "UNKNOWN";

export interface MailQuotaStatus {
  quotaDate: string;
  timezone: string;
  dailyLimit: number;
  acceptedToday: number;
  campaignAcceptedToday?: number;
  testAcceptedToday?: number;
  reservedToday: number;
  unknownToday: number;
  usedToday: number;
  remainingToday: number;
  rateLimitPerMinute: number;
  rateLimitUsedInWindow?: number;
  rateLimitRemainingInWindow?: number;
  nextResetAt: string;
}

export interface MailAudienceSample {
  attendeeId: string;
  orderId: string;
  name: string;
  email: string | null;
  reason: string;
}

export interface MailAudienceSummary {
  hasEmailField: boolean;
  totalSelected: number;
  validCount: number;
  missingEmailCount: number;
  invalidEmailCount: number;
  duplicateEmailCount: number;
  eligibleCount: number;
  excludedCount: number;
  samples?: {
    missing?: MailAudienceSample[];
    invalid?: MailAudienceSample[];
    duplicate?: MailAudienceSample[];
  };
}

export interface MailReadinessResponse {
  canSend: boolean;
  smtpConfigured: boolean;
  blockingCode: string | null;
  blockingMessage: string | null;
  summary: MailAudienceSummary;
  quota: MailQuotaStatus;
}

export interface MailTemplateVariable {
  key: string;
  token: string;
  label: string;
  source: "standard" | "custom" | string;
  dataType: string;
  sampleValue: string;
}

export interface MailVariablesResponse {
  eventId: string;
  codeFormat: CodeFormat;
  variables: MailTemplateVariable[];
}

export interface MailPreviewInput {
  subject: string;
  htmlBody: string;
  textBody?: string;
  codeFormat?: CodeFormat;
  attendeeId?: string;
}

export interface MailPreviewResponse {
  subject: string;
  html: string;
  text: string;
  codeFormat: CodeFormat;
  attachmentFilename: string;
  codePreviewDataUri: string;
  sampleAttendee?: {
    id: string;
    orderId: string;
    scanId?: string;
    name: string;
  };
}

export interface MailTestSendInput {
  toEmail: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  codeFormat?: CodeFormat;
  attendeeId?: string;
}

export interface MailTestSendResponse {
  sent: boolean;
  messageId?: string;
  codeFormat: CodeFormat;
  attachmentFilename: string;
  quota?: MailQuotaStatus;
}

export type MailAudienceSpec =
  | { mode: "ALL" }
  | { mode: "SELECTED"; attendeeIds: string[] }
  | {
      mode: "FILTER";
      q?: string;
      fieldFilters?: Record<string, string | number | boolean>;
    };

export interface CreateMailCampaignInput {
  name: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  codeFormat?: CodeFormat;
  audience: MailAudienceSpec;
  confirmExcludeInvalid?: boolean;
  saveAsDraft?: boolean;
}

export interface UpdateMailCampaignInput {
  name?: string;
  subject?: string;
  htmlBody?: string;
  textBody?: string | null;
  codeFormat?: CodeFormat;
  audience?: MailAudienceSpec;
  saveAsDraft?: boolean;
  confirmExcludeInvalid?: boolean;
}

export interface MailCampaign {
  id: string;
  eventId: string;
  name: string;
  subject: string;
  htmlBody?: string;
  textBody?: string | null;
  codeFormat: CodeFormat;
  audience?: MailAudienceSpec | null;
  status: MailCampaignStatus;
  totalSelected?: number;
  totalEligible?: number;
  totalPending: number;
  totalAccepted: number;
  totalFailed: number;
  totalUnknown: number;
  totalSkipped: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string | null;
  lastProcessedAt?: string | null;
  completedAt?: string | null;
  pausedAt?: string | null;
  cancelledAt?: string | null;
  failedAt?: string | null;
  pauseReason?: string | null;
  stoppedReason?: string | null;
  quota?: MailQuotaStatus;
}

export interface MailCampaignProgressCounts {
  totalRecipients: number;
  pending: number;
  processing: number;
  acceptedBySmtp: number;
  failed: number;
  skipped: number;
  unknown: number;
}

export interface MailCampaignProgressTimestamps {
  createdAt?: string | null;
  startedAt?: string | null;
  pausedAt?: string | null;
  lastProcessedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  failedAt?: string | null;
}

export interface MailOutboxHealth {
  pending: number;
  failed: number;
  dispatched?: number;
}

export interface MailCampaignProgressResponse {
  id?: string;
  campaignId?: string;
  eventId?: string;
  name?: string;
  status: MailCampaignStatus;
  pauseReason?: string | null;
  stoppedReason?: string | null;
  counts: MailCampaignProgressCounts;
  quota: MailQuotaStatus;
  timestamps: MailCampaignProgressTimestamps;
  outbox?: MailOutboxHealth;
}

export interface RetryMailCampaignInput {
  includePermanent?: boolean;
  recipientIds?: string[];
  autoStart?: boolean;
}

export interface MailRecipientAttemptItem {
  id?: string;
  attemptNumber?: number;
  status?: string;
  outcome?: string;
  failureType?: MailFailureType | string | null;
  errorMessage?: string | null;
  errorCode?: string | null;
  smtpResponse?: string | null;
  providerMessageId?: string | null;
  attemptedAt?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
}

export interface MailQuotaReservationItem {
  id: string;
  quotaDate?: string | null;
  status: string;
  kind?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  releasedAt?: string | null;
  consumedAt?: string | null;
}

export interface MailRecipientDetailResponse {
  recipient: MailRecipientItem & {
    resolutionNote?: string | null;
    resolvedAt?: string | null;
    resolvedBy?: string | null;
    createdAt?: string | null;
    updatedAt?: string | null;
  };
  attemptHistory?: MailRecipientAttemptItem[];
  attempts?: MailRecipientAttemptItem[];
  quotaReservations?: MailQuotaReservationItem[];
  reservations?: MailQuotaReservationItem[];
}

export type ResolveUnknownRecipientInput =
  | {
      resolution: "MARK_SENT";
      providerMessageId?: string;
      note?: string;
    }
  | {
      resolution: "MARK_FAILED";
      releaseQuota: boolean;
      note?: string;
    }
  | {
      resolution: "MARK_SKIPPED";
      releaseQuota: boolean;
      note?: string;
    }
  | {
      resolution: "REQUEUE";
      confirmNotSent: true;
      autoStart?: boolean;
      note?: string;
    };

export interface ResolveUnknownRecipientResponse {
  recipient: MailRecipientItem;
  campaign?: MailCampaign;
  quota?: MailQuotaStatus;
}

export interface OutboxDispatchInput {
  includeFailed?: boolean;
  limit?: number;
}

export interface OutboxDispatchResponse {
  dispatched?: number;
  processed?: number;
  failed?: number;
  pending?: number;
  [key: string]: unknown;
}

export interface ReconcileMailCampaignResponse {
  campaign?: MailCampaign;
  recoveredCount?: number;
  reconciled?: number;
  [key: string]: unknown;
}

export interface ListMailCampaignsParams {
  page?: number;
  pageSize?: number;
  status?: MailCampaignStatus | "";
}

export interface ListMailCampaignsResponse {
  items: MailCampaign[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface MailRecipientItem {
  id: string;
  campaignId: string;
  attendeeId: string;
  recipientEmail: string | null;
  recipientName: string;
  orderId: string;
  scanId?: string | null;
  status: MailRecipientStatus;
  failureType?: MailFailureType | null;
  retryable?: boolean;
  attempts: number;
  lastAttemptAt?: string | null;
  nextAttemptAt?: string | null;
  sentAt?: string | null;
  providerMessageId?: string | null;
  lastError?: string | null;
}

export interface ListMailRecipientsParams {
  page?: number;
  pageSize?: number;
  status?: MailRecipientStatus | "";
  q?: string;
}

export interface ListMailRecipientsResponse {
  items: MailRecipientItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface ProcessMailBatchResponse {
  campaign?: MailCampaign;
  status: MailCampaignStatus;
  processedInBatch: number;
  acceptedInBatch: number;
  failedInBatch: number;
  retriedInBatch: number;
  unknownInBatch: number;
  dailyLimit: number;
  acceptedToday: number;
  usedToday?: number;
  remainingToday: number;
  totalAccepted: number;
  totalPending: number;
  totalFailed: number;
  totalUnknown: number;
  totalSkipped: number;
  hasMore: boolean;
  rateLimited: boolean;
  retryAfterMs?: number;
  nextResetAt?: string | null;
  pauseReason?: string | null;
  stoppedReason?: string | null;
  quota?: MailQuotaStatus;
}
