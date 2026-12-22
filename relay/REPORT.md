Reported: 2026-12-21 21:50 ET · dev 0515d21 · main 0597c8a · re: velayo-web, OurProvisions goes from alpha to beta (pasted)

**velayo-web branch `beta-2026-12` (1f4d3c9) is on its preview; main is untouched. The new-person check reached Clerk's bot check. Two prod `beta_signups` test rows wait for Dan's delete.**

## The copy (velayo-web 1f4d3c9, one commit on origin/main 8bfb33c)
- Home: badge "Beta · Available Online"; button "Access Available Now →" to https://ourprovisions.app (it was #waitlist); card "Now in beta — try it and tell us what you think."; Join "OurProvisions is in beta and available online now. Join the list for news from the whole fleet." The old Join paragraph also ended "Follow Velayo as we build the full fleet." That sentence was replaced too: the new one already ends on the fleet.
- /privacy 01: "This policy covers our websites, velayo.ai and ourprovisions.app (linked), and our app OurProvisions…"
- /privacy 02, under "Our website and email": a new second bullet with the text as given. It matches what the door collects: five questions, the optional wish, name and email to `beta_signups`.
- "Last updated" already reads December 21, 2026, today. It's set to the day this goes live, if that's later.
- Preview: https://beta-2026-12-sparkling-morning-e71c.daniel-l-holmes.workers.dev (/ and /privacy/ 200, every new string served, no "alpha", no sideways scroll at 390 or 1280). At 390 the badge wraps to two lines, as the longer alpha badge did.

## The path as a brand-new person (live, fresh profile, 390)
- ourprovisions.app: the five chip questions + wish + name + email → "Come aboard" → **POST beta_signups 201** (prod) → the door → "Open OurProvisions" = ourprovisions.velayo.ai/sign-up?email_address&first_name&last_name.
- The app: the sign-up opens by itself, **pre-filled** (Beta / Pathcheck / email), with Google or a password. **No invite asked for, no waitlist or restricted wording.** The app's code agrees: a sign-up with no held invite makes its own household (p_invite_code null).
- **Stopped at Continue:** Clerk's prod instance shows Cloudflare's "Verify you are human" before it sends the sign-up. A headless browser gets the challenge, and I don't get around bot checks. **No Clerk account was created** (no sign_ups request went out), so there is no account to delete. The emailed code and the first-run household need a real inbox anyway.
- In the headless run the challenge box sat cramped in the modal at 390, cut off. A real phone usually passes the check unseen; worth a glance on the walk.
- The first run hit a TLS drop on this machine on the way to the app (curl 200 ×3 right after), and the second run passed. So there are **two** test rows.

## To delete (prod, Dan; my prod connection is read-only and was down)
```sql
begin;
delete from public.beta_signups
 where email = 'beta-path-check-20261221@velayo.ai'
returning id, name, email;   -- expect exactly 2 rows ("Beta Pathcheck"); otherwise rollback;
commit;
```
Clerk may have sent nothing (the sign-up never went out). Any mail to that velayo.ai address can be ignored.

## Other "alpha" wording about OurProvisions
- velayo.ai/blog/ (index): the card for "OurProvisions Alpha" with tag "Product · OurProvisions · Alpha" and excerpt "OurProvisions Alpha is live and I'm using it."
- /blog/ourprovisions-alpha.html: the post itself (title, meta and og descriptions, tag "Alpha", "What Is in Alpha"). It's a dated Journal post: history, left alone unless Dan wants a "now in beta" note.
- /blog/ourkeep-born-at-the-dock.html: "An alpha should follow" is about OurKeep, not OurProvisions.
- ourprovisions.app (another repo): no "alpha". Its eyebrow and meta description say "Try it early"; its comments plan "Available now" as the next step. Not changed.

## Next
Dan's look at the preview → his yes → merge to velayo-web main (live). Then the beta_signups delete, and a phone walk of the sign-up with a real inbox (delete that account in the app afterwards).
