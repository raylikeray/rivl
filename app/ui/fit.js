/* r3 item 9, round 10: a game row's team name never wraps (ui/r7.css .gr-n), so a name too long for its line takes the
   next sizes down (16, 14, 12) before the ellipsis, which is the last resort. Run after each paint and on resize. */
export function fitWords(root) {
  if (!root || !root.querySelectorAll) return;
  const cells = root.querySelectorAll('.gr-n');
  cells.forEach((e) => e.classList.remove('is-small', 'is-xsmall', 'is-tight'));
  const over = [...cells].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth);
  over.forEach((e) => e.classList.add('is-small'));
  over.filter((e) => e.scrollWidth > e.clientWidth).forEach((e) => e.classList.add('is-xsmall'));
  /* round 5 F: a twelve letter word at 13 px on a 360 px phone ("Northwestern") can still be a few pixels over: it closes
     its letter spacing a little rather than be cut (no third size step) */
  over.filter((e) => e.scrollWidth > e.clientWidth).forEach((e) => e.classList.add('is-tight'));
}

/* The league pill row (components/chrome.js leaguePills, class pills--lg) on every screen. Round 5: the pills keep one
   readable size (14 px text, 36 px tall) and the row scrolls sideways when it runs long; nothing is shrunk to fit. All
   this does is keep the selected pill in view. Run after each paint and on resize. */
export function fitPills(root = document) {
  root.querySelectorAll('.pills--lg').forEach((row) => {
    if (!row.clientWidth) return;   // a hidden tab keeps its place
    row.removeAttribute('data-fit');
    const on = row.querySelector('.pill[aria-selected="true"]'); if (!on) return;
    const a = on.getBoundingClientRect(), b = row.getBoundingClientRect();
    if (a.left < b.left) row.scrollLeft -= b.left - a.left + 8; else if (a.right > b.right) row.scrollLeft += a.right - b.right + 8;
  });
}
let pillsWired = false, pillsQueued = false;
export function fitPillsSoon() {
  if (typeof window === 'undefined') return;
  if (!pillsWired) { pillsWired = true; let t = 0; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => fitPills(), 80); }); }
  if (pillsQueued) return; pillsQueued = true;
  requestAnimationFrame(() => { pillsQueued = false; fitPills(); });
}

/* Round 11 audit 2 m3: a section pill row (.spl: the Leagues sections, the profile views) opens with its selected pill in
   view (#league/ncaam/recruits had Recruits cut off at the right). Only when the selection is new to the row, so a row
   the person has scrolled by hand is left where they put it on a repaint. Run after each paint. */
export function fitSelected(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('.spl').forEach((row) => {
    if (!row.clientWidth || row.scrollWidth <= row.clientWidth) return;
    const on = row.querySelector('[aria-selected="true"]'); if (!on) return;
    const k = on.textContent.trim(); if (row.rvFit === k) return; row.rvFit = k;
    const a = on.getBoundingClientRect(), b = row.getBoundingClientRect(), m = 8;
    if (a.left < b.left + m) row.scrollLeft -= b.left + m - a.left; else if (a.right > b.right - m) row.scrollLeft += a.right - (b.right - m);
  });
}
