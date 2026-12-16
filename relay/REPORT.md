Reported: 2026-12-16 02:20 ET · dev ebbebca · main 67d8019 · re: Test2 deleted under DH's open Edit sheet (the sheet re-targeted; "No longer a member of Madbury_Dev")

**Pushed dev d88ab33 → ebbebca** (c399391 099, 9c6c4d9 app, a337774 + ebbebca harness). Bundle main.a23867c4.js on the dev alias; markers present (get_place_loss, " was deleted by ", "[banner] refused", "[photo upload] refused").

**(1) The Edit sheet is bound to the id it opened for.** It renders only while that id is still in my places, loaded and the lens. Otherwise it closes and the draft is discarded. Save and Delete check the target is the one opened. Save's dates, the photo upload and the banner write carry the target, and useProvisions refuses an upload or banner write to any other loaded place. The photo upload is upsert to <loaded id>/header.jpg, so it would have overwritten the fallback place's photo.

**(2) Why the notice said Madbury_Dev.** checkPresence found the event gone, then after two awaits (the RUM probe and the resolver's refresh) resolved activeHouseholdIdRef.current, wherever the lens rested by then, and labelled it with the sticky name of the lens. With the lens moved to the host in that gap, Madbury_Dev was the "lost" place: named in the notice and excluded from the fallback. That is why DH landed on Sacandaga_Dev, not Madbury_Dev (DH's first place). I could not reproduce what moved the lens to Madbury_Dev; one path that does it is a sessionLive flip, after which the initial read re-picks the remembered place, else the first. Fix: the place and its entry are captured before any await, a check whose lens moved stands down, the captured id is resolved, and the sticky name is keyed by id.

**The notice** asks **099 get_place_loss** why the place left: a deleted event reads "<event> was deleted by <First>." ("… was deleted." if the deleter is unknown or is me); any other loss keeps "No longer a member of <place>.". 099 is a read-only SECURITY DEFINER RPC for someone who was aboard. On dev: proofs 13/13 (rolled back), body 8acf5b78… = the file's, ACL authenticated=EXECUTE, secdef, search_path=public; ledger 20261216053620. NOT ON PROD.

**Tests**
- Jest 1745/1745 ×3 (plain, ONE_ADD, EVENTS+ONE_ADD+ASK); ESLint clean.
- **event-delete** (new two-session walk): FAIL on d88ab33, 9/12 (the sheet re-targeted to "Edit place" with the event's name; "No longer a member of EVD … Party."); PASS on the fix, both views.
- **Full set on a337774** (local builds, escalated by 099): events 13/16, one-add 47/47, flag-off 29/30. Labelled reruns, all PASS:
  - event-delete ×2: the walk's notice reader caught page text; fixed in ebbebca;
  - checkoff-jump phone: an empty list on Harness C; PASS on Harness A;
  - sheet-frame desktop: "no Wrap up bar"; PASS 64/64.
- **Preview (dev ebbebca), events set:** 16/16, header-top phone and checkoff-jump desktop PASS on an infra retry (ERR_SSL_PROTOCOL_ERROR).

Not one green run on a337774. Promotion prompt b404039 runs the full set fresh on ebbebca.
