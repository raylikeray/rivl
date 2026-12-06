/* r3 item 9: a team name that is one long word ("Mercyhurst") cannot wrap, so before it is cut its cell takes the next
   size down (15 to 13, class is-small). Run after each paint and on resize; only cells marked is-word are measured. */
export function fitWords(root) {
  if (!root || !root.querySelectorAll) return;
  const cells = root.querySelectorAll('.mr-n.is-word');
  cells.forEach((e) => e.classList.remove('is-small'));
  const over = [...cells].filter((e) => e.scrollWidth > e.clientWidth + 1);
  over.forEach((e) => e.classList.add('is-small'));
}

/* The league pill row (components/chrome.js leaguePills, class pills--lg) on every screen: all six pills in one row,
   never scrolled and never clipped. When the labels and counts run long (a 150 game Saturday, a 360 wide phone) the row
   steps down to tighter type and padding until it fits (tokens: --lp-*). Run after each paint and on resize. */
export function fitPills(root = document) {
  root.querySelectorAll('.pills--lg').forEach((row) => {
    if (!row.clientWidth) return;   // a hidden tab keeps its last fit
    row.removeAttribute('data-fit');
    for (const step of ['1', '2', '3']) { if (row.scrollWidth <= row.clientWidth + 1) break; row.setAttribute('data-fit', step); }
  });
}
let pillsWired = false, pillsQueued = false;
export function fitPillsSoon() {
  if (typeof window === 'undefined') return;
  if (!pillsWired) { pillsWired = true; let t = 0; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => fitPills(), 80); }); }
  if (pillsQueued) return; pillsQueued = true;
  requestAnimationFrame(() => { pillsQueued = false; fitPills(); });
}
