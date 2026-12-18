# SPEC_household_categories.md — A household's categories are saved, for everyone in it

**Status:** Design settled in the design chat, 2026-12-17. Not built.
**Scope:** OurProvisions · categories (View & filter, Add to our list, New item, Edit item) · migration 100
**Builds:** `SPEC_manage_categories.md` **D9** (decided 2026-11-06, never built) and **D5** (rename is one server call), plus D4's delete as an RPC. That spec stays in `active/` for what this one leaves out (list → detail, Ask detail, convert to Ask).
**Retires:** the 2026-11-10 interim rule "a created-but-empty category is pruned when View & organize opens".

---

## Why

Dan's phone walk, 2026-12-17 06:10–06:13 (prod), screenshots in the design chat:

1. He created **Test2** in View & filter. It showed as "0 items" in **Your categories** and in the **Aisles** chips, but nothing there let him add an item to it.
2. He closed View & filter and opened it again. Test2 was gone and had to be created again.
3. Searching for a new item opened the New item sheet, where Test2 was offered, because the prune hadn't run yet.
4. **Edit item** on an existing item did not offer Test2. It had already been pruned.

All four have the same cause. **A category isn't saved anywhere.** It is only the text on items (`catalog_items.category`). A new category lives in one phone's memory (`householdCategories` in `App.js`) until an item is filed under it, and View & filter drops it each time it opens. Two worse effects follow:

- **An empty category exists only on the phone that created it.** A category Dan makes is invisible to the rest of his household until someone files an item there. That's wrong for a shared household app.
- **Moving the last item out makes a category vanish.** This was the 11-06 case: moving the last two Breads items to Pantry made Breads disappear.

The 06-12 ruling "revisit only on user friction" and the 11-10 prune were interim answers. The friction has arrived. Doing this now also helps store ordering, which comes next: it learns aisle order per store, category by category, so it needs categories that stay put.

## Decisions (Dan, 2026-12-17)

**H1. A names table: D9's (b-light), as decided on 11-06.**
- A new table, `public.household_categories`:
  - `id uuid` primary key, default `gen_random_uuid()`
  - `household_id uuid` not null, references `households` on delete cascade
  - `name text` not null
  - `created_by uuid`, set to the caller's internal user id
  - `created_at timestamptz` default `now()`
- **Unique per household, ignoring case and surrounding spaces:** `unique (household_id, lower(btrim(name)))`.
- A check: `btrim(name) = name` and its length is between 1 and 40.
- **Items keep their text label.** `catalog_items.category` doesn't change. Nothing references a category row by id. That's (b-full), and it's for store ordering to decide.
- **A standard category is never stored.** The table holds the household's own categories only. One SQL function, `public.is_standard_category(text)`, holds the standard set Step 0 confirms (`CATEGORY_ORDER` plus the built-in Other). Every RPC refuses a standard name with `22023`, so the guard isn't just a hidden button.

**H2. One category list, everywhere.**
- The list is the standard set, then the household's saved categories, then any custom category still found on a live item. The last part is a safety net. After the backfill it should add nothing, and the trigger in H4 keeps it that way.
- Every place that lists categories reads that one list:
  - the Aisles chips;
  - View & filter → Your categories;
  - Add to our list's aisles, including the faded empty aisle built 12-16;
  - the New item category pills;
  - the Edit item category picker;
  - the delete confirm's "move to" picker.
- **Order everywhere:** the standard set in `CATEGORY_ORDER`, then the household's own categories A to Z, ignoring case. Dan saw Test, Test3, Test2, Test4 in the quick-add chooser on 12-17.
- **The standard set is always offered in every picker, even when the household has no item in it.** Dan's "My Test Household" on 12-17 had no Bakery in View & filter's Aisles or in the quick-add chooser, so a new item couldn't be filed in Bakery. In Add to our list, an empty standard aisle follows the 12-16 faded empty-aisle rule.
- The saved categories load with the catalog and refresh on the catalog poll (every 20 s, plus a tick on reconnect). A category made on Dan's phone shows on Helen's within one poll.
- **Remove the 11-10 prune** and the session-only set it pruned.

**H3. Writes go only through RPCs.**
- Members can read the table, and only through RLS: a `SELECT` policy using `is_member_of(household_id)`. No role gets `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on it.
- All writes go through three RPCs. Each one:
  - is `SECURITY DEFINER` with `search_path = ''` and schema-qualified names;
  - checks membership first and returns `42501` on failure;
  - takes the household lock that 085's quantity writers use, so two members can't race a rename against a delete;
  - is revoked from public, anon and service_role, then granted to authenticated only.

| RPC | Does | Refuses (`22023` unless noted) |
|---|---|---|
| `create_household_category(p_household_id, p_name)` → text | Trims the name. If it matches an existing category ignoring case, it returns that stored name and inserts nothing, so creating it twice is harmless. Otherwise it inserts the row and returns the name. | empty, over 40 characters, or a standard name |
| `rename_household_category(p_household_id, p_old, p_new)` → int | In one transaction, renames the saved row and re-labels every live, non-global catalog item of the household from `p_old` to `p_new`. Returns the number of items re-labelled. A change of case only ("test2" → "Test2") is allowed. | `p_old` not found or standard; `p_new` empty, over 40, standard, or already another category's name |
| `delete_household_category(p_household_id, p_name, p_move_to)` → int | If live items carry `p_name`, `p_move_to` is required: either a standard name or another saved category. Those items move there, then the row is deleted. With no items, the row is just deleted and `p_move_to` is ignored. Returns the number moved. **Never deletes or soft-deletes a catalog item** (D4's rule). | `p_name` not found or standard; items exist and `p_move_to` is missing, equal to `p_name`, or unknown |

- Only household rows (`is_global = false`, `deleted_at is null`) are re-labelled or moved, and `list_items` is never touched.
- Seed items sit in standard categories, which these RPCs never take. Step 0 must confirm that no seed item carries a custom category name. If one does, stop and report it: D5's old copy-and-hide path for seed items isn't built here.

**H4. A trigger keeps the table complete.**
- An `AFTER INSERT OR UPDATE OF category` trigger on `catalog_items`:
  - It fires for rows with `is_global = false` and `deleted_at is null` whose category isn't standard.
  - It inserts that name into `household_categories` with `on conflict do nothing`.
- This catches every path that files an item under a new name without going through `create_household_category`:
  - the New item sheet's "+ New category";
  - Edit item;
  - meal ingredients;
  - Ask;
  - an old installed build during the rollout.
- The table can never fall behind the items, and no client path has to remember the RPC.

**H5. Backfill once.**
- Migration 100 inserts every distinct custom category already on a live household item, per household.
- It keeps the most common spelling when names differ only by case. Report any such cases.
- The proofs read back the counts per environment.

**H6. The workflow, on the phone.**
- **Create** (View & filter's "+ New category", or the New item sheet's) calls `create_household_category`.
  - The chip shows at once and is removed again if the call fails, with the usual error line.
  - Creating needs a connection. Offline, use the calm off-grid notice and don't queue it, since nobody makes categories in a shop.
- **An empty category's row in View & filter** reads "0 items · **+ Add item**". That opens New item with the category already picked (`openAddItem({ category })`).
  - Its `aria-label` is the fixed "Add an item to this category", never the category's name.
- **Add to our list** keeps the 12-16 empty aisle: the faded real emoji, the name, and "+ New {name} item". It now survives a reload and shows for every member. This is the way to add to a category from the list.
- **Delete, empty:** the trash deletes at once with an **Undo** toast, as swipe-remove does. Undo calls `create_household_category` with the same name.
- **Delete, with items:** keep today's confirm with its required "move to" picker, now calling `delete_household_category`. No Undo.
- **Rename** calls `rename_household_category` and replaces the client loop.
- **Edit item** offers every category from H2, empty ones included.

## Out of scope

- Reordering categories, and per-store aisle order. Store ordering builds on this, and (b-full) is its decision.
- `SPEC_manage_categories.md` D1–D3, D6–D8: list → detail, convert to Ask, the Ask detail.
- Renaming or deleting standard categories.
- Queuing category writes offline.

## Migration 100 (dev first)

- **Files:**
  - `100_household_categories.sql`: the table, the check, the unique index, RLS and its policy, the grants, `is_standard_category`, the three RPCs, the trigger and the backfill;
  - `100_proofs.sql`;
  - `100_rollback.sql`: drop the trigger, the RPCs, the function and the table. Nothing else is touched, so the rollback loses only the saved names, and items keep theirs.
- **Grants (the CLAUDE.md rule):** revoke all on the table from `public`, `anon` and `authenticated`, then grant `SELECT` to `authenticated`. Read back `information_schema.role_table_grants`: the closing SELECT must show exactly `authenticated: SELECT`. Read back each RPC's ACL through `aclexplode`.
- **Function bodies:** read back the CR-stripped md5 of `prosrc` for every function.
- **Proofs, in savepoints, rolled back:**
  - create twice ignoring case gives one row;
  - a standard name is refused;
  - rename moves the row and the items, and a rename onto an existing name is refused;
  - delete with items and no target is refused, and delete with a target moves the items and deletes none;
  - delete empty works;
  - a non-member gets `42501` on every RPC and reads zero rows;
  - the trigger registers a name filed by a plain insert;
  - the backfill counts match the distinct custom categories on live items.
- **Prod:**
  - a separate prod copy with the system-id preflight (`7606130613603586966`), run with `db query --remote`, on Dan's yes only;
  - the backfill counts read back on prod;
  - prod promotion runs the full set on the exact commit first.

## Step 0 (Claude Code, read-only, then continue unless a stop condition hits)

1. The exact standard set, with raw names: is Other built in? Is the raw name "Bakery" while the screen says "Bakery & Bread"?
2. **Stop condition:** any seed (`is_global`) catalog item, on dev or prod, whose category isn't standard.
3. Per environment: the number of households and distinct custom categories the backfill will insert, and any names that differ only by case.
4. Every reader and writer of `householdCategories`, `categories` and `selectedCategories`, including:
   - the rail;
   - the Staples predicate;
   - the 12-16 empty aisle;
   - `onRegisterCategory`;
   - the meal ingredient path;
   - Ask.
5. Every path that writes `catalog_items.category`, to confirm the trigger covers them.
6. The next free migration number (expected 100).
7. The household lock 085 uses, and its exact call.
8. Why "My Test Household" (dev) shows no Bakery in View & filter's Aisles or in the quick-add "Add '…' to" chooser. Are its Bakery items hidden or deleted, and is the list built from items even for standard categories? Name every picker that drops an empty standard category.
9. The quick-add row's category chip: why "Test" showed **Other ▾** and "Hh" showed no chip (Dan, 12-17 21:00). Report the rule. Don't change it in this build.

**Stop and report** if #2 finds anything, or if #4/#5 shows a path the trigger can't cover.

## Done when (dev, then prod)

| # | Do | See |
|---|---|---|
| 1 | Create Test2 in View & filter, close it, open it again; reload the app | Test2 still there, "0 items", in the chips and in Add to our list as the faded aisle |
| 2 | Create Test2 on phone A | It shows on phone B within one catalog poll |
| 3 | Edit any custom item | Test2 is offered; save it there, and Test2 reads "1 item" |
| 4 | Move that last item out of Test2 | Test2 stays, "0 items" (the 11-06 case) |
| 5 | "+ Add item" on Test2's row | New item opens with Test2 picked |
| 6 | Trash Test2 (empty), then Undo | It's gone everywhere; Undo brings it back |
| 7 | Trash a category with items | The move picker is required; the items land in the target, and none are deleted |
| 8 | Rename on A | B shows the new name with its items; nothing is left under the old name |
| 9 | Create "test2" next to "Test2", or "Dairy" | No duplicate; "Dairy" is refused |
| 9a | Open the quick-add chooser, Edit item and New item in a household with no Bakery item | Every standard category is offered, Bakery included, then the household's own A to Z |
| 10 | A non-member calls the RPCs or reads the table | `42501` / zero rows (proofs) |

- Jest covers the client list (H2), the optimistic create and its roll-back, and the empty-delete Undo.
- Harness: a new walk `categories-persist` covering rows 1, 2, 3, 4, 6 and 8 across two sessions. Map it in `walkmap.json` in the same round.
- **Run policy:** a migration means the full set per prompt (Incubate escalation).

## Telemetry / privacy

Category names are household data. No category name may appear in an allow-listed replay class, an `aria-label`, an `<option value>` (`CategorySelect` keeps index values) or a span attribute. The new "+ Add item" link and the Undo toast carry fixed text.
