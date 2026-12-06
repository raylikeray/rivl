/* r3 item 9: a team name that is one long word ("Mercyhurst") cannot wrap, so before it is cut its cell takes the next
   size down (15 to 13, class is-small). Run after each paint and on resize; only cells marked is-word are measured. */
export function fitWords(root) {
  if (!root || !root.querySelectorAll) return;
  const cells = root.querySelectorAll('.mr-n.is-word, .sr--h .sr-n');   // round 5 X: the one-line game row's names step down before the ellipsis
  cells.forEach((e) => e.classList.remove('is-small', 'is-xsmall', 'is-tight'));
  const over = [...cells].filter((e) => e.scrollWidth > e.clientWidth);
  over.forEach((e) => e.classList.add('is-small'));
  /* round 5: Games rows are 17 px, so a long word may need a second step (17, 15, 13) before it is cut */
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
