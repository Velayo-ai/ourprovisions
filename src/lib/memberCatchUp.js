// THE MEMBER LIST CATCHES UP (Dan's walk 2026-12-06; prompt d02c541 Part 2). The open place's members load on a switch;
// the list polls every 2 s. A person who joins while the place is open used to stay unknown ("1 aboard", no "Added
// by") until a switch. Two triggers, neither a new poll:
//   1. a list poll returns a contributor who isn't a member we know (and has no name from get_contributor_names):
//      refresh the members, at most once per CATCH_UP_GAP_MS per place, so someone who really can't be resolved (left,
//      or a closed account) doesn't loop;
//   2. the 30 s presence read (get_my_households, 097's member_count) disagrees with the member list this phone holds
//      for the open place (a join and a leave between two reads still disagree with the held list), once per new count.
// A contributor who has left is still named ("Added by <first name>", first name only, from get_contributor_names);
// "someone who left" only when no name exists.

export const CATCH_UP_GAP_MS = 10000;
export const LEFT_LABEL = "someone who left";

// Contributor user ids that neither the members nor the contributor-name lookup account for.
export function unknownContributors(contributorRows, members, names = new Map(), unnamed = new Set()) {
  const known = new Set((members || []).map((m) => m.user_id));
  const out = [];
  (contributorRows || []).forEach((c) => {
    const id = c && c.user_id;
    if (id && !known.has(id) && !names.has(id) && !unnamed.has(id) && !out.includes(id)) out.push(id);
  });
  return out;
}

// One catch-up per place per gap.
export function catchUpDue(lastAt, now = Date.now(), gap = CATCH_UP_GAP_MS) {
  return !lastAt || now - lastAt >= gap;
}

// The name an "Added by" shows for a contributor: the member profile's, then the contributor-name lookup's first name,
// then "someone who left" once the lookup has answered without one; null while still unknown (nothing shown, as today).
export function contributorName(userId, profile, names = new Map(), unnamed = new Set()) {
  if (profile && profile.users && profile.users.full_name) return profile.users.full_name;
  if (names.has(userId)) return names.get(userId);
  if (unnamed.has(userId)) return LEFT_LABEL;
  return null;
}

// Trigger 2: the presence read's head count for the open place disagrees with the members held here, and this count
// hasn't already been chased (a disagreement a refresh can't settle doesn't refresh every 30 s). null = not sent (pre-097).
export function memberCountDisagrees(serverCount, heldCount, lastChased) {
  return typeof serverCount === "number" && typeof heldCount === "number" && serverCount !== heldCount && serverCount !== lastChased;
}
