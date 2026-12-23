// delete-account — SPEC_account_deletion A8: delete my account, in the order that survives a failure.
//
//   1. Verify the caller here (verify_jwt = false, as meal-suggestion: the Edge gateway rejects Clerk's RS256 tokens).
//      The caller sends Clerk's NORMAL session token (getToken() with no template), not the "supabase" template: only
//      the session token carries `fva` (read 2026-12-23 on dev: the template's claims are app_metadata aud azp email exp
//      iat iss jti nbf role sub user_metadata; the session token's azp exp fva iat iss nbf sid sts sub v, fva [621, -1]).
//      A real run needs a check of who they are within the last 10 minutes: the smaller non-negative fva age ≤ 10.
//   2. delete_account_begin (104): A4 + A5 in one transaction, the account_deletions row. It takes the ids screen 2
//      showed as deleted; any other → OPD01 → 409 "plan_changed" (the app shows screen 2 again).
//   3. Delete the Clerk user (Backend API, CLERK_SECRET_KEY). "Not found" counts as done.
//   4. Answer the app (202, signed out), then in the background: purge each place (A6), one call each (a stuck place,
//      D4, is reported, not an error); remove the objects (a prefix only when it is exactly one id and a slash).
//   5. Stamp objects, then complete. clerk_id is cleared 24 h later by the daily job (account_deletions_due).
//   Every step can run again: a second call for the same person returns the same deletion and carries on.
//
// DRY RUN (the default; a real run needs {"dry_run": false}): verifies the caller, reads account_deletion_dry_run
// (counts only) and says whether the recent check passed and whether CLERK_SECRET_KEY is set. Writes nothing,
// deletes nothing, calls neither Clerk nor Storage.
//
// Logs carry counts and step names only: never an email, a name, an id or a path.
//
// Secrets: CLERK_SECRET_KEY (each project its own; set by Dan, never in chat or git) and CLERK_ISSUER (required, no
// default: dev https://many-puma-34.clerk.accounts.dev, prod its own instance). SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY come with the platform.
//
// Deploy (dev): npx supabase functions deploy delete-account --no-verify-jwt   (run `deno check` first)

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.49.4";
import { createRemoteJWKSet, errors as joseErrors, jwtVerify } from "npm:jose@6.2.10";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });
}

// Design review 2026-12-23: 16 KB didn't fit Harness A's 664 place ids (~39 bytes each in JSON); its real run would
// have been a 413. 1 MB holds ~25,000 ids; the list itself is capped below.
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_SHOWN = 20000;
const RECENT_MINUTES = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Issuer allowlist (meal-suggestion's reasoning): the token's own `iss` can't be trusted to name its JWKS.
// Design review 2026-12-23: CLERK_ISSUER is REQUIRED, with no default, so prod can never come up trusting the dev
// sign-in. Unset → every call is refused (500 not_configured) before anything is read.
const ALLOWED_ISSUERS = (Deno.env.get("CLERK_ISSUER") ?? "")
  .split(",").map((s) => s.trim()).filter(Boolean);
const JWKS_BY_ISSUER = new Map(
  ALLOWED_ISSUERS.map((iss) => [iss, createRemoteJWKSet(new URL(`${iss.replace(/\/$/, "")}/.well-known/jwks.json`))]),
);

type Caller = { ok: true; sub: string; recent: boolean } | { ok: false; reason: string };

// ⚠️ No platform gate is in front: jwtVerify pinned to RS256 against a trusted issuer's JWKS is the whole boundary.
async function verifyCaller(req: Request): Promise<Caller> {
  const match = (req.headers.get("Authorization") ?? "").match(/^Bearer\s+(.+)$/i);
  if (!match) return { ok: false, reason: "missing token" };
  const token = match[1].trim();
  let iss: string | undefined;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return { ok: false, reason: "malformed token" };
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
    iss = typeof payload.iss === "string" ? payload.iss : undefined;
  } catch {
    return { ok: false, reason: "unreadable token" };
  }
  const jwks = iss ? JWKS_BY_ISSUER.get(iss) : undefined;
  if (!jwks || !iss) return { ok: false, reason: "untrusted issuer" };
  let claims: Record<string, unknown>;
  try {
    claims = (await jwtVerify(token, jwks, { issuer: iss, algorithms: ["RS256"] })).payload as Record<string, unknown>;
  } catch (err) {
    if (err instanceof joseErrors.JWTExpired) return { ok: false, reason: "token expired" };
    return { ok: false, reason: "token not verified" };
  }
  // A session token: a user (sub) in a session (sid). The "supabase" template has no sid and no fva: refused here.
  const sub = claims.sub, sid = claims.sid;
  if (typeof sub !== "string" || !sub || typeof sid !== "string" || !sid) return { ok: false, reason: "not a session token" };
  const fva = Array.isArray(claims.fva) ? claims.fva : [];
  const ages = fva.filter((n): n is number => typeof n === "number" && n >= 0);
  return { ok: true, sub, recent: ages.length > 0 && Math.min(...ages) <= RECENT_MINUTES };
}

type Obj = { bucket: string; path?: string; prefix?: string };

// Design review 2026-12-23: a prefix is listed only when it is exactly one place or gift id and a slash. Anything else
// (an empty prefix would list the whole bucket) is refused and counted as an error; the deletion stays unfinished and
// the daily job reports it. A path must name one file inside a folder: no leading slash, no "..", no trailing slash.
const SAFE_PREFIX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/$/i;
const BUCKETS = new Set(["meal-photos", "item-photos", "household-photos", "gift-photos"]);
function safeObject(o: Obj): boolean {
  if (!BUCKETS.has(o.bucket)) return false;
  if (typeof o.prefix === "string") return o.path === undefined && SAFE_PREFIX.test(o.prefix);
  return typeof o.path === "string" && o.path.length > 0 && !o.path.startsWith("/") && !o.path.endsWith("/")
    && !o.path.split("/").includes("..") && o.path.includes("/");
}

// Every object under a prefix (Storage lists one level at a time; a folder is an entry with no id).
async function listAll(db: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const folders = [prefix.replace(/\/$/, "")];
  while (folders.length) {
    const dir = folders.pop()!;
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.storage.from(bucket).list(dir, { limit: 1000, offset });
      if (error) throw new Error("list");
      for (const e of data ?? []) {
        if (e.id === null) folders.push(`${dir}/${e.name}`);
        else out.push(`${dir}/${e.name}`);
      }
      if (!data || data.length < 1000) break;
    }
  }
  return out;
}

async function removeObjects(db: SupabaseClient, objs: Obj[]): Promise<{ removed: number; errors: number }> {
  let removed = 0, errors = 0;
  const byBucket = new Map<string, string[]>();
  for (const o of objs) {
    if (!safeObject(o)) { errors++; continue; }
    try {
      const paths = o.path ? [o.path] : o.prefix ? await listAll(db, o.bucket, o.prefix) : [];
      byBucket.set(o.bucket, [...(byBucket.get(o.bucket) ?? []), ...paths]);
    } catch {
      errors++;
    }
  }
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) {
      const { data, error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) errors++;
      else removed += (data ?? []).length;
    }
  }
  return { removed, errors };
}

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

// A8 steps 4–5 in the background: purge each place, remove the objects, stamp objects and complete. Counts only in logs.
async function finish(db: SupabaseClient, deletionId: string, places: string[], objects: Obj[]): Promise<void> {
  const counts: Record<string, number | boolean> = {};
  try {
    let stuck = 0, handed = 0, purged = 0, failed = 0;
    for (const place of places) {
      const p = await db.rpc("purge_household", { p_deletion_id: deletionId, p_household_id: place });
      if (p.error) { failed++; continue; }
      const r = p.data as { stuck?: string; handed_over?: boolean; objects?: Obj[] };
      if (r.stuck) stuck++;
      else if (r.handed_over) handed++;
      else { purged++; objects.push(...(r.objects ?? [])); }
    }
    Object.assign(counts, { purged, stuck, handed_over_late: handed, purge_failed: failed });
    const rm = await removeObjects(db, objects);
    Object.assign(counts, { objects_removed: rm.removed, object_errors: rm.errors });
    if (!failed && !rm.errors) {
      const o = await db.rpc("account_deletion_mark", { p_deletion_id: deletionId, p_step: "objects" });
      const c = o.error ? o : await db.rpc("account_deletion_mark", { p_deletion_id: deletionId, p_step: "complete" });
      counts.completed = !c.error;
    } else counts.completed = false;
  } catch (_e) {
    counts.crashed = true;
  }
  console.log("[delete-account] background", JSON.stringify(counts), counts.completed ? "" : "— the daily job finishes it");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  // Read the whole body before anything can respond (recipe-import, 2026-10-09: an unread body hangs the relay).
  let raw: Uint8Array;
  try {
    raw = new Uint8Array(await req.arrayBuffer());
  } catch {
    return json({ error: "body" }, 400);
  }
  if (raw.byteLength > MAX_BODY_BYTES) return json({ error: "body too large" }, 413);
  let body: { dry_run?: unknown; delete_content?: unknown; purge_shown?: unknown } = {};
  try {
    if (raw.byteLength) body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json({ error: "body" }, 400);
  }

  if (ALLOWED_ISSUERS.length === 0) {
    console.error("[delete-account] CLERK_ISSUER is not set: refusing every call");
    return json({ error: "not_configured" }, 500);
  }
  const caller = await verifyCaller(req);
  if (!caller.ok) {
    console.log("[delete-account] refused:", caller.reason);
    return json({ error: "unauthorized" }, 401);
  }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const clerkKey = Deno.env.get("CLERK_SECRET_KEY") ?? "";

  // ── dry run: counts only ──
  if (body.dry_run !== false) {
    const { data, error } = await db.rpc("account_deletion_dry_run", { p_clerk_id: caller.sub });
    if (error) {
      console.log("[delete-account] dry run: read failed", error.code ?? "");
      return json({ error: error.code === "P0002" ? "no_account" : "read_failed" }, error.code === "P0002" ? 404 : 500);
    }
    const out = { dry_run: true, recent_check: caller.recent, clerk_key_set: clerkKey.length > 0, ...(data as Record<string, unknown>) };
    console.log("[delete-account] dry run", JSON.stringify(out));
    return json(out);
  }

  // ── a real run ──
  if (!caller.recent) return json({ error: "check_again" }, 403);   // the app runs Clerk's reverification, then retries
  if (!clerkKey) {
    console.error("[delete-account] CLERK_SECRET_KEY is not set: refusing before anything moves");
    return json({ error: "not_configured" }, 503);
  }
  const shown = Array.isArray(body.purge_shown) ? body.purge_shown.filter((x): x is string => typeof x === "string" && UUID.test(x)) : [];
  if (!Array.isArray(body.purge_shown) || shown.length !== body.purge_shown.length || shown.length > MAX_SHOWN) {
    return json({ error: "purge_shown" }, 400);
  }

  const begin = await db.rpc("delete_account_begin", {
    p_clerk_id: caller.sub, p_delete_content: body.delete_content === true, p_purge_shown: shown,
  });
  if (begin.error) {
    console.log("[delete-account] begin refused", begin.error.code ?? "");
    if (begin.error.code === "OPD01") return json({ error: "plan_changed" }, 409);
    return json({ error: "begin_failed" }, 500);
  }
  const state = begin.data as { deletion_id: string; places_left: string[]; objects: Obj[]; clerk_done: boolean; completed: boolean };
  const objects: Obj[] = [...(state.objects ?? [])];

  // Clerk second: the database first, so a failure never locks someone out with their data still here
  if (!state.clerk_done) {
    const res = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(caller.sub)}`, {
      method: "DELETE", headers: { Authorization: `Bearer ${clerkKey}` },
    });
    if (!(res.ok || res.status === 404)) {
      console.log("[delete-account] clerk delete failed", res.status, "— the daily job finishes it");
      return json({ done: false, step: "clerk" }, 202);
    }
    await res.body?.cancel();
    const m = await db.rpc("account_deletion_mark", { p_deletion_id: state.deletion_id, p_step: "clerk" });
    if (m.error) return json({ done: false, step: "clerk_mark" }, 202);
  }
  // Design review 2026-12-23: once the Clerk account is gone the app is answered at once; the purges, the objects and
  // the stamps go on in the background (EdgeRuntime.waitUntil). Nobody waits on hundreds of deletions. Whatever the
  // background run doesn't finish (a time limit, an error), the daily job (account_deletions_due) finishes.
  const left = (state.places_left ?? []).length;
  EdgeRuntime.waitUntil(finish(db, state.deletion_id, state.places_left ?? [], objects));
  console.log("[delete-account] accepted", JSON.stringify({ places_left: left, objects: objects.length }));
  return json({ done: false, accepted: true, signed_out: true, places_left: left }, 202);
});
