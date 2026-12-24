// Build-time feature flags (CRA inlines REACT_APP_* when the bundle is built).
//
// ASK_ENABLED (2026-11-12): Ask ships to dev only. Its schema (077 / 078 / 083 / 084) is not on
// prod, so with the flag off the app shows no trace of Ask and makes no request to an Ask table,
// RPC or the item-photos bucket. ON only when REACT_APP_FEATURE_ASK is exactly "on": Vercel sets it
// for Preview + Development; Production leaves it unset. Unset, empty or anything else is OFF, so a
// forgotten variable can never switch Ask on in production.
export const askFlagOn = (value) => value === "on";

export const ASK_ENABLED = askFlagOn(process.env.REACT_APP_FEATURE_ASK);

// The bundle marker, read back from a shipped bundle. Built from the value itself: when the variable
// is set, CRA inlines "on" and the minifier folds this to the literal "op-ask:on"; when it is unset
// CRA leaves a property read on its env object, nothing folds, and the literal "op-ask:on" cannot
// appear. So: a production bundle must NOT contain "op-ask:on"; a dev bundle must.
export const ASK_FLAG_MARKER = "op-ask:" + (process.env.REACT_APP_FEATURE_ASK || "off");

// ONE_ADD_ENABLED (2026-11-27, SPEC_results_feeder_standard: an experiment, not a ruling). Plan and
// List start at results and feed through one + Add; Browse moves inside Add. ON only when
// REACT_APP_FEATURE_ONE_ADD is exactly "on", and Vercel sets it ONLY as a Preview variable scoped
// to the exp/one-add branch: never Production, never the dev branch. Off, the app is today's app.
export const ONE_ADD_ENABLED = askFlagOn(process.env.REACT_APP_FEATURE_ONE_ADD);

// Same marker rule as Ask: "op-one-add:on" can appear only in a bundle built with the variable set,
// so a dev or prod bundle must NOT contain it; an exp/one-add preview bundle must.
export const ONE_ADD_FLAG_MARKER = "op-one-add:" + (process.env.REACT_APP_FEATURE_ONE_ADD || "off");

// EVENTS_ENABLED (2026-12-05, SPEC_events slice 1: standalone events). ON only when REACT_APP_FEATURE_EVENTS is
// exactly "on": Vercel sets it as its own entry for Development + Preview; Production leaves it unset. Off, the app
// is today's app (no Your events, no New event, no event header, no household.kind tag).
export const EVENTS_ENABLED = askFlagOn(process.env.REACT_APP_FEATURE_EVENTS);

// Same marker rule as Ask: "op-events:on" can appear only in a bundle built with the variable set, so a prod
// bundle must NOT contain it; a dev / preview bundle must.
export const EVENTS_FLAG_MARKER = "op-events:" + (process.env.REACT_APP_FEATURE_EVENTS || "off");

// WHERE_BAR_ENABLED (2026-12-08, a TRIAL for Dan to judge, design chat 2026-12-07). When the header has scrolled away, a
// slim sticky bar shows the anchor and the place or event name (plus "at <host>" for a household event); a tap scrolls
// to the top. ON only when REACT_APP_FEATURE_WHERE_BAR is exactly "on": Vercel sets it for Development + Preview;
// Production leaves it unset. Off, the app is today's app (no bar, no observer).
export const WHERE_BAR_ENABLED = askFlagOn(process.env.REACT_APP_FEATURE_WHERE_BAR);

// Same marker rule as Ask: "op-where-bar:on" can appear only in a bundle built with the variable set.
export const WHERE_BAR_FLAG_MARKER = "op-where-bar:" + (process.env.REACT_APP_FEATURE_WHERE_BAR || "off");

// CALM_HOME_ENABLED (2026-12-21, SPEC_home_calm C8: an experiment, not a ruling; prompt cd20625). Home restyled: no
// cards, rules between sections, three voices (Newsreader content, Lato working, the Lettering face for labels), the
// budget line from lib/budgetLine (SPEC_budget_line B8), and Settings › Preferences › Lettering. ON only when
// REACT_APP_FEATURE_CALM_HOME is exactly "on". Vercel sets it as Preview variables scoped to the exp/calm-home branch
// and, since Dan passed his walk (2026-12-23), to the dev branch; never Production until Dan's go. Off, Home is today's
// Home, with no Lettering row and no new font requests.
export const CALM_HOME_ENABLED = askFlagOn(process.env.REACT_APP_FEATURE_CALM_HOME);

// Same marker rule as One add: "op-calm-home:on" can appear only in a bundle built with the variable set, so a prod
// bundle must NOT contain it; the dev and exp/calm-home preview bundles must.
export const CALM_HOME_FLAG_MARKER = "op-calm-home:" + (process.env.REACT_APP_FEATURE_CALM_HOME || "off");
