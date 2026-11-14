const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
/** "2026-11-20" -> "20 Nov 2026" */
export const fmtDate = (d: string) => (d ? `${+d.slice(8, 10)} ${M[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "—");
/** "2026-11-20T10:15:00+05:30" -> "20 Nov 2026, 10:15" (Asia/Kolkata) */
export const fmtTime = (ts: string | null) => (ts ? `${fmtDate(ts.slice(0, 10))}, ${ts.slice(11, 16)}` : "—");
