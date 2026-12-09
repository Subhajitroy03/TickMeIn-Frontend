import type { Attendee, AttendeeWithStats, Counter, Entry, EventSettings, Operator } from "./types";

type EventDay = 1 | 2;
type DemoCounter = Counter & { days: EventDay[] };

export const TOTAL_REGISTERED = 250;
export const defaultSettings: EventSettings = {
  name: "KRATU Event 2026", eventDate: "2026-11-20",
  timezone: "Asia/Kolkata", barcode: "CODE_128", status: "ACTIVE",
};

/** Headline figures shown on the Overview. Demonstration values supplied for the presentation. */
export const overviewSummary = {
  entriesToday: 186, uniqueToday: 142, activeCounters: 18, totalCounters: 20,
  days: [
    { day: 1 as EventDay, date: "2026-11-20", entries: 214, unique: 171, note: "Completed" },
    { day: 2 as EventDay, date: "2026-11-21", entries: 186, unique: 142, note: "In progress" },
  ],
  uniqueAcrossEvent: 203, // distinct attendee IDs across both days (not 171 + 142)
  hourlyToday: [
    { hour: "09", entries: 8 }, { hour: "10", entries: 22 }, { hour: "11", entries: 31 }, { hour: "12", entries: 28 },
    { hour: "13", entries: 19 }, { hour: "14", entries: 17 }, { hour: "15", entries: 24 }, { hour: "16", entries: 18 },
    { hour: "17", entries: 12 }, { hour: "18", entries: 7 },
  ],
};

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const p = (n: number) => String(n).padStart(2, "0");

const first = ["Aarav","Ananya","Rohan","Priya","Vikram","Meera","Karthik","Divya","Arjun","Sneha","Rahul","Kavya","Nikhil","Isha","Siddharth","Lakshmi"];
const last = ["Sharma","Iyer","Nair","Reddy","Patel","Menon","Gupta","Das","Kulkarni","Banerjee","Singh","Pillai"];
const domains = ["northwind.in", "acmelabs.co.in", "bluepeak.io", "gmail.com", "outlook.com"];

/** Small representative sample (48) of the 250 registered attendees. */
export const attendees: Attendee[] = Array.from({ length: 48 }, (_, i) => {
  const f = first[i % 16], l = last[(i * 5 + 3) % 12];
  return {
    id: `ATT-${1001 + i}`, name: `${f} ${l}`,
    email: `${f}.${l}@${domains[i % 5]}`.toLowerCase(),
    barcode: `KR26${String(100001 + i * 37)}`,
    status: "Absent",
  };
});

export const operators: Operator[] = ["Ananya Mehta","Ravi Krishnan","Deepa Nambiar","Sanjay Rao","Farah Khan","Manoj Pillai","Tara Joshi","Imran Sheikh"]
  .map((name, i) => ({ id: `OP-${i + 1}`, name }));

const rc = rng(7);
export const counters: DemoCounter[] = Array.from({ length: 20 }, (_, i) => {
  const n = p(i + 1), inactive = i === 6 || i === 15;
  const days: EventDay[] = i % 5 === 4 ? [1] : i % 5 === 3 ? [2] : [1, 2];
  const h = 9 + Math.floor(rc() * 9), m = Math.floor(rc() * 60);
  return {
    id: `Counter ${n}`, deviceId: `Device ${n}`, loginId: `counter${n}`, password: `Kratu@${1000 + i + 1}`,
    operator: operators[i % 8].name,
    status: inactive ? "Inactive" : "Active", days,
    lastActive: inactive ? `2026-11-20T17:${p(m)}:00+05:30` : `2026-11-21T${p(h)}:${p(m)}:00+05:30`,
  };
});

function buildEntries(): Entry[] {
  const r = rng(2026);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const live = counters.filter((c) => c.status === "Active");
  const raw: Omit<Entry, "id">[] = [];
  const mk = (day: EventDay, a: Attendee | null, c: DemoCounter, barcode: string, status: Entry["status"], reason?: string) => {
    const ts = `2026-11-${day === 1 ? 20 : 21}T${p(9 + Math.floor(r() * 9))}:${p(Math.floor(r() * 60))}:${p(Math.floor(r() * 60))}+05:30`;
    raw.push({ attendeeId: a?.id ?? null, attendeeName: a?.name ?? null, barcode, counterId: c.id, operator: c.operator, timestamp: ts, status, reason });
  };
  for (let n = 0; n < 150; n++) {
    const day: EventDay = n < 80 ? 1 : 2;
    const c = pick(live.filter((x) => x.days.includes(day)));
    const roll = r();
    if (roll < 0.07) mk(day, null, c, `KR26${900000 + n}`, "Invalid", "Barcode not recognised");
    else { const a = pick(attendees); mk(day, a, c, a.barcode, "Accepted"); }
  }
  // Deliberate repeat scans (same attendee, several counters, both days): a barcode is not a one-time ticket
  const rep = attendees[2];
  const pool = (d: EventDay) => live.filter((x) => x.days.includes(d));
  ([[1, 0], [1, 1], [2, 2], [2, 3], [2, 4]] as [EventDay, number][]).forEach(([d, k]) => mk(d, rep, pool(d)[k], rep.barcode, "Accepted"));
  return raw.sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((e, i) => ({ ...e, id: `ENT-${String(i + 1).padStart(5, "0")}` }))
    .reverse();
}
export const entries: Entry[] = buildEntries();

export const attendeesWithStats: AttendeeWithStats[] = attendees.map((a) => {
  const mine = entries.filter((e) => e.attendeeId === a.id && e.status === "Accepted");
  return { ...a, status: mine.length > 0 ? "Present" : "Absent", entryCount: mine.length, lastEntry: mine[0]?.timestamp ?? null };
});
