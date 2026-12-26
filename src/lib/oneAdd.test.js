// Run: CI=true npx react-scripts test --watchAll=false src/lib/oneAdd
// (and with REACT_APP_FEATURE_ONE_ADD=on for the flag-on build).
//
// One add (SPEC_results_feeder_standard, an experiment on exp/one-add). The rules take the flag as an
// argument, so both builds are read here whichever way the suite runs; the source checks pin that the
// flag-off paths are today's.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const fs = require("fs");
const path = require("path");
const {
  routeViewWith, helmDoorsWith, listStatusLine, askPill, staplesHintVisit,
  STAPLES_HINT_KEY, STAPLES_HINT_VISITS, addedToastText,
} = require("./oneAdd");
const { NAV_DOORS, viewForHash } = require("../nav");

const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");

describe("R1 — Browse is not a door with the flag on", () => {
  test("off: every view routes to itself", () => {
    for (const v of ["home", "plan", "input", "list", null]) expect(routeViewWith(false, v)).toBe(v);
  });
  test("on: Browse's view lands on List; the rest are unchanged; no hash stays no hash", () => {
    expect(routeViewWith(true, "input")).toBe("list");
    for (const v of ["home", "plan", "list", null]) expect(routeViewWith(true, v)).toBe(v);
  });
  test("on: the #/browse deep link lands on List (no dead route)", () => {
    expect(routeViewWith(true, viewForHash("#/browse"))).toBe("list");
    expect(routeViewWith(false, viewForHash("#/browse"))).toBe("input");
  });
  test("the Helm: HOME · PLAN · LIST on, all four off; NAV_DOORS itself untouched", () => {
    expect(helmDoorsWith(true, NAV_DOORS).map((d) => d.label)).toEqual(["Home", "Plan", "List"]);
    expect(helmDoorsWith(false, NAV_DOORS)).toBe(NAV_DOORS);
    expect(NAV_DOORS.map((d) => d.key)).toEqual(["home", "plan", "browse", "shop"]);
  });
  test("every entry into a view goes through routeView", () => {
    expect(APP).toContain('useState(() => routeView(entryDoorView()) || "home")');   // calm Home Amendment 3 A: the door the address names (flag off: viewForHash)
    expect(APP).toContain("setView(routeView(v)); }");
    expect(APP).toContain("const v = routeView(door);");
    expect(APP).toContain('if (ONE_ADD_ENABLED) setView(routeView("input"));');
    expect(APP).toContain("{helmDoors(NAV_DOORS).map(");
    expect(APP.match(/setView\("input"\)/g)).toHaveLength(1);   // the hand-back's flag-off branch only
  });
});

describe("R1 — Our list's status line (draft copy)", () => {
  test("items and aisles before the trip", () => {
    expect(listStatusLine({ open: 4, cart: 0, aisles: 2 })).toBe("4 items · 2 aisles");
    expect(listStatusLine({ open: 1, cart: 0, aisles: 1 })).toBe("1 item · 1 aisle");
  });
  test("to get and in the cart once something is checked", () => {
    expect(listStatusLine({ open: 3, cart: 1, aisles: 2 })).toBe("3 to get · 1 in the cart");
    expect(listStatusLine({ open: 0, cart: 5, aisles: 0 })).toBe("5 items in the cart");
    expect(listStatusLine({ open: 0, cart: 1, aisles: 0 })).toBe("1 item in the cart");
  });
  test("shown only with the flag on", () => {
    expect(APP).toMatch(/\{ONE_ADD_ENABLED \? \(\s*\/\* One add \(R1\): the results title gets a status line/);
  });
});

describe("R1 — the empty List's entry cards", () => {
  test("Browse our staples retires with the flag on; Add items and Plan a meal stay", () => {
    expect(APP).toContain('{!ONE_ADD_ENABLED && row("browse", hasStaples ? "Browse our staples" : "Browse the aisles"');
    expect(APP).toContain('{row("add", "Add items",');
    expect(APP).toContain(`{row("plan", "Plan a meal", ONE_ADD_ENABLED ? PLAN_SUB : "I know what I want to cook.", onPlan)}`);
  });
});

describe("R1/R2 — Plan is This Week only; Meals opens from + Add as the Meals feeder", () => {
  test("one title, no switch, with the flag on", () => {
    expect(APP).toContain('<h2 className="plan-view on results-title">This Week</h2>');
  });
  test("the Meals feeder is the List feeder's layer (ItemSearchView), opened inside the tap", () => {
    expect(APP).toContain('label="Add to this week" title="Add to this week"');
    expect(APP).toContain('listTestId="meals-feeder" className="meals-feeder" fieldAside={aside} tools={tools}');
    expect(APP).toContain("const mealsFeeder = useItemSearch();");
    expect(APP).toContain("    mealsFeeder.show();");
    // every add-a-meal door goes through the feeder with the flag on
    expect(APP).toContain('<HeaderAction verb="add" label="Add a meal to this week" onClick={openMealsAdd} />');
    expect(APP).toContain("<PlanWelcome firstMeal={!everCooked} onAdd={openMealsAdd}>");
    expect(APP).toContain('plan: { label: "Add a meal to this week", run: openMealsAdd }');
    expect(APP).not.toContain('setPlanScreen("library"); goToDoor("plan"); };');
  });
  test("+ New meal: a link per type section (the type prefilled), one at the top of A–Z, and the no-match row of a search; all plan the meal on save", () => {
    expect(APP).toContain('long={g.key ? `＋ New ${OCCASION_WORD[g.key]} meal` : "＋ New meal"} short="＋ New meal"');
    expect(APP).toContain('onNew={() => feeder.onNewMeal("", g.key ? [g.key] : [])} />');
    expect(APP).toContain('<div className="meal-az-top"><button type="button" className="pick-aisle-new" onClick={() => feeder.onNewMeal("")}>＋ New meal</button></div>');
    expect(APP).toContain('{ key: "type", name: "By type", sub: "Dinner, lunch, dessert, and more" },');
    expect(APP).toContain('{ key: "alpha", name: "A–Z", sub: "All meals from A to Z" },');
    expect(APP).toContain("normalizeOccasion(initialOccasion)");
    expect(APP).not.toContain("lib-newcard");
    expect(APP).not.toContain("meal-head");
    expect(APP).toContain('<span className="lib-new-text"><span className="lib-new-t">Ask the Galley</span><span className="lib-new-s">Not sure what to cook? Get ideas.</span></span>');
    expect(APP).toContain('onAskGalley: () => setMealSheet({ mode: "create", meal: null, name: "", planOnSave: true, galley: true })');
    expect(APP).toContain('placeholder: "Type a meal to add"');
    expect(APP).toContain('<span className="pick-main"><span className="pick-name">Create <b>“{newName}”</b> as a new meal</span></span>');
    expect(APP).toContain('onNewMeal: (name, occasion = []) => setMealSheet({ mode: "create", meal: null, name, occasion, planOnSave: true })');
    expect(APP).toContain('if (mealSheet.mode === "create" && mealSheet.planOnSave && typeof ok === "string") await handlePlanMeal(ok);');
    expect(APP).toContain('const [name, setName] = useState(isEdit ? (meal?.name || "") : initialName);');
    // flag off: the library screen keeps its + New
    expect(APP).toContain('<HeaderAction verb="new" label="Create a new meal" onClick={() => setMealSheet({ mode: "create", meal: null })} />');
  });
  test("the feeder's Done returns to This Week — no toast (the result is on screen)", () => {
    expect(APP).toContain('<ItemSearchView search={feeder.search} onClose={() => { setQuery(""); feeder.onDone(); }}');   // Done empties the search
    expect(APP).toContain("feeder={{ search: mealsFeeder, onDone: closeMealsFeeder, suspended: !!(rvMeal || mealSheet || giftArrival || thankYou || onHandPrompt),");
    const close = APP.slice(APP.indexOf("  const closeMealsFeeder = () => {"), APP.indexOf("  // Every \"add a meal\" door"));
    expect(close).toContain("mealsFeeder.hide();");
    expect(close).not.toContain("showToast(");
    expect(addedToastText(0)).toBeNull();
    expect(addedToastText(1)).toBe("1 added");
    expect(addedToastText(3)).toBe("3 added");
  });
});

describe("the search create's aisle guess", () => {
  const { guessAisle } = require("./oneAdd");
  const items = [
    { name: "Apples", rawCategory: "Produce" }, { name: "Tomatoes", rawCategory: "Produce" }, { name: "Berries", rawCategory: "Produce" },
    { name: "Chicken Breast", rawCategory: "Meat & Seafood" }, { name: "Chicken Stock", rawCategory: "Pantry" }, { name: "Chicken Thighs", rawCategory: "Meat & Seafood" },
    { name: "Whole Milk", rawCategory: "Dairy" }, { name: "Glass Cleaner", rawCategory: "Household" }, { name: "Apples", rawCategory: "⭐ My Custom Items" },
  ];
  test("a shared word picks its aisle, plurals folded both ways", () => {
    expect(guessAisle("Gala apple", items)).toBe("Produce");
    expect(guessAisle("cherry tomato", items)).toBe("Produce");
    expect(guessAisle("blueberry", items)).toBe("Other");
    expect(guessAisle("oat milk", items)).toBe("Dairy");
    expect(guessAisle("glass jars", items)).toBe("Household");
  });
  test("the item whose whole name is covered beats more partial matches (\"cherry tomatoes\" → Produce)", () => {
    const more = [...items, { name: "Canned Tomatoes", rawCategory: "Pantry" }, { name: "Diced Tomatoes", rawCategory: "Pantry" }, { name: "Tomato Paste", rawCategory: "Pantry" }];
    expect(guessAisle("cherry tomatoes", more)).toBe("Produce");
    expect(guessAisle("canned tomatoes", more)).toBe("Pantry");
  });
  test("ties go to the aisle with more matching items; no match → the fallback; skipped aisles never", () => {
    expect(guessAisle("chicken wings", items)).toBe("Meat & Seafood");
    expect(guessAisle("chicken stock cubes", items)).toBe("Pantry");
    expect(guessAisle("zz", items)).toBe("Other");
    expect(guessAisle("widget", items, { fallback: "Household" })).toBe("Household");
    expect(guessAisle("apple", items, { skip: ["Produce"] })).toBe("⭐ My Custom Items");
    expect(guessAisle("apple", items, { skip: ["Produce", "⭐ My Custom Items"] })).toBe("Other");
  });
});

describe("the List feeder's search create (flag on)", () => {
  test("placeholder; the teal + Add row first with the guessed aisle as a pill; return adds; + New {aisle} item", () => {
    expect(APP).toContain('placeholder: feeder ? "Type anything to add" : "Type, or scroll and tap"');
    expect(APP).toContain('<span className="pick-main"><span className="pick-name">Add <b>“{q}”</b></span></span>');
    expect(APP).toContain("const guessed = offerAdd ? guessAisle(q, items, { skip: [STAPLES_CATEGORY] }) : null;");
    expect(APP).toContain("onSubmit={feeder ? submit : null}");
    expect(APP).toContain("createSlot={feeder ? addCard : (");
    expect(APP).toContain("long={newItemLink(categoryRailLabel(sec.rawName))} short=\"＋ New item\"");
    expect(APP).toContain("{short ? shortLabel : long}");
    expect(APP).toContain("const res = await countAdd(visit, () => addSearchedItem(rawCategory || \"Other\", text, pickOpts(flag)));");
    expect(APP).toContain("createSlot={feeder ? addCard : (");   // the feeder's + Add row after the matches; flag off its create row
  });
});

describe("the rail rule (both feeders)", () => {
  const { railCategoryTap } = require("./oneAdd");
  test("categories are single-select: another switches, the selected one clears; several only from the sheet", () => {
    expect([...railCategoryTap(new Set(), "Produce")]).toEqual(["Produce"]);
    expect([...railCategoryTap(new Set(["Produce"]), "Dairy")]).toEqual(["Dairy"]);
    expect([...railCategoryTap(new Set(["Dairy"]), "Dairy")]).toEqual([]);
    expect([...railCategoryTap(new Set(["Dairy", "Pantry"]), "Pantry")]).toEqual(["Dairy"]);
    expect([...railCategoryTap(new Set(["Dairy", "Pantry"]), "Produce")]).toEqual(["Produce"]);
  });
  test("Staples + a category is the intersection; the empty one says so; Ask is never selected", () => {
    expect(APP).toContain("onClick={() => setSelectedCategories(prev => railCategoryTap(prev, cat.rawName))}>");
    expect(APP).toContain("const liveNames = new Set((ONE_ADD_ENABLED ? categories : result).map(cat => cat.rawName));");
    expect(APP).toContain("text: `No ${categoryRailLabel(railOneCat[0].rawName)} staples yet. Star one to keep it up front.`,");
    expect(APP).toContain("link: `Show all ${categoryRailLabel(railOneCat[0].rawName)}`,");
    expect(APP).toContain('<button type="button" className="cat-pill people-pill" onClick={() => feederHandover(feederAsk.ask.id)}>');
    // the Meals rail: none selected is all; the selected chip again clears it
    expect(APP).toContain('onClick={() => onChange(value === k ? "all" : k)}');
  });
});

describe("the landscape tip gate", () => {
  const T = require("./oneAdd");
  const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
  test("who: a phone, 8+ staples, no Ask run", () => {
    expect(T.landscapeTipEligible({ phone: true, staples: 8, askRun: false })).toBe(true);
    expect(T.landscapeTipEligible({ phone: true, staples: 7, askRun: false })).toBe(false);
    expect(T.landscapeTipEligible({ phone: false, staples: 40, askRun: false })).toBe(false);
    expect(T.landscapeTipEligible({ phone: true, staples: 40, askRun: true })).toBe(false);
  });
  test("3 shows, shared by Home and the List; the first landscape use ends it; storage that throws shows nothing", () => {
    const s = mem();
    expect(T.landscapeTipDue(T.landscapeTipRead(s))).toBe(true);
    T.landscapeTipShown(s); T.landscapeTipShown(s);
    expect(T.landscapeTipDue(T.landscapeTipRead(s))).toBe(true);
    T.landscapeTipShown(s);
    expect(T.landscapeTipRead(s).shows).toBe(3);
    expect(T.landscapeTipDue(T.landscapeTipRead(s))).toBe(false);
    const u = mem(); T.landscapeTipShown(u); T.landscapeTipUsed(u);
    expect(T.landscapeTipRead(u)).toEqual({ shows: 1, used: true, ok: true });
    expect(T.landscapeTipDue(T.landscapeTipRead(u))).toBe(false);
    const bad = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(T.landscapeTipDue(T.landscapeTipRead(bad))).toBe(false);
    expect(T.landscapeTipShown(bad)).toBe(false);
    const junk = { getItem: () => "{not json", setItem: () => {} };
    expect(T.landscapeTipDue(T.landscapeTipRead(junk))).toBe(false);
    expect(T.LANDSCAPE_TIP).toBe("Tip: turn your phone sideways to add your staples.");
    expect(T.LANDSCAPE_TIP_HOME).toBe("or turn your phone sideways for your staples");
  });
  test("the staples hint names the screen's way to star (prompt 81d72ec): a swipe on a phone, a mouse drag on a computer", () => {
    expect(T.STAPLES_HINT).toBe("Swipe an item to star what you always buy. We'll keep them up front.");
    expect(T.STAPLES_HINT_DESK).toBe("Drag an item left to star what you always buy. We'll keep them up front.");
    expect(T.staplesHintFor(true)).toBe(T.STAPLES_HINT);
    expect(T.staplesHintFor(false)).toBe(T.STAPLES_HINT_DESK);
    expect(APP).toContain("{staplesHintFor(coarsePointer())}");
  });
});

describe("the landscape tip's places (flag on)", () => {
  test("under the empty List's guide rows, and in Home's empty list card beside + Add items; the first landscape use ends it", () => {
    expect(APP).toContain('return visible ? <p className="list-landscape-tip" role="note"><RotatePhoneIcon />{LANDSCAPE_TIP}</p> : null;');
    expect(APP).toContain('{empty && tip && <span className="home-list-tip" role="note"><RotatePhoneIcon /><span>· {LANDSCAPE_TIP_HOME}</span></span>}');
    expect(APP).toContain("const tip = useLandscapeTip(empty && tipEligible);");
    expect(APP).toContain("const tipEligible = ONE_ADD_ENABLED && !tipUsedNow && landscapeTipEligible({ phone: tipPhone, staples: stapleCount, askRun: !!runAskId });");
    expect(APP).toMatch(/if \(!ONE_ADD_ENABLED \|\| !landscapeStaples\) return;\s+try \{ landscapeTipUsed\(window\.localStorage\); \}/);
  });
});

describe("icons (flag on): text-only rail chips; meal types in the aisle icons' family", () => {
  test("the List feeder's category chips carry no glyph; ★ Staples and Ask keep theirs", () => {
    const rail = APP.slice(APP.indexOf("const feederRail = ONE_ADD_ENABLED ? ("), APP.indexOf("const railOneCat ="));
    expect(rail).toContain('<span className="cat-em">★</span>Staples');
    expect(rail).toContain('<span className="cat-em"><AskIcon /></span>');
    expect(rail).not.toContain("categoryGlyph(cat.rawName)");
    expect(rail).toContain('className={`cat-pill txt${isActive ? " on" : ""}`}');
  });
  test("meal-type headers: Dinner plate, Lunch sandwich, Dessert cake slice, Drinks glass; photo-less cards: the cloche (B4)", () => {
    const { OCCASION_GLYPH } = require("../components/LibraryCards");
    expect(OCCASION_GLYPH.dinner).toBe("🍽️");
    expect(OCCASION_GLYPH.lunch).toBe("🥪");
    expect(OCCASION_GLYPH.dessert).toBe("🍰");
    expect(OCCASION_GLYPH.drink).toBe("🍹");
    expect(APP).toContain('name={g.key ? `${OCCASION_GLYPH[g.key]} ${OCCASION_PILL[g.key]}` : "No type yet"}');
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { LibrarySlot } = require("../components/LibraryCards");
    const { ONE_ADD_ENABLED } = require("./featureFlags");
    const typed = renderToStaticMarkup(React.createElement(LibrarySlot, { meal: { id: "m", name: "Pie", occasion: ["dessert"] } }));
    const untyped = renderToStaticMarkup(React.createElement(LibrarySlot, { meal: { id: "u", name: "Stew", occasion: [] } }));
    // photo-less cards (2026-12-01, B4): one add shows the "no photo yet" line cloche on every one, typed or not — never
    // the type's emoji (the headers keep the type icons above); flag off: the occasion marks
    expect(typed).not.toContain("lib-slot-glyph");
    expect(untyped).not.toContain("lib-slot-glyph");
    if (ONE_ADD_ENABLED) {
      for (const html of [typed, untyped]) { expect(html).toContain('class="op-nophoto"'); expect(html).not.toContain("🍰"); expect(html).toContain("op-ratio"); }
    } else expect(untyped).toContain("<svg");
  });
});

describe("Home's meal card, nothing on deck", () => {
  test("\"+ Add a meal\" and the empty List's Plan line (flag on); today's words (flag off)", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { ONE_ADD_ENABLED } = require("./featureFlags");
    const { OnDeckCard } = require("../App");
    const html = renderToStaticMarkup(React.createElement(OnDeckCard, { boardMeals: [], boardCards: [], placements: {}, rows: {}, mealById: {}, cookedIds: new Set(), holdNight: false, onAdd: () => {} }));
    if (ONE_ADD_ENABLED) {
      expect(html).toContain(">+ Add a meal</button>");
      expect(html).toContain("Build or choose a meal, then add what it needs to the list.");
    } else {
      expect(html).toContain(">Add a meal</button>");
      expect(html).toContain("Plan a meal and we&#x27;ll turn it into your list.");
    }
  });
});

describe("Home's list card (flag on)", () => {
  test("empty: Let's build our list. + \"+ Add items\" (the List feeder); with items: N things to get + Open list", () => {
    expect(APP).toContain(`const title = empty ? "Let's build our list."`);
    expect(APP).toContain('`${open} thing${open === 1 ? "" : "s"} to get`');
    expect(APP).toContain('<button type="button" className="deck-primary hl-add" onClick={onAdd}>+ Add items</button>');
    expect(APP).toContain('<section className={`deck home-list-card${empty ? " hl" : ""}`} aria-label="Our list">');
    expect(APP).toContain('<button type="button" className="deck-primary" onClick={onOpen}>Open list</button>');
    expect(APP).toContain('onAdd: () => { goToDoor("list"); openPicker("home"); },');
    // flag off: the list line, as today
    expect(APP).toContain("{!listCard && <HomeListLine {...list} />}");
    expect(APP).toContain("listCard={ONE_ADD_ENABLED ? {");
  });
});

describe("the feeders' progress: Done plain, the subtitle counts, the toasts", () => {
  const { progressText, mealsAddedToast } = require("./oneAdd");
  test("the arrival line at 0, then \"N item(s) / meal(s) added\" (singular at 1); Done stays plain", () => {
    expect(progressText(0, "item")).toBeNull();
    expect(progressText(1, "item")).toBe("1 item added");
    expect(progressText(2, "item")).toBe("2 items added");
    expect(progressText(1, "meal")).toBe("1 meal added");
    expect(progressText(2, "meal")).toBe("2 meals added");
    expect(APP).toContain('subtitle={!feeder ? null : money ? <SheetMoney text={money} onOpen={onMoney} /> : <FeederProgress n={fresh.size} noun="item" arrival="What do we need?" />}');
    expect(APP).toContain('subtitle={<FeederProgress n={feeder.added || 0} noun="meal" arrival="What sounds good?" />}');
    expect(APP).not.toContain("doneLabel={");
  });
  test("no Done toasts with the flag on: the rows / cards are on the screen Done lands on (the helpers stay for flag-off words)", () => {
    expect(mealsAddedToast(0)).toBeNull();
    expect(mealsAddedToast(1)).toBe("1 meal added to this week");
    expect(mealsAddedToast(3)).toBe("3 meals added to this week");
    expect(APP).not.toContain("addedToastText(added)");
    expect(APP).not.toContain("mealsAddedToast(");
  });
});

describe("This Week cards: the button before, the teal mark after", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { ONE_ADD_ENABLED } = require("./featureFlags");
  const { PlanBoard } = require("../App");
  const meal = (id, name, ings) => ({ id, name, kind: "meal", meal_ingredients: ings.map((x) => ({ id: x })) });
  const board = (m, { rows = {}, placements = {} } = {}) => renderToStaticMarkup(React.createElement(PlanBoard, {
    meals: [m], rows, placements: { [m.id]: { sortOrder: 0, ...placements[m.id] }, ...{} }, mealById: { [m.id]: m }, cookedIds: new Set(),
    onOpen: () => {}, onSkip: () => {}, onCooked: () => {}, onLockIn: () => {}, onSeeList: () => {}, onReorder: () => {}, busyMealId: null,
  }));
  test("not on the list: \"Add to list\" alone — no Planned chip, no \"Not on the list yet\"", () => {
    const html = board(meal("a", "Tacos", [1, 2]));
    expect(html).toContain(">Add to list</button>");
    if (ONE_ADD_ENABLED) { expect(html).not.toContain("Not on the list yet"); expect(html).not.toContain("board-chip"); expect(html).not.toContain("board-mark"); }
    else { expect(html).toContain("Not on the list yet"); expect(html).toContain(">Planned</span>"); }
  });
  test("on the list: the teal mark \"On the list\", no button (flag on)", () => {
    const html = board(meal("b", "Curry", [1]), { rows: { b: { total: 2, bought: 0 } } });
    if (ONE_ADD_ENABLED) {
      expect(html).toContain('<div class="board-mark"><span class="board-mark-tick" aria-hidden="true">✓</span>On the list</div>');
      expect(html).not.toContain("See on list"); expect(html).not.toContain("2 to buy"); expect(html).not.toContain("board-chip");
    } else { expect(html).toContain("See on list"); expect(html).toContain("2 to buy"); }
  });
  test("all in: \"Everything's in\" with Cooked it beside it (flag on); flag off: the line + Cooked it", () => {
    const html = board(meal("c", "Soup", [1]), { placements: { c: { readyAt: "2026-11-28T00:00:00Z" } } });
    expect(html).toContain('class="board-cook"');
    if (ONE_ADD_ENABLED) expect(html).toContain("✓</span>Everything&#x27;s in</div>");
  });
  test("a planned meal with no ingredients: \"No ingredients yet\" + \"Add ingredients\", never Add to list (flag on); flag off: \"Nothing to shop for\"", () => {
    if (ONE_ADD_ENABLED) {
      const onEditMeal = () => {};
      const html = renderToStaticMarkup(React.createElement(PlanBoard, {
        meals: [meal("d", "Pizza", [])], rows: {}, placements: { d: { sortOrder: 0 } }, mealById: {}, cookedIds: new Set(),
        onOpen: () => {}, onSkip: () => {}, onCooked: () => {}, onLockIn: () => {}, onSeeList: () => {}, onReorder: () => {}, busyMealId: null, onEditMeal,
      }));
      expect(html).toContain('<div class="board-line">No ingredients yet</div>');
      expect(html).toContain(">Add ingredients</button>");
      expect(html).not.toContain(">Add to list</button>");
      expect(html).not.toContain("Nothing to shop for");
    } else expect(board(meal("d", "Pizza", []))).toContain("Nothing to shop for");
  });
  test("on the list with nothing to tap: ⋯ rides the mark's row — no actions row under the mark (flag on)", () => {
    const html = board(meal("b", "Curry", [1]), { rows: { b: { total: 2, bought: 0 } } });
    if (ONE_ADD_ENABLED) {
      expect(html).toMatch(/<div class="board-mark-row"><div class="board-mark">[\s\S]*?On the list<\/div><span class="board-actions-gap"><\/span><button type="button" class="board-more"/);
      expect(html).not.toContain('class="board-actions"');
    } else expect(html).toContain('class="board-actions"');
    // Ready keeps its row: Cooked it and ⋯
    const ready = board(meal("c", "Soup", [1]), { placements: { c: { readyAt: "2026-11-28T00:00:00Z" } } });
    expect(ready).toContain('class="board-actions"');
  });
  test("the quiet line under the mark: \"M we already have · Review\" and ×, while onHand counts it (flag on)", () => {
    const onHand = { countFor: (id) => (id === "b" ? 2 : 0), onReview: () => {}, onDismiss: () => {} };
    const html = renderToStaticMarkup(React.createElement(PlanBoard, {
      meals: [meal("b", "Curry", [1])], rows: { b: { total: 2, bought: 0 } }, placements: { b: { sortOrder: 0 } }, mealById: {}, cookedIds: new Set(),
      onOpen: () => {}, onSkip: () => {}, onCooked: () => {}, onLockIn: () => {}, onSeeList: () => {}, onReorder: () => {}, busyMealId: null, onHand,
    }));
    if (ONE_ADD_ENABLED) {
      expect(html).toContain('<span class="onhand-note-text">2 we already have ·</span><button type="button" class="onhand-review">Review</button><button type="button" class="onhand-dismiss" aria-label="Dismiss">×</button>');
    } else expect(html).not.toContain("onhand-note");
    // not on the list yet → no line, whatever the count
    const before = renderToStaticMarkup(React.createElement(PlanBoard, {
      meals: [meal("b", "Curry", [1])], rows: {}, placements: { b: { sortOrder: 0 } }, mealById: {}, cookedIds: new Set(),
      onOpen: () => {}, onSkip: () => {}, onCooked: () => {}, onLockIn: () => {}, onSeeList: () => {}, onReorder: () => {}, busyMealId: null, onHand,
    }));
    expect(before).not.toContain("onhand-note");
    expect(APP).toContain('const BOARD_CONTROLS = ".board-x, .board-cook, .board-lock, .board-see, .board-more, .board-menu, .onhand-note";');
  });
});

describe("Home's ON DECK card: This Week's rule", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { ONE_ADD_ENABLED } = require("./featureFlags");
  const { OnDeckCard } = require("../App");
  const m = (id, ings) => ({ id, name: "Tacos", kind: "meal", meal_ingredients: ings.map((x) => ({ id: x })) });
  const other = { id: "z", name: "Soup", kind: "meal", meal_ingredients: [{ id: 9 }] };
  const deck = (meal, { rows = {}, placements = {} } = {}) => renderToStaticMarkup(React.createElement(OnDeckCard, {
    boardMeals: [meal, other], boardCards: [meal, other], placements: { [meal.id]: { sortOrder: 0, ...placements[meal.id] }, z: { sortOrder: 1 } }, rows,
    mealById: {}, cookedIds: new Set(), busyMealId: null, switching: false, holdNight: false,
    onAdd: () => {}, onView: () => {}, onLockIn: () => {}, onCooked: () => {}, onSkip: () => {}, onSwitch: () => {},
  }));
  test("not on the list: Add to list + Switch, no \"Not on the list yet\"; added: the mark + Switch; all in: Everything's in + Switch", () => {
    const a = deck(m("a", [1]));
    const b = deck(m("b", [1]), { rows: { b: { total: 2, bought: 0 } } });
    const c = deck(m("c", [1]), { placements: { c: { readyAt: "2026-11-28T00:00:00Z" } } });
    // Switch → "Change meal" → "{meal 2} instead" (Dan 2026-12-14; src/DeckSwitch.test.js has the fit)
    const named = '<span class="deck-switch-title">Soup</span><span class="deck-switch-tail"> instead</span></button>';
    expect(a).toContain(">Add to list</button>"); expect(a).toContain(named);
    expect(b).toContain(named); expect(c).toContain(named);
    expect(a).toContain('aria-label="Swap Tacos and Soup on the plan"');
    expect(a).not.toContain(">Switch</button>"); expect(a).not.toContain(">Change meal</button>");
    if (ONE_ADD_ENABLED) {
      expect(a).not.toContain("Not on the list yet"); expect(a).not.toContain("deck-mark");
      expect(b).toContain("✓</span>On the list</div>"); expect(b).not.toContain("2 to buy");
      expect(c).toContain("✓</span>Everything&#x27;s in</div>"); expect(c).toContain(">Cooked it</button>");
    } else {
      expect(a).toContain("Not on the list yet"); expect(b).toContain("2 to buy"); expect(c).toContain(">Cooked it</button>");
    }
  });
});

describe("un-planning from the feeder takes off only this meal's unchecked share", () => {
  test("the ✓ un-plans in every state; with the flag on it goes through skipMeal's zeroList path (takeMealOffList)", () => {
    const fn = APP.slice(APP.indexOf("  const handleUnplanMeal = useCallback(async (mealId) => {"), APP.indexOf("  const handleSetOccasion = useCallback("));
    expect(fn).toMatch(/if \(ONE_ADD_ENABLED\) \{\s+await skipMeal\(mealId, \{ zeroList: true \}\);/);
    expect(fn).toContain("const ok = await skipMeal(mealId, { zeroList: false });");   // flag off: as before
    const lc = require("fs").readFileSync(require("path").join(__dirname, "../components/LibraryCards.js"), "utf8");
    expect(lc).toContain('{stage === "planned" || stage === "toBuy" || stage === "ready" ? (');
    // takeMealOffList: pending rows lose this meal's recorded share; bought rows are never touched
    const ml = require("fs").readFileSync(require("path").join(__dirname, "mealLinks.js"), "utf8");
    expect(ml).toContain('const pending = links.filter((r) => r.list_items?.status === "pending");');
    expect(ml).toContain("p_delta: -contributed,");
  });
});

describe("Review ingredients (This Week card ⋯)", () => {
  test("on a meal with on-hand ingredients: the on-hand sheet in review mode; Buy it adds through the list's own add", () => {
    expect(APP).toContain("{onReview && (m.meal_ingredients || []).some((mi) => mi.on_hand) && (");
    expect(APP).toContain(">Review ingredients</button>");
    expect(APP).toContain("onReview={ONE_ADD_ENABLED ? openIngredientReview : null}");
    expect(APP).toContain("mealId: ms[0].id, mealIds: ms.map((m) => m.id), review: true, allOnHand: false,");
    expect(APP).toContain("const openIngredientReview = useCallback((mealId) => openOnHandReview([mealId]), [openOnHandReview]);");
    expect(APP).toContain("for (const it of chosen) await adjustQty(it.name, Math.max(1, Math.round(it.quantity_per_serving)), it.category || undefined);");
  });
});

describe("R3 — one Ask pill", () => {
  const a = (id, label) => ({ id, label });
  test("0 → none, 1 → by name, 2+ → the chooser", () => {
    expect(askPill([])).toEqual({ kind: "none" });
    expect(askPill(null)).toEqual({ kind: "none" });
    expect(askPill([a("1", "Ivy")])).toEqual({ kind: "one", ask: a("1", "Ivy") });
    const two = [a("1", "Ivy"), a("2", "Sam")];
    expect(askPill(two)).toEqual({ kind: "many", asks: two });
  });
});

describe("R3 — the staples hint, first 3 visits per device", () => {
  const store = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
  };
  test("shows on visits 1–3, then never", () => {
    const s = store();
    const seen = Array.from({ length: 5 }, () => staplesHintVisit(s));
    expect(seen).toEqual([true, true, true, false, false]);
    expect(s.m.get(STAPLES_HINT_KEY)).toBe(String(STAPLES_HINT_VISITS));
  });
  test("storage that throws shows nothing", () => {
    const bad = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(staplesHintVisit(bad)).toBe(false);
  });
});

describe("R2 — the feeder's aisle sections", () => {
  const { pickerSections } = require("./listPicker");
  const map = { Apples: { id: "a" }, Milk: { id: "m" }, Ghost: {} };
  test("Browse's blocks in order, items as picker rows; a row with no id drops; an empty block keeps its header", () => {
    const out = pickerSections([
      { name: "🥦 Produce", rawName: "Produce", items: [{ name: "Apples" }, { name: "Ghost" }] },
      { name: "🥛 Dairy", rawName: "Dairy", items: [{ name: "Milk" }] },
      { name: "Camping", rawName: "Camping", items: [] },
    ], map);
    expect(out).toEqual([
      { name: "🥦 Produce", rawName: "Produce", items: [{ id: "a", name: "Apples", category: "🥦 Produce", rawCategory: "Produce" }] },
      { name: "🥛 Dairy", rawName: "Dairy", items: [{ id: "m", name: "Milk", category: "🥛 Dairy", rawCategory: "Dairy" }] },
      { name: "Camping", rawName: "Camping", items: [] },
    ]);
  });
  test("the feeder is wired only with the flag on; the picker without it is today's", () => {
    expect(APP).toContain("const feeder = ONE_ADD_ENABLED ? {");
    expect(APP).toContain("feeder={feeder} money={sheetMoney} onMoney={onEventPill ? null : () => {");
    expect(APP).toContain(') : feeder ? feederBody() : letterGroups(items).map((g) => (');
  });
});

describe("R3 — the rail on the List feeder", () => {
  test("Staples first, then the ONE Ask pill, a divider, then the aisles", () => {
    const at = (s) => APP.indexOf(s, APP.indexOf("const feederRail = ONE_ADD_ENABLED ? ("));
    const staples = at('<span className="cat-em">★</span>Staples');
    const one = at('{feederAsk.kind === "one" && (');
    const many = at('{feederAsk.kind === "many" && (');
    const divider = at('<span className="cat-rail-divider" aria-hidden="true" />');
    const aisles = at("{categories.map(cat => {");
    expect(staples).toBeGreaterThan(0);
    expect(staples < one && one < many && many < divider && divider < aisles).toBe(true);
  });
  test("an Ask pill (or a chooser row) closes the feeder before the hand-over", () => {
    expect(APP).toContain("const feederHandover = (askId) => { feederCloseRef.current?.(); handoverAsk(askId); };");
    expect(APP).toContain("onOpen={(askId) => { setMoreAsksOpen(false); feederHandover(askId); }}");
  });
  test("the chooser is every ask in rail order, titled Ask…, with + New ask; flag off it is More asks as before", () => {
    expect(APP).toContain('asks={orderedAsks}');
    expect(APP).toContain('title="Ask…"');
    expect(APP).toContain("asks={askRail.more}");
  });
});

describe("R3 — MoreAsksSheet as the chooser", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { MoreAsksSheet } = require("../components/MoreAsksSheet");
  const asks = [{ id: "1", label: "Ivy" }, { id: "2", label: "Sam" }];
  test("title and + New ask only when asked for", () => {
    const plain = renderToStaticMarkup(React.createElement(MoreAsksSheet, { asks, onOpen: () => {} }));
    expect(plain).toContain("<h2>More asks</h2>");
    expect(plain).not.toContain("New ask");
    const chooser = renderToStaticMarkup(React.createElement(MoreAsksSheet, { asks, onOpen: () => {}, title: "Ask…", onNew: () => {} }));
    expect(chooser).toContain("<h2>Ask…</h2>");
    expect(chooser).toContain("New ask");
  });
});

describe("R4 — one sheet per feeder: View & filter", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  // App.js pulls in the whole app; the sheet is a plain function of its props.
  const { LibraryFilterSheet } = require("../App");
  const base = { draft: { from: null, made: false, ours: false, occ: "all" }, setDraft: () => {}, fromMembers: [], countFor: () => 3, onShow: () => {}, onClose: () => {} };
  const order = (html, words) => words.map((w) => html.indexOf(`>${w}<`));
  test("Meals, flag-on host: Organize → Filter, then Done (no filter) / Clear + Show N meals (a filter); no grid/list, no Manage, no + New meal", () => {
    const html = renderToStaticMarkup(React.createElement(LibraryFilterSheet, { ...base, draft: { ...base.draft, occ: "lunch" }, oneAdd: { present: ["dinner", "lunch"], organize: "type", onOrganize: () => {} } }));
    expect(html).toContain("<h2>View &amp; filter</h2>");
    const plain = renderToStaticMarkup(React.createElement(LibraryFilterSheet, { ...base, oneAdd: { present: ["dinner", "lunch"], organize: "type", onOrganize: () => {} } }));
    expect(plain).toContain('<button type="button" class="lib-show">Done</button>');
    expect(plain).not.toContain(">Clear<");
    const [o, f, c, s] = order(html, ["Organize", "Filter", "Clear", "Show 3 meals"]);
    expect(o).toBeGreaterThan(0);
    expect(o < f && f < c && c < s).toBe(true);
    expect(html).not.toContain("A grid");
    expect(html).not.toContain("A list");
    expect(html).not.toContain(">Manage<");
    expect(html).not.toContain("New meal");
    expect(html).toContain(">Type<");
  });
  test("Meals type chips: the List sheet's aisle chips (cat-pill, glyph + name), no All; none selected = all", () => {
    const html = renderToStaticMarkup(React.createElement(LibraryFilterSheet, { ...base, oneAdd: { present: ["dinner", "lunch"], organize: "type", onOrganize: () => {} } }));
    const chips = html.slice(html.indexOf('class="meal-type-chips"'));
    expect(chips).toContain('aria-pressed="false" class="cat-pill"><span class="cat-em">🍽️</span>Dinner</button>');
    expect(chips).not.toContain(">All<");
    expect(chips).not.toContain('class="cat-pill on"');
    const picked = renderToStaticMarkup(React.createElement(LibraryFilterSheet, { ...base, draft: { ...base.draft, occ: "lunch" }, oneAdd: { present: ["dinner", "lunch"], organize: "type", onOrganize: () => {} } }));
    expect(picked).toContain('aria-pressed="true" class="cat-pill on"><span class="cat-em">🥪</span>Lunch</button>');
    expect(APP).toContain('onClick={() => setDraft({ ...draft, occ: on ? "all" : k })}>');
  });
  test("List, flag on: one ORGANIZE label (By category / A–Z), no \"Show items as\"; flag off keeps Organize items / Alphabetically", () => {
    expect(APP).toContain('? <span className="lib-sheet-lbl" id="browse-view" style={{ display: "block", marginTop: 0 }}>Organize</span>');
    expect(APP).toContain(': <span className="modal-label" id="browse-view">Organize items</span>}');
    expect(APP).toContain('{ key: "alpha", name: ONE_ADD_ENABLED ? "A–Z" : "Alphabetically", sub: "All items from A to Z" },');
    expect(APP).not.toContain("Show items as");
  });
  test("Meals, no oneAdd: Filter meals as before", () => {
    const html = renderToStaticMarkup(React.createElement(LibraryFilterSheet, base));
    expect(html).toContain("<h2>Filter meals</h2>");
    expect(html).not.toContain(">View<");
    expect(html).not.toContain(">Manage<");
  });
  test("List: View & organize becomes View & filter with the flag on; Done as before without it", () => {
    expect(APP).toContain("{ONE_ADD_ENABLED ? <h2>View &amp; filter</h2> : <h2>View &amp; organize</h2>}");
    expect(APP).toContain("Show {feederFlat.length} {feederFlat.length === 1 ? \"item\" : \"items\"}");
    expect(APP).toContain('<button className="modal-confirm" onClick={closeOrganize}>Done</button>');
  });
});

describe("R5 — one add control, one ✓ mark (this build's flag)", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { ONE_ADD_ENABLED } = require("./featureFlags");
  const { LibraryAction, LibraryRow, LibraryCard } = require("../components/LibraryCards");
  const meal = { id: "m1", name: "Tacos" };
  const act = (stage) => renderToStaticMarkup(React.createElement(LibraryAction, { meal, stage, busy: false, canPlan: true, onPlan: () => {}, onUnplan: () => {} }));
  test("not on the board: the circle + either way", () => {
    expect(act("none")).toContain('class="lib-plan"');
    expect(act("none")).not.toContain("This week");
  });
  const item = (C, stage) => renderToStaticMarkup(React.createElement(C, { meal, stage, busy: false, canPlan: true, onPlan: () => {}, onUnplan: () => {}, onOpen: () => {}, onSetType: () => {} }));
  test("on the board: the ✓ alone on the right; \"This week\" a teal line under the name, readiness after it (flag on); today's pill / words (flag off)", () => {
    if (ONE_ADD_ENABLED) {
      for (const st of ["planned", "toBuy", "ready"]) {
        expect(act(st)).toContain('class="lib-plan on"');
        expect(act(st)).not.toContain("This week");
      }
      for (const C of [LibraryRow, LibraryCard]) {
        expect(item(C, "planned")).toContain('<span class="lib-onsub">This week</span>');
        expect(item(C, "toBuy")).toContain('<span class="lib-onsub">This week<span class="lib-onsub-ready"> · To buy</span></span>');
        expect(item(C, "ready")).toContain("> · Ready<");
        expect(item(C, "none")).not.toContain("This week");
      }
    } else {
      expect(item(LibraryRow, "planned")).not.toContain("This week");
      expect(act("planned")).toContain('class="lib-plan planned"');
      expect(act("toBuy")).toBe('<span class="lib-stage">To buy</span>');
      expect(act("planned")).not.toContain("This week");
    }
  });
  test("the feeder's row: the name (screen readers hear \"on the list\"), the stepper alone on the right (no ✓); never an undo tap", () => {
    const rowSrc = APP.slice(APP.indexOf("const feederRow = (item) => {"), APP.indexOf("  const row = (item) => {"));
    expect(rowSrc).toContain('{on && <span className="sr-only">, on the list</span>}');
    expect(rowSrc).not.toMatch(/pick-sub|pick-price|On the list|Add price/);   // SPEC_calm_list L9, L10
    expect(rowSrc).not.toContain('pick-mark on');
    expect(APP).toContain('subtitle={!feeder ? null : money ? <SheetMoney text={money} onOpen={onMoney} /> : <FeederProgress n={fresh.size} noun="item" arrival="What do we need?" />}');
    // The stepper is + Add's QtyPicker (components/QtyPicker, shared with the item details since prompt c52f7c3).
    expect(rowSrc).toContain('{on && <QtyPicker value={feeder.qtyOf(item)} onMouseDown={keepFocus} onMinus={() => step(item, -1)} onPlus={() => step(item, 1)} />}');
    const PICKER = fs.readFileSync(path.join(__dirname, "..", "components", "QtyPicker.js"), "utf8");
    expect(PICKER).toContain('minusLabel = "One fewer"');
    expect(APP).toContain('if (status === "on" && fresh.has(item.id) && !feeder) {');
  });
  test("plan, then add: planning only places the meal (flag on, AUTO_ADD_INGREDIENTS off); the add-on-plan path kept behind it; flag off: planMeal + the toast", () => {
    const { AUTO_ADD_INGREDIENTS } = require("./oneAdd");
    expect(AUTO_ADD_INGREDIENTS).toBe(false);
    const fn = APP.slice(APP.indexOf("  const handlePlanMeal = useCallback(async (mealId) => {"), APP.indexOf("  const onBoardIds = useMemo("));
    // the first thing the flag-on branch does: plan only, and return
    expect(fn).toMatch(/if \(ONE_ADD_ENABLED\) \{[\s\S]*?if \(!AUTO_ADD_INGREDIENTS\) \{\s+await planMeal\(mealId\);\s+mealsItemsRef\.current\.set\(mealId, 0\);\s+return 0;\s+\}/);
    expect(fn.indexOf("if (!AUTO_ADD_INGREDIENTS) {")).toBeLessThan(fn.indexOf("const count = await addMealToList(mealId, 1, []);"));
    // the auto-add code is still there, not deleted
    expect(fn).toMatch(/if \(ONE_ADD_ENABLED\) \{[\s\S]*?const count = await addMealToList\(mealId, 1, \[\]\);/);
    // place first, then add (the 064 stamp needs the open placement)
    expect(fn).toMatch(/await planMeal\(mealId\);\s+const count = await addMealToList\(mealId, 1, \[\]\);/);
    expect(fn).toMatch(/const ok = await planMeal\(mealId\);\s+if \(ok\) showToast\(/);
    // offline: plan only — the card shows "Add to list" (today's behaviour)
    expect(fn).toMatch(/if \(!\(await canReach\(\)\)\) \{\s+await planMeal\(mealId\);/);   // offline (looked at again, not the held sign)
    // the doors: the feeder's +, the recipe view, a meal saved from the feeder
    expect(APP).toContain("onPlan={handlePlanMeal}");
    expect(APP).toContain('if (mealSheet.mode === "create" && mealSheet.planOnSave && typeof ok === "string") await handlePlanMeal(ok);');
  });
});

describe("the feeders' search: word starts, ranked", () => {
  const { wordRank, rankedMatches } = require("./oneAdd");
  const items = ["Dish soap", "Oatmeal raisin cookies", "Oat milk", "Oats", "Goat cheese", "Dan's oat bars", "7-Up"].map((name) => ({ name }));
  const names = (q) => rankedMatches(items, q).map((i) => i.name);
  test("\"Oa\": names starting with it, then a later word; mid-word matches don't show", () => {
    expect(names("Oa")).toEqual(["Oat milk", "Oatmeal raisin cookies", "Oats", "Dan's oat bars"]);
    expect(names("oa")).not.toContain("Dish soap");
    expect(names("oa")).not.toContain("Goat cheese");
  });
  test("a later word: \"cook\" → Oatmeal raisin cookies; across words; an exact name first", () => {
    expect(names("cook")).toEqual(["Oatmeal raisin cookies"]);
    expect(names("raisin co")).toEqual(["Oatmeal raisin cookies"]);
    expect(names("oats")).toEqual(["Oats"]);
    expect(rankedMatches([{ name: "Oats" }, { name: "Oat" }, { name: "Bran oat" }], "oat").map((i) => i.name)).toEqual(["Oat", "Oats", "Bran oat"]);
  });
  test("punctuation splits words; an apostrophe stays in its word; blank matches nothing", () => {
    expect(names("up")).toEqual(["7-Up"]);
    expect(names("s")).toEqual(["Dish soap"]);   // soap, not "Dan's" or "Oats"
    expect(wordRank("Dan's oat bars", "dans")).toBe(1);
    expect(wordRank("Oats", "  ")).toBeNull();
  });
  test("both feeders use it; flag off keeps the substring search", () => {
    expect(APP).toContain("const results = q ? (feeder ? rankedMatches(items, q) : filterItems(items, q)) : [];");
    expect(APP).toContain("&& (isFeeder ? (!q || mealRank(m) !== null) : matchesQuery(m, q))");
    expect(APP).toContain("if (q) body = box(rankedMatches(shown, q, { nameOf: (m) => displayTitle(m.name), rankOf: mealRank }).map((m) => cardOf.get(m.id)));");
  });
});

describe("the feeders' search layout (flag on)", () => {
  const { AISLE_PILL_MIN } = require("./oneAdd");
  test("List: the matches first, then the one-line + Add row; the pill collapsed (a small sheet, no inline grid); none under 3", () => {
    expect(AISLE_PILL_MIN).toBe(3);
    expect(APP).toContain("const showPill = offerAdd && q.length >= AISLE_PILL_MIN;");
    expect(APP).toContain("const aisleNow = offerAdd ? ((showPill && pickedAisle) || guessed) : null;");
    expect(APP).toContain('<div className="pick-aisle-sheet" role="dialog" aria-label="Choose an aisle"');
    expect(APP).not.toContain('aria-label="Aisle for the new item"');
    expect(APP).not.toContain(".pick-addcard .cat-grid");
  });
  test("the aisle sheet opens with the keyboard away: the pill blurs the field first (Dan 2026-12-18)", () => {
    expect(APP).toContain("const openAislePick = () => { search?.inputRef?.current?.blur(); setAislePick(true); };");
    expect(APP).toContain('aria-describedby="pick-aisle-hint" onClick={openAislePick}>');
    expect(APP).not.toContain("onClick={() => setAislePick(true)}");
  });
  test("the pill's name is its visible text, never an aria-label built from the category; the hint is fixed text (Dan 2026-12-19)", () => {
    const pill = APP.slice(APP.indexOf('className="pick-aisle-pill"'), APP.indexOf("</button>", APP.indexOf('className="pick-aisle-pill"')));
    expect(pill).not.toContain("aria-label");
    expect(pill).toContain('<span className="pick-aisle-pill-label">{aisleOf(aisleNow).label}</span>');
    expect(APP).toContain('{showPill && <span id="pick-aisle-hint" className="sr-only">Change the aisle</span>}');
    expect(APP).toMatch(/\.sr-only \{ position: absolute; width: 1px; height: 1px;/);
  });
  test("the aisle sheet's title: the item's name in the primary ink, the rest muted, no size change (Dan 2026-12-19)", () => {
    expect(APP).toContain('<div className="pick-aisle-sheet-head">Add <span className="pick-aisle-sheet-name">“{q}”</span> to</div>');
    expect(APP).toContain(".pick-aisle-sheet-head { font: 700 calc(14px * var(--op-text-scale)) 'Lato', sans-serif; color: #8a7a60;");
    const rule = APP.slice(APP.indexOf(".pick-aisle-sheet-name {"), APP.indexOf("}", APP.indexOf(".pick-aisle-sheet-name {")) + 1);
    expect(rule).toBe(".pick-aisle-sheet-name { color: #2C1A0E; }");
  });
  test("no aria-label anywhere is built from a category or an aisle's label", () => {
    const src = ["App.js", "components/AskRun.js", "components/NewShelfSheet.js", "components/ItemSearchView.js", "components/SheetPanel.js", "components/HeaderAction.js"]
      .map((f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n");
    const dynamic = src.match(/aria-label=\{[^}]*\}/g) || [];
    expect(dynamic.length).toBeGreaterThan(10);
    for (const a of dynamic) expect(a).not.toMatch(/cat(egory)?\b|\.rawName|aisle|categoryLabel|categoryRailLabel/i);
  });
  test("the aisle sheet and its pill read built-ins in full (\"Bakery & Bread\"); the short label is the rail's alone", () => {
    const aisles = APP.slice(APP.indexOf("    aisles: ["), APP.indexOf("    rail: feederRail,"));
    expect(aisles).toContain("label: categoryLabel(cat.rawName)");
    expect(aisles).not.toContain("categoryRailLabel");
    expect(APP).toContain("|| { rawName: raw, label: categoryLabel(raw), glyph: categoryGlyph(raw) };");
    // the rail keeps the short one
    expect(APP).toContain('const CATEGORY_RAIL_SHORT = { "Bakery & Bread": "Bakery" };');
    expect(APP).toMatch(/"Bakery": "Bakery & Bread",/);
  });
  test("both feeders: the rail steps away while the query is non-empty; Meals searches the whole library, create after the matches", () => {
    expect(APP).toContain("tools={feeder && !q ? <>{feeder.rail}{feeder.hint}</> : null}");
    expect(APP).toContain('q ? null : <div className="feeder-rail meals-rail">{activeChips}{rail}</div>,');
    expect(APP).toContain("const searchAll = isFeeder && !!q;");
    expect(APP).toContain("? <>{body}{(!shown.some((m) => wordRank(m.name, q) === 0) && createRow) || emptyLine}</>");
  });
});

describe("Home: the greeting is the largest text; card headings one step below; the empty list card's subtitle (flag on)", () => {
  const { HOME_LIST_EMPTY_SUB } = require("./oneAdd");
  test("greeting 28, headings 24 Playfair regular — scoped to the flag-on marker", () => {
    expect(APP).toContain('.app-root[data-op-one-add$=":on"] .home-greeting { font-size: calc(28px * (1 + (var(--op-text-scale) - 1) * 0.4)); }');
    expect(APP).toContain('.app-root[data-op-one-add$=":on"] .deck-title { font-weight: 400; }');
    expect(APP).toContain(".deck-title { margin: 0; font-family: 'Playfair Display', serif; font-size: calc(24px * (1 + (var(--op-text-scale) - 1) * 0.5)); font-weight: 700;");
  });
  test("the empty LIST card: \"Everyone in the house can add to it.\" in the deck's subtitle style, unless the tip shows", () => {
    expect(HOME_LIST_EMPTY_SUB).toBe("Everyone in the house can add to it.");
    // Events slice 1: an event reads "Everyone aboard…"; a home (and every flag-off build: openEvent is null) is unchanged
    expect(APP).toContain('{empty && !tip && <p className="deck-status">{isEvent ? HOME_LIST_EMPTY_SUB_EVENT : HOME_LIST_EMPTY_SUB}</p>}');
  });
});

describe("plan, then add: the bulk card, the skipped-items toast, the review, the drag hint (flag on)", () => {
  const oa = require("./oneAdd");
  test("copy: the bulk card, the plan subtitle, no ingredients", () => {
    expect(oa.BULK_ADD_MIN).toBe(2);
    expect(oa.BULK_ADD_TITLE).toBe("Add ingredients to our list");
    expect(oa.bulkAddSub(2)).toBe("2 meals ready to shop for");
    expect(oa.PLAN_SUB).toBe("Build or choose a meal, then add what it needs to the list.");
    expect(oa.NO_INGREDIENTS_LINE).toBe("No ingredients yet");
  });
  test("the bulk card: at 2+ waiting meals (stillToAdd excludes no-ingredient meals), one tap runs lockInAll", () => {
    expect(APP).toContain("{ONE_ADD_ENABLED && isSignedIn && boardStats.stillToAdd.length >= BULK_ADD_MIN && (");
    expect(APP).toContain('<button type="button" className="plan-bulk" disabled={lockingAll} onClick={handleLockInAll}>');
    expect(APP).toContain('{lockingAll ? "Adding…" : bulkAddSub(boardStats.stillToAdd.length)}');
    expect(APP).toContain("const stillToAdd = cards.filter((m) => isPlanned(m) && (m.meal_ingredients || []).length > 0).map((m) => m.id);");
    // the subtitle's own "add to the list →" link steps aside for the card (flag on)
    expect(APP).toContain("{boardSubtitle.link > 0 && !ONE_ADD_ENABLED && (isSignedIn ? (");
  });
  test("skipped on-hand items are never silent: \"Added N · M we already have\" / \"We already have all M\" + Review", () => {
    expect(oa.addedSkippedToast(5, 0)).toBe("Added 5");
    expect(oa.addedSkippedToast(3, 2)).toBe("Added 3 · 2 we already have");
    expect(oa.addedSkippedToast(0, 4)).toBe("We already have all 4");
    expect(oa.skippedLine(2)).toBe("2 we already have");
    // one meal: no question first; bulk: one combined review over every meal it added
    // nothing skipped → no toast (the card's mark shows it); skipped → the toast with Review
    expect(APP).toContain('if (skipped > 0) showToast(addedSkippedToast(count || 0, skipped), { label: "Review", onClick: () => openOnHandReview([mealId]) }');
    expect(APP).toContain('if (skipped > 0) showToast(addedSkippedToast(items, skipped), { label: "Review", onClick: () => openOnHandReview(ids) }');
  });
  test("skippedOnHand: live on-hand ingredients, one per item across meals, the larger quantity", () => {
    const ing = (id, on, q = 1) => ({ catalog_item_id: id, on_hand: on, quantity_per_serving: q, catalog_items: { name: id.toUpperCase(), category: "Dairy" } });
    const a = { meal_ingredients: [ing("butter", true), ing("eggs", false), ing("flour", true, 2)] };
    const b = { meal_ingredients: [ing("butter", true, 3), ing("milk", false)] };
    expect(oa.skippedOnHand([a, b])).toEqual([
      { catalog_item_id: "butter", name: "BUTTER", category: "Dairy", quantity_per_serving: 3 },
      { catalog_item_id: "flour", name: "FLOUR", category: "Dairy", quantity_per_serving: 2 },
    ]);
    expect(oa.skippedOnHand([{ meal_ingredients: [ing("x", false)] }, null])).toEqual([]);
  });
  test("the review sheet: several meals read \"have\"; with nothing to buy its confirm reads Done", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { OnHandPrompt } = require("../App");
    const prompt = { review: true, many: true, mealName: "2 meals", allOnHand: false, items: [{ catalog_item_id: "b", name: "Butter", quantity_per_serving: 1 }], choices: { b: "skip" } };
    const html = renderToStaticMarkup(React.createElement(OnHandPrompt, { prompt, onChoose: () => {}, onCancel: () => {}, onConfirm: () => {} }));
    expect(html).toContain("<strong>2 meals</strong> have ingredients you marked as on hand.");
    expect(html).toContain('<button class="modal-confirm">Done</button>');
    const buy = renderToStaticMarkup(React.createElement(OnHandPrompt, { prompt: { ...prompt, choices: { b: "include" } }, onChoose: () => {}, onCancel: () => {}, onConfirm: () => {} }));
    expect(buy).toContain('<button class="modal-confirm">Add to list</button>');
    // the add's own prompt (not review) is unchanged
    const add = renderToStaticMarkup(React.createElement(OnHandPrompt, { prompt: { ...prompt, review: false, many: false, mealName: "Pizza", allOnHand: true }, onChoose: () => {}, onCancel: () => {}, onConfirm: () => {} }));
    expect(add).toContain("<strong>Pizza</strong> has ingredients");
    expect(add).toContain('<button class="modal-confirm">I have everything</button>');
  });
  test("reviewed or dismissed, per placement: the store; a re-plan (new planned_at) shows the line again", () => {
    const m = new Map();
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
    expect(oa.onHandSeenRead(st)).toEqual({});
    oa.onHandSeenWrite(st, { a: "2026-11-28T00:00:00Z" });
    expect(oa.onHandSeenRead(st)).toEqual({ a: "2026-11-28T00:00:00Z" });
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(oa.onHandSeenRead(broken)).toEqual({});
    expect(oa.onHandSeenWrite(broken, {})).toBe(false);
    expect(APP).toContain('if (seenAt && seenAt === (placements[mealId]?.plannedAt || "seen")) return 0;');
    expect(APP).toContain("markOnHandSeen(onHandPrompt.mealIds || [mealId]);");
  });
  test("the drag hint: until the household's first reorder (this phone, or the board out of planned order), then never", () => {
    const m = new Map();
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
    expect(oa.reorderedRead(st, "h1")).toBe(false);
    oa.reorderedWrite(st, "h1");
    expect(oa.reorderedRead(st, "h1")).toBe(true);
    expect(oa.reorderedRead(st, "h2")).toBe(false);
    const p = (sortOrder, plannedAt, extra = {}) => ({ sortOrder, plannedAt, ...extra });
    expect(oa.boardOrderMoved({ a: p(0, "2026-11-28T01:00:00Z"), b: p(1, "2026-11-28T02:00:00.5+00:00") })).toBe(false);
    expect(oa.boardOrderMoved({ a: p(1, "2026-11-28T01:00:00Z"), b: p(0, "2026-11-28T02:00:00Z") })).toBe(true);
    // closed placements and ones with no planned_at don't count
    expect(oa.boardOrderMoved({ a: p(1, "2026-11-28T01:00:00Z", { cookedAt: "x" }), b: p(0, "2026-11-28T02:00:00Z"), c: p(2, null) })).toBe(false);
    expect(APP).toContain("const showDragHint = boardReady && !showWelcome && !boardBanner && boardMeals.length >= 2 && !(ONE_ADD_ENABLED && (reorderedHere || orderMoved));");
    expect(APP).toContain("onReorder={reorderBoardOA}");
    expect(APP).toContain("try { await reorderBoardOA(ids); } finally { setDeckSwitching(false); }");
  });
  test("Home's deck: no ingredients → \"No ingredients yet\" + Add ingredients (the editor); on the list → the quiet line", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { ONE_ADD_ENABLED } = require("./featureFlags");
    const { OnDeckCard } = require("../App");
    const base = { cookedIds: new Set(), mealById: {}, busyMealId: null, switching: false, holdNight: false,
      onAdd: () => {}, onView: () => {}, onLockIn: () => {}, onCooked: () => {}, onSkip: () => {}, onSwitch: () => {} };
    const none = { id: "n", name: "Pizza", kind: "meal", meal_ingredients: [] };
    const html = renderToStaticMarkup(React.createElement(OnDeckCard, { ...base, boardMeals: [none], boardCards: [none], placements: { n: { sortOrder: 0 } }, rows: {}, onEdit: () => {} }));
    const curry = { id: "c", name: "Curry", kind: "meal", meal_ingredients: [{ id: 1 }] };
    const listed = renderToStaticMarkup(React.createElement(OnDeckCard, { ...base, boardMeals: [curry], boardCards: [curry], placements: { c: { sortOrder: 0 } }, rows: { c: { total: 2, bought: 0 } },
      onHand: { countFor: () => 3, onReview: () => {}, onDismiss: () => {} } }));
    if (ONE_ADD_ENABLED) {
      expect(html).toContain('<p class="deck-status">No ingredients yet</p>');
      expect(html).toContain(">Add ingredients</button>");
      expect(html).not.toContain(">Cooked it</button>");
      expect(listed).toContain("3 we already have ·</span>");
    } else {
      expect(html).toContain("Nothing to shop for");
    }
  });
});

describe("the recipe view: a planned meal with no ingredients reads as its card (flag on)", () => {
  test("\"No ingredients yet\" + \"Add ingredients\" (the recipe editor); flag off: Nothing to shop for + Cooked it", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { ONE_ADD_ENABLED } = require("./featureFlags");
    const { RecipeView } = require("../App");
    const { boardCardState } = require("./boardState");
    const meal = { id: "m", name: "Pizza", kind: "meal", meal_ingredients: [], instructions: "", occasion: [] };
    const state = boardCardState(meal, { placements: { m: { sortOrder: 0 } }, rows: {}, mealById: {}, cookedIds: new Set() });
    const html = renderToStaticMarkup(React.createElement(RecipeView, { meal, state, members: [], cookCount: 0, lastCookedAt: null, cookRows: null, links: null, tagsReady: false,
      addedThisPlan: false, viewerUserId: null, busy: false, onClose: () => {}, onEdit: () => {}, onPlan: () => {}, onAddToShop: () => {}, onCooked: () => {}, onRemove: () => {}, onSeeList: () => {} }));
    if (ONE_ADD_ENABLED) {
      expect(html).toContain('<span class="rv-status-soft">No ingredients yet</span>');
      expect(html).toContain('<button type="button" class="rv-plan add">Add ingredients</button>');
      expect(html).not.toContain(">Cooked it</button>");
    } else {
      expect(html).toContain("Nothing to shop for");
      expect(html).toContain(">Cooked it</button>");
    }
    expect(APP).toContain('plan = <button type="button" className="rv-plan add" disabled={busy} onClick={() => { if (!busy) onEdit(meal); }}>Add ingredients</button>;');
  });
});

describe("the arrival glow after Done (flag on): the result shown, not a toast", () => {
  test("the List feeder hands back the ids added this visit; those rows glow on the list", () => {
    expect(APP).toContain("onClosed({ added: freshRef.current.size, ids: [...freshRef.current], openMs: Date.now() - openedAt.current });");
    expect(APP).toContain("if (ONE_ADD_ENABLED) glowArrivals(ids);");
    expect((APP.match(/\$\{arrive\.ids\.has\(item\.catalogItemId\) \? " op-arrive" : ""\}/g) || []).length).toBe(2);
  });
  test("the Meals feeder's Done: the meals planned this visit glow on This Week", () => {
    expect(APP).toContain("glowArrivals(addedIds);   // the meals planned this visit glow on This Week");
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { PlanBoard } = require("../App");
    const m = { id: "g", name: "Soup", kind: "meal", meal_ingredients: [{ id: 1 }] };
    const html = (arriveIds) => renderToStaticMarkup(React.createElement(PlanBoard, { meals: [m], rows: {}, placements: { g: { sortOrder: 0 } }, mealById: {}, cookedIds: new Set(),
      onOpen: () => {}, onSkip: () => {}, onCooked: () => {}, onLockIn: () => {}, onSeeList: () => {}, onReorder: () => {}, busyMealId: null, arriveIds }));
    expect(html(new Set(["g"]))).toContain('class="board-card op-arrive"');
    expect(html(null)).not.toContain("op-arrive");
  });
  test("a fade of ~1.2 s, then the ids clear", () => {
    const { ARRIVE_MS } = require("./oneAdd");
    expect(ARRIVE_MS).toBe(1200);
    expect(APP).toContain(".list-item.op-arrive { animation: opArrive 1.2s ease-out both; border-radius: 8px; }");
    expect(APP).toContain(".board-card.op-arrive { animation: opArriveCard 1.2s ease-out both; }");
    expect(APP).toContain("arriveTimerRef.current = setTimeout(() => setArrive((a) => ({ ...a, ids: new Set() })), ARRIVE_MS + 200);");
  });
});

describe("in-place confirmations (flag on): Copied ✓ on the button, Save closes its sheet — no toasts", () => {
  test("the gift sheet's Send it / Copy link read \"Copied ✓\" for 2 s; the handlers return \"copied\" instead of toasting", () => {
    const { COPIED_MS } = require("../App");
    expect(COPIED_MS).toBe(2000);
    expect(APP).toContain('{copied === "send" ? "Copied ✓" : "Send it"}');
    expect(APP).toContain('{copied === "link" ? "Copied ✓" : "Copy link"}');
    expect(APP).toContain('try { await navigator.clipboard.writeText(url); if (ONE_ADD_ENABLED) return "copied"; showToast("Link copied"); }');
    expect(APP).toContain('if (ONE_ADD_ENABLED && !opts.toast) return "copied";');
  });
  test("Invite aboard / Share the app (the clipboard path) read \"Copied ✓\" on their cards", () => {
    expect(APP).toContain('if (ONE_ADD_ENABLED) flashShareCopied("invite"); else showToast("Invite copied");');
    expect(APP).toContain('if (ONE_ADD_ENABLED) flashShareCopied("app"); else showToast("Link copied");');
    expect(APP).toContain('{invitePreparing ? "Preparing…" : shareCopied === "invite" ? "Copied ✓" : "Invite aboard"}');
    expect(APP).toContain('{shareCopied === "app" ? "Copied ✓" : "Share the app"}');
  });
  test("Save: the sheet closing is the confirmation (edit place; an Ask's plain save) — the growth moment stays", () => {
    expect(APP).toContain('if (!ONE_ADD_ENABLED) showToast("Saved");   // one add: the sheet closing is the confirmation');
    expect(APP).toContain('if (r?.ok && (outcome === "grown" || !ONE_ADD_ENABLED)) showToast(outcome === "grown"');
  });
});

describe("what remains: three tones (flag on)", () => {
  test("showToast: a problem goes to the ⚠ pill (Dismiss, no timer); confirm / heads-up are the toast's tones", () => {
    expect(APP).toContain('if (ONE_ADD_ENABLED && opts.tone === "problem") { setProblem(message); return; }');
    expect(APP).toContain('tone: ONE_ADD_ENABLED ? (opts.tone || "headsup") : null });');
    expect(APP).toContain("<span>⚠ {error || problem}</span>");
    expect(APP).toContain('onClick={() => { if (error) dismissError(); else setProblem(null); }}');
    expect(APP).toContain('{toastMessage.tone === "confirm" && <span className="op-toast-tick" aria-hidden="true">✓ </span>}');
  });
  test("every \"Couldn't …\" / \"Could not …\" toast is a problem", () => {
    const calls = APP.split("\n").filter((l) => /showToast\(/.test(l) && /Couldn['’]t|Could not/.test(l) && !/const showToast/.test(l));
    expect(calls.length).toBeGreaterThan(10);
    for (const l of calls) expect(l).toMatch(/PROBLEM/);
  });
  test("heads-ups: needs signal, skipped items (Review), left the place, the Ask hand-back (See), the growth line", () => {
    expect(APP).toContain("showToast(PICKER_COPY.needsSignal, null, HEADSUP)");
    expect(APP).toContain('{ label: "Review", onClick: () => openOnHandReview([mealId]) }, HEADSUP);');
    expect(APP).toContain('showToast(`You left the ${noun}`, null, HEADSUP);');   // "event" for an event (prompt 6c07180)
    expect(APP).toContain('}, { ms: 10000, tone: "headsup" });');
    expect(APP).toContain(': "Saved.", null, HEADSUP);');
  });
  test("confirmations only where the result isn't on screen: added to your meals, Buy it from a review, place deleted, staples from landscape", () => {
    expect(APP).toContain('showToast("Added to your meals.", null, CONFIRM);');
    expect(APP).toContain("showToast(`${chosen.length} added to your list`, null, CONFIRM);");
    expect(APP).toContain('showToast(noun === "event" ? "Event deleted" : "Place deleted", null, CONFIRM);');
    expect(APP).toContain("if (line) showToast(line, null, CONFIRM);");
  });
});

describe("races go silent, validation goes inline (flag on)", () => {
  const HOOK = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
  test("\"X is not on the list\" / \"X not in catalog\" → a quiet re-read of the list, no message", () => {
    expect(HOOK).toContain('if (!listItemId) { if (ONE_ADD_ENABLED) { loadListItems(db, hh.id); return; } setError(`"${itemName}" is not on the list`); return; }');
    expect(HOOK).toContain('if (!resolvedId) { if (ONE_ADD_ENABLED) { loadListItems(db, hh.id); return; } setError(`"${itemName}" not in catalog`); return; }');
  });
  test("\"A meal needs a name.\" under the name field; \"Place needs a name.\" under the place's; no toast / error pill", () => {
    expect((HOOK.match(/if \(!trimmed\) \{ if \(!ONE_ADD_ENABLED\) setError\("A meal needs a name\."\);/g) || []).length).toBe(2);
    expect(APP).toContain('{ONE_ADD_ENABLED && nameTouched && !name.trim() && <div className="field-error" role="alert">A meal needs a name.</div>}');
    expect(APP).toContain('if (!edName.trim()) { if (ONE_ADD_ENABLED) setEdNameErr(true); else showToast(openEvent ? "Event needs a name" : "Place needs a name"); return; }');
    expect(APP).toContain('{edNameErr && <div className="field-error" role="alert">{openEvent ? "Event" : "Place"} needs a name.</div>}');
  });
});

describe("a feeder rail on desktop (flag on): drag, click and wheel — touch untouched", () => {
  const { attachDesktopRail, RAIL_DRAG_PX } = require("../App");
  const ptr = (type, o) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerType: "mouse", button: 0, pointerId: 1, clientX: 0, ...o });
  const setup = () => {
    const rail = document.createElement("div");
    const chip = document.createElement("button");
    rail.appendChild(chip);
    document.body.appendChild(rail);
    Object.defineProperty(rail, "scrollWidth", { value: 600, configurable: true });
    Object.defineProperty(rail, "clientWidth", { value: 200, configurable: true });
    const clicks = jest.fn();
    chip.addEventListener("click", clicks);
    const detach = attachDesktopRail(rail);
    return { rail, chip, clicks, detach };
  };
  test("a mouse drag past the threshold scrolls the rail, and its release is not a chip click", () => {
    expect(RAIL_DRAG_PX).toBe(5);
    const { rail, chip, clicks, detach } = setup();
    chip.dispatchEvent(ptr("pointerdown", { clientX: 150 }));
    chip.dispatchEvent(ptr("pointermove", { clientX: 100 }));
    expect(rail.scrollLeft).toBe(50);
    expect(rail.classList.contains("rail-dragging")).toBe(true);
    chip.dispatchEvent(ptr("pointerup", { clientX: 100 }));
    chip.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(clicks).not.toHaveBeenCalled();
    expect(rail.classList.contains("rail-dragging")).toBe(false);
    detach();
  });
  test("a plain click (a move under the threshold) still selects the chip", () => {
    const { rail, chip, clicks, detach } = setup();
    chip.dispatchEvent(ptr("pointerdown", { clientX: 150 }));
    chip.dispatchEvent(ptr("pointermove", { clientX: 148 }));
    chip.dispatchEvent(ptr("pointerup", { clientX: 148 }));
    chip.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(rail.scrollLeft).toBe(0);
    expect(clicks).toHaveBeenCalledTimes(1);
    detach();
  });
  test("touch is left to the browser (and ItemSearchView's guard)", () => {
    const { rail, chip, detach } = setup();
    chip.dispatchEvent(ptr("pointerdown", { clientX: 150, pointerType: "touch" }));
    chip.dispatchEvent(ptr("pointermove", { clientX: 50, pointerType: "touch" }));
    expect(rail.scrollLeft).toBe(0);
    detach();
  });
  test("a vertical wheel moves it sideways while it can move that way; at its end the page scrolls", () => {
    const { rail, detach } = setup();
    const wheel = (dy, dx = 0) => { const e = Object.assign(new Event("wheel", { bubbles: true, cancelable: true }), { deltaY: dy, deltaX: dx, deltaMode: 0 }); rail.dispatchEvent(e); return e.defaultPrevented; };
    expect(wheel(120)).toBe(true);
    expect(rail.scrollLeft).toBe(120);
    expect(wheel(-500)).toBe(true);
    expect(rail.scrollLeft).toBe(0);
    expect(wheel(-40)).toBe(false);          // at the start, going back: the page's
    rail.scrollLeft = 400;
    expect(wheel(60)).toBe(false);           // at the end (600 - 200), going on: the page's
    expect(wheel(10, 80)).toBe(false);       // a sideways swipe: the browser's own
    detach();
  });
  test("both feeder rails take it; the Meals rail shows the List rail's track; no text selection on a drag", () => {
    expect(APP).toContain('<div className="cat-rail" ref={feederRailRef}>');
    expect(APP).toContain('<div className="cat-rail" ref={railRef} role="group" aria-label="Good for">');
    expect(APP).toContain(".meals-feeder .meals-rail .lib-rail .cat-rail::-webkit-scrollbar { display: block; height: 4px; }");
    expect(APP).toContain(".feeder-rail .cat-rail { user-select: none; -webkit-user-select: none; }");
    expect(APP).toContain("if (node && ONE_ADD_ENABLED) detach.current = attachDesktopRail(node);");
  });
});

describe("the check-off toast in the Heads-up tone, clear of the tray (flag on)", () => {
  test("sand #F1E7D8, a teal ✓, dark text, the brown action; the dark ⚠ stays for real failures", () => {
    expect(APP).toContain('className={`check-undo${ONE_ADD_ENABLED ? " tone-headsup" : ""}`}');
    expect(APP).toContain('className={`check-undo check-undo-group${ONE_ADD_ENABLED ? " tone-headsup" : ""}`}');
    expect(APP).toContain(".check-undo.tone-headsup { background: #F1E7D8; color: #2C1A0E; border: 1px solid #C9A97A;");
    expect(APP).toContain(".check-undo.tone-headsup .check-undo-tick { color: #0A776D; font-weight: 900; }");
    expect(APP).toContain(".check-undo.tone-headsup .check-undo-btn { color: #8A5F3A; }");
    expect(APP).toContain('<div className="op-problem" role="alert" style={{\n            background: "#2C1A0E"');
  });
  test("it sits above the Wrap up bar, reserves room at the List's end while it shows, and never sits over the tray's head", () => {
    expect(APP).toContain("body:has(.wrapbar):not(:has(.modal-overlay, .rv-scrim, .rv-psheet-scrim, .lib-type-scrim, .item-picker.open, .meals-feeder.open, .board-menu-backdrop, .ask-editor)) .bottom-stack { --op-toast-above: 150px; }");
    expect(APP).toContain('{ONE_ADD_ENABLED && checkUndos.entries.length > 0 && <div className="check-undo-spacer" aria-hidden="true" />}');
    expect(APP).toContain("const overlap = headR.bottom + 8 - toastR.top;");
    // only a head the toast covers (prompt f4aa7ff): a head below the toast's bottom (off screen) never scrolls the List
    expect(APP).toContain("if (headR.top >= toastR.bottom) return;");
  });
});

describe("Part C (flag on): no + New item in Manage; Done / Clear + Show footers; Other is built in", () => {
  test("the List sheet: no \"+ New item\" (creating lives in the picker); Done with no filter, Clear + Show N items with one", () => {
    const at = APP.indexOf("// with any (★ Staples, an aisle), Clear + Show N items.");
    const sheet = APP.slice(at, at + 900);
    expect(at).toBeGreaterThan(0);
    expect(sheet).not.toContain("New item");
    expect(APP).not.toContain("onClick={() => { closeOrganize(); openAddItem({ category: null }); }}");
    expect(sheet).toContain("{stapleFilter || selectedCategories.size > 0 ? (");
    expect(sheet).toContain('<button type="button" className="lib-show" onClick={closeOrganize}>Done</button>');
  });
  test("the Meals sheet: Done with no filter; Clear + Show N meals with any", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    expect(APP).toContain('{oneAdd && !(draft.from || draft.made || draft.ours || (draft.occ && draft.occ !== "all")) ? (');
    expect(APP).toContain('<button type="button" className="lib-show" onClick={onShow}>Done</button>');
    void React; void renderToStaticMarkup;
  });
  test("Other: never listed under Your categories (so never deletable), whatever its case", () => {
    const { isBuiltInOther } = require("../App");
    expect(["Other", " other ", "OTHER"].every(isBuiltInOther)).toBe(true);
    expect(isBuiltInOther("Others")).toBe(false);
    expect(APP).toContain("!(ONE_ADD_ENABLED && isBuiltInOther(cat.rawName))");
  });
});
