// Small shared rules for the data jobs: which season it is, and when a new list must not replace the saved one.
// Pure functions, no network. Tests: node --test tests/job/season.test.mjs

// College seasons are named for the year they end, and the next one takes over in July. The calendar year alone is wrong:
// on 1 January the season being played is still this one.
export const collegeSeason = now => now.getUTCMonth() >= 6 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();

// Seasons to try, newest first. The WNBA has no games from January to May, so last season stays until the new one starts.
export const proSeasons = (league, now) => { const y = now.getUTCFullYear(); return league === 'wnba' ? [y + 1, y, y - 1] : [y + 1, y]; };

// Why a freshly built league list should not replace the saved one, or null when it is fine.
export function refuse(prev, next) {
  const had = prev?.players?.length || 0, got = next?.players?.length || 0;
  if (!had) return null;
  if (!got) return `came back empty (saved list has ${had})`;
  if ((next.year || 0) < (prev.year || 0)) return `went back from ${prev.year} to ${next.year}`;
  if (next.year === prev.year && got < had * 0.3) return `shrank from ${had} to ${got}`;
  return null;
}

// A CSS-module class name without its build hash. Both orders the site has used read the same:
// styles_game__a1b2c -> game, styles-module__a1b2c__game -> game
export const partNames = className => String(className || '').split(/\s+/).map(t => (/^styles_([A-Za-z]+)__/.exec(t) || /^styles-module__.+__([A-Za-z]+)$/.exec(t) || [])[1]).filter(Boolean);

// Unrivaled says a result in the game link's label: "Mist 72, Hive 56, final. Box score" -> [72, 56]. Anything not final -> null
export const finalOf = label => { const m = /^\D.*? (\d{1,3}), .+? (\d{1,3}), final\b/i.exec(String(label || '')); return m ? [+m[1], +m[2]] : null; };
