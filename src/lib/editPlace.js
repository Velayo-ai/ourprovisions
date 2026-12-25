import { createEventProblem } from "./events";

// EDIT PLACE SAVES ONLY WHAT THE PERSON CHANGED (Dan 2026-12-24). Save used to send the name with everything else, so a
// photo saved from a sheet opened before someone else's rename put the old name back. Each field is compared with what
// it was when the sheet opened (never with the place now: that has moved on, and it isn't this person's change).

// What the sheet opened with. Pure: openEditHousehold seeds its drafts from the same values.
export function editPlaceOpened(household, event = null) {
  return {
    name: household?.name || "",
    photoPath: household?.photo_path || null,
    x: household?.photo_position_x ?? 50,
    y: household?.photo_position_y ?? 50,
    zoom: household?.photo_zoom ?? 100,
    wordmark: household?.banner_wordmark || "large",
    startsOn: event?.startsOn || "",
    endsOn: event?.endsOn || "",
  };
}

// The households columns to write: {} when nothing changed. draft: { name, photoPath, x, y, zoom, wordmark }.
//   newPhotoPath   the path a photo picked in this session was uploaded to: always sent (a replacement keeps the same
//                  path) with its framing, which belongs to the new photo
//   photo removed  the path cleared and the framing back to its defaults
export function editPlacePatch(opened, draft, newPhotoPath = null) {
  const patch = {};
  const name = (draft.name || "").trim();
  if (name && name !== opened.name) patch.name = name;
  if (draft.wordmark !== opened.wordmark) patch.banner_wordmark = draft.wordmark;
  if (newPhotoPath) return { ...patch, photo_path: newPhotoPath, photo_position_x: draft.x, photo_position_y: draft.y, photo_zoom: draft.zoom };
  if (opened.photoPath && !draft.photoPath) return { ...patch, photo_path: null, photo_position_x: 50, photo_position_y: 50, photo_zoom: 100 };
  if (draft.photoPath) {
    if (draft.x !== opened.x) patch.photo_position_x = draft.x;
    if (draft.y !== opened.y) patch.photo_position_y = draft.y;
    if (draft.zoom !== opened.zoom) patch.photo_zoom = draft.zoom;
  }
  return patch;
}

// Edit event's two days go to the server together (update_event_dates). now: the event's days as the server has them at
// save, read then, since this phone can be 30 s behind. A day this person left alone goes as it is now, never as it was
// when the sheet opened; and the two are checked together, because one person's new start and another's new end can each
// be fine alone and end before it starts (Dan 2026-12-24). The database refuses such a pair too (093).
//   changed  something to send;  problem  the sheet's usual message instead of saving, or null
export function editedDays(opened, draft) {
  return draft.startsOn !== opened.startsOn || draft.endsOn !== opened.endsOn;
}
export function editEventDates(opened, draft, now) {
  const startsOn = draft.startsOn !== opened.startsOn ? draft.startsOn : now?.startsOn || "";
  const endsOn = draft.endsOn !== opened.endsOn ? draft.endsOn : now?.endsOn || "";
  const changed = startsOn !== (now?.startsOn || "") || endsOn !== (now?.endsOn || "");
  return { startsOn, endsOn, changed, problem: changed ? createEventProblem("event", startsOn, endsOn) : null };
}
