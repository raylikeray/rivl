/* Round 6 AD: a video card opens the clip that was tapped, in Watch. clipHref(clip) is the card's address,
   #watch/<clip id>; the clip itself is kept here (in memory) so Watch can show it even when the Watch feed does not hold
   it (a team's or a game's clip). A reload of #watch/<id> finds the clip in the feed, else opens Watch at its top. */
const LINKED = new Map();

/** clipHref(c): '#watch/<id>' for a clip (a raw RV clip, or a model item holding one as .clip); '#watch' with no id. */
export function clipHref(c) {
  const raw = c && c.clip ? c.clip : c;
  if (!raw || raw.id == null || raw.id === '') return '#watch';
  LINKED.set(String(raw.id), raw);
  return '#watch/' + encodeURIComponent(String(raw.id));
}

/** linkedClip(id): the raw clip a card linked to, or null. */
export const linkedClip = (id) => LINKED.get(String(id)) || null;
