export type EventStatus = "Upcoming" | "Active" | "Completed";
export type EventDay = 1 | 2;
export interface Attendee { id: string; name: string; email: string; barcode: string; status: "Present" | "Absent"; }
export interface AttendeeWithStats extends Attendee { entryCount: number; lastEntry: string | null; }
export interface Operator { id: string; name: string; }
export interface Counter {
  id: string; deviceId: string; loginId: string; password: string; operator: string;
  status: "Active" | "Inactive"; lastActive: string; days: EventDay[];
}
export interface Entry {
  id: string; attendeeId: string | null; attendeeName: string | null; barcode: string; day: EventDay;
  counterId: string; operator: string; timestamp: string; status: "Accepted" | "Invalid"; reason?: string;
}
export interface EventSettings { name: string; start: string; end: string; timezone: string; barcode: string; status: EventStatus; }
