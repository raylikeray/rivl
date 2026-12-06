// Small readers shared by the recruit job (scripts/prepranks.mjs) and its tests (tests/job/recruits.test.mjs).

// A profile's commitment line, read as text: "● Committed LOCK Baylor Bears since Nov 2026". PrepRanks prints its own
// badges between the status and the school (LOCK, FLIP WATCH); they are not part of the school's name. Only known
// badge words are taken off, so an all-capital school (LSU, UCLA, TCU) is never cut.
const BADGES = /^(?:(?:LOCK|FLIP WATCH)\s+)+/;
export function commitOf(text) {
  const m = String(text || '').match(/● (Committed|Signed|Enrolled) (.+?) since (\w+ \d{4})/);
  if (!m) return null;
  const badges = (m[2].match(BADGES) || [''])[0];
  const school = m[2].slice(badges.length).trim();
  if (!school) return null;
  return { status: m[1], school, flip: /FLIP WATCH/.test(badges), lock: /LOCK/.test(badges), since: m[3] };
}
