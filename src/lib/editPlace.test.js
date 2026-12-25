import { editPlaceOpened, editPlacePatch, editEventDates } from "./editPlace";

const place = { id: "a", name: "Home", photo_path: "a/header.jpg", photo_position_x: 40, photo_position_y: 60, photo_zoom: 120, banner_wordmark: "small" };
const opened = editPlaceOpened(place);
const draft = (over = {}) => ({ name: opened.name, photoPath: opened.photoPath, x: opened.x, y: opened.y, zoom: opened.zoom, wordmark: opened.wordmark, ...over });

describe("editPlacePatch: only what the person changed", () => {
  test("a new photo sends the photo and its framing, never the name: someone else's rename stays", () => {
    const patch = editPlacePatch(opened, draft({ x: 50, y: 50, zoom: 100 }), "a/header.jpg");
    expect(patch).toEqual({ photo_path: "a/header.jpg", photo_position_x: 50, photo_position_y: 50, photo_zoom: 100 });
    expect({ ...place, name: "The Nest", ...patch }.name).toBe("The Nest");
  });
  test("a rename sends the name alone, trimmed", () => {
    expect(editPlacePatch(opened, draft({ name: "  The Nest " }))).toEqual({ name: "The Nest" });
  });
  test("each other field alone: wordmark, one side of the framing, the zoom", () => {
    expect(editPlacePatch(opened, draft({ wordmark: "large" }))).toEqual({ banner_wordmark: "large" });
    expect(editPlacePatch(opened, draft({ y: 10 }))).toEqual({ photo_position_y: 10 });
    expect(editPlacePatch(opened, draft({ zoom: 150 }))).toEqual({ photo_zoom: 150 });
  });
  test("the photo removed: the path cleared, the framing back to its defaults, nothing else", () => {
    expect(editPlacePatch(opened, draft({ photoPath: null }))).toEqual({ photo_path: null, photo_position_x: 50, photo_position_y: 50, photo_zoom: 100 });
  });
  test("nothing changed, an emptied name, or a place with no photo: nothing sent", () => {
    expect(editPlacePatch(opened, draft())).toEqual({});
    expect(editPlacePatch(opened, draft({ name: "   " }))).toEqual({});
    const bare = editPlaceOpened({ id: "b", name: "Cabin" });
    expect(editPlacePatch(bare, { name: "Cabin", photoPath: null, x: 50, y: 50, zoom: 100, wordmark: "large" })).toEqual({});
  });
});

describe("editEventDates: a day left alone goes as it is now", () => {
  const was = editPlaceOpened(place, { startsOn: "2027-01-01", endsOn: "2027-01-03" });
  const same = { startsOn: "2027-01-01", endsOn: "2027-01-03" };
  test("untouched: nothing to send, even when someone else moved them", () => {
    expect(editEventDates(was, same, same).changed).toBe(false);
    expect(editEventDates(was, same, { startsOn: "2027-02-01", endsOn: "2027-02-03" }).changed).toBe(false);
  });
  test("one day changed: that one, with the other as it is now", () => {
    expect(editEventDates(was, { ...same, endsOn: "2027-01-05" }, { startsOn: "2027-01-02", endsOn: "2027-01-03" })).toEqual({ startsOn: "2027-01-02", endsOn: "2027-01-05", changed: true });
  });
});
