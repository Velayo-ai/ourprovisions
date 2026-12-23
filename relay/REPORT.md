Reported: 2026-12-23 15:07 ET · dev 1b7ee9d · main e5a98c8 · re: the design review's four delete-account fixes (104 + delete-account passed)

**Done locally on acctdel/104-draft (0140fd3), deno check clean. Not pushed, not deployed: dev still runs v1.**
1. **Body limit 16 KB → 1 MB.** Harness A's 664 place ids would have been a 413. purge_shown is capped at 20,000.
2. **Prefix guard.** A prefix is listed only when it is exactly one place or gift id plus "/". An empty one would list the whole bucket.
   - A path must name one file inside a folder: no leading or trailing slash, no "..".
   - The bucket must be one of the four.
   - Anything else is an error: the deletion stays unfinished and the daily job reports it.
   - Checked on 12 cases: 12/12.
3. **CLERK_ISSUER is required, with no default.** If it's unset, every call is refused with 500 not_configured, so prod can't come up trusting dev's sign-in.
   - Dev needs CLERK_ISSUER=https://many-puma-34.clerk.accounts.dev set before this version is deployed. It's the public issuer, not a secret.
4. **The app is answered once the Clerk account is gone:** 202, signed_out, places_left.
   - The purges, the object removal and the stamps finish in the background (EdgeRuntime.waitUntil). Logs carry counts only.
   - Whatever that doesn't finish, the daily job does.

**Not started (Dan):** the screens.

**SESSION END waits for Dan to type it here** (CLAUDE.md: a pasted "run SESSION END" isn't the trigger).
