// No read may silently drop rows (prompt ff32fda, 2026-12-20).
//
// PostgREST answers a read with at most ROW_CAP rows (the project's max-rows: 1000; on dev Harness A's placements
// came back `206 0-999/1127`, 2026-12-19). It says so only in the status and Content-Range headers, and supabase-js
// hands the rows over as if they were all of them. So every client read either cannot reach the cap by design
// (filtered to live rows, with a known bound) or pages / orders and detects the cut. This file is the one place both
// halves live:
//   - assertNotTruncated(rows, limit, read): a reply that FILLS its limit (the cap, or the read's own .limit(n)) may
//     have been cut. It sends one `read_truncated` span (the read's name and the limit; never a household id, a name
//     or a row) and returns true, so the caller can decide what "maybe partial" means for it.
//   - readAllPages(makeQuery, { read }): pages a read by .range() until a page comes back short, so a reply of
//     exactly ROW_CAP rows is never taken as complete. The query must carry its own stable .order().
// Telemetry never throws into, or blocks, the read.
import { trace } from "@opentelemetry/api";

export const ROW_CAP = 1000;
// readAllPages stops here (MAX_PAGES × ROW_CAP rows) and reports the read as truncated rather than loop forever.
export const MAX_PAGES = 20;

const tracer = trace.getTracer("ourprovisions-app");

export function hitsCap(rows, limit = ROW_CAP) {
  return Array.isArray(rows) && limit > 0 && rows.length >= limit;
}

export function assertNotTruncated(rows, limit = ROW_CAP, read = "unknown") {
  if (!hitsCap(rows, limit)) return false;
  const name = String(read || "unknown");
  try {
    tracer.startSpan("read_truncated", { attributes: { "workflow.name": "read_truncated", read: name, limit, error: true } }).end();
  } catch (e) { /* telemetry never breaks a read */ }
  try { console.warn(`[read] ${name} filled its ${limit}-row limit: the reply may be partial`); } catch (e) { /* no console */ }
  return true;
}

// makeQuery() builds a fresh, ordered query each call (a supabase-js builder is single-use). Resolves to
// { data, error, status, truncated }: data is every page's rows; truncated is true only when MAX_PAGES full pages
// came back (and the span was sent). On an error, data is null and the pages read so far are dropped.
export async function readAllPages(makeQuery, { read = "unknown", pageSize = ROW_CAP, maxPages = MAX_PAGES } = {}) {
  const rows = [];
  let status = null;
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const res = await makeQuery().range(from, from + pageSize - 1);
    status = res.status ?? status;
    if (res.error) return { data: null, error: res.error, status, truncated: false };
    const got = res.data || [];
    rows.push(...got);
    if (got.length < pageSize) return { data: rows, error: null, status, truncated: false };
  }
  return { data: rows, error: null, status, truncated: assertNotTruncated(rows, pageSize * maxPages, read) };
}
