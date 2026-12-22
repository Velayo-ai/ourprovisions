// Lettering (SPEC_home_calm C4, 2026-12-21; prompt cd20625): the household's voice on calm Home, a display preference
// like Text size. Device-local: localStorage op_lettering = ballpoint | print | journal | plain, unset (or anything
// else) = ballpoint. Applied as CSS variables on documentElement before the first paint (src/index.js), so a label
// never flashes in the wrong hand:
//   --op-font-household   the face ("Kalam", cursive …)
//   --op-household-size   the label size in px at Default text size (tuned per face so they look the same size, C4;
//                         round 3 type sizes, 2026-12-22: Ballpoint 20, the others kept in their 23 : 26 : 27 : 22 proportion)
//   --op-household-style  normal | italic        --op-household-weight  400 | 600
// Only the chosen face is requested from Google Fonts (one <link id="op-lettering-font">); Plain is Newsreader italic,
// which calm Home loads anyway. Shipped with the calm Home flag: off, nothing here runs.
//
// Numbers and dates are never in this voice (C1): only section labels use it.

export const LETTERING_KEY = "op_lettering";
export const LETTERING_DEFAULT = "ballpoint";

// [id, label on the button (written in its own hand), CSS family, label px, style, weight, Google Fonts family param]
export const LETTERINGS = [
  { id: "ballpoint", label: "Ballpoint", family: "'Kalam', cursive", px: 20, style: "normal", weight: 400, gf: "Kalam:wght@400" },
  { id: "print", label: "Print", family: "'Patrick Hand', cursive", px: 22.6, style: "normal", weight: 400, gf: "Patrick+Hand" },
  { id: "journal", label: "Journal", family: "'Dancing Script', cursive", px: 23.5, style: "normal", weight: 600, gf: "Dancing+Script:wght@600" },
  { id: "plain", label: "Plain", family: "'Newsreader', Georgia, serif", px: 19.1, style: "italic", weight: 400, gf: null },
];

const byId = (id) => LETTERINGS.find((l) => l.id === id) || null;

export function letteringOf(value) {
  return byId(value) ? value : LETTERING_DEFAULT;
}

function store() { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } }

export function readLettering(s = store()) {
  try { return letteringOf(s ? s.getItem(LETTERING_KEY) : null); } catch { return LETTERING_DEFAULT; }
}

export function writeLettering(value, s = store()) {
  const v = letteringOf(value);
  try { if (s) s.setItem(LETTERING_KEY, v); } catch { /* private mode: this visit only */ }
  return v;
}

// The Google Fonts stylesheet for one face; null for Plain (Newsreader comes with calm Home's content font).
export function letteringFontUrl(value) {
  const l = byId(letteringOf(value));
  return l && l.gf ? `https://fonts.googleapis.com/css2?family=${l.gf}&display=swap` : null;
}

// Calm Home's content font (C1): Newsreader, roman and italic (Plain uses the italic).
export const CONTENT_FONT_URL = "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap";

function setLink(doc, id, href) {
  let el = doc.getElementById(id);
  if (!href) { if (el) el.remove(); return; }
  if (el && el.getAttribute("href") === href) return;
  if (!el) { el = doc.createElement("link"); el.id = id; el.rel = "stylesheet"; doc.head.appendChild(el); }
  el.setAttribute("href", href);
}

// Put the face on the page: the variables on documentElement, and only that face's stylesheet.
export function applyLettering(value, doc = typeof document !== "undefined" ? document : null) {
  const l = byId(letteringOf(value));
  if (!doc || !l) return l ? l.id : LETTERING_DEFAULT;
  const root = doc.documentElement.style;
  root.setProperty("--op-font-household", l.family);
  root.setProperty("--op-household-size", `${l.px}px`);
  root.setProperty("--op-household-style", l.style);
  root.setProperty("--op-household-weight", String(l.weight));
  setLink(doc, "op-lettering-font", letteringFontUrl(l.id));
  return l.id;
}

// The chooser's own preview (Preferences): each choice's label in its own hand, before it is chosen. One small
// stylesheet with the three hand faces cut to the labels' letters (Google Fonts' text=), so choosing still loads
// one face's full file and nothing else does (V2).
export function letteringPreviewUrl() {
  const fams = LETTERINGS.filter((l) => l.gf).map((l) => `family=${l.gf}`).join("&");
  const letters = [...new Set(LETTERINGS.map((l) => l.label).join(""))].sort().join("");
  return `https://fonts.googleapis.com/css2?${fams}&text=${encodeURIComponent(letters)}&display=swap`;
}
export function loadLetteringPreview(doc = typeof document !== "undefined" ? document : null) {
  if (doc) setLink(doc, "op-lettering-preview", letteringPreviewUrl());
}

// Calm Home's content font, once.
export function loadContentFont(doc = typeof document !== "undefined" ? document : null) {
  if (doc) setLink(doc, "op-content-font", CONTENT_FONT_URL);
}
