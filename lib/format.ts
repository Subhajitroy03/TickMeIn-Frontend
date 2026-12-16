const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
/** "2026-11-20" -> "20 Nov 2026" */
export const fmtDate = (d: string) => (d ? `${+d.slice(8, 10)} ${M[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "—");
/** "2026-11-20T10:15:00+05:30" -> "20 Nov 2026, 10:15" (Asia/Kolkata) */
export const fmtTime = (ts: string | null) => (ts ? `${fmtDate(ts.slice(0, 10))}, ${ts.slice(11, 16)}` : "—");

const istFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Formats any ISO timestamp into Asia/Kolkata (IST), e.g. "13 Dec 2026, 00:00 IST" */
export const fmtTimeIST = (ts?: string | null): string => {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return fmtTime(ts);
  const parts = istFormatter.formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  if (!map.day || !map.month || !map.year || !map.hour || !map.minute) {
    return fmtTime(ts);
  }
  return `${map.day} ${map.month} ${map.year}, ${map.hour}:${map.minute} IST`;
};
