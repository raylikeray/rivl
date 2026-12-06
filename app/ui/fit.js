/* r3 item 9: a team name that is one long word ("Mercyhurst") cannot wrap, so before it is cut its cell takes the next
   size down (15 to 13, class is-small). Run after each paint and on resize; only cells marked is-word are measured. */
export function fitWords(root) {
  if (!root || !root.querySelectorAll) return;
  const cells = root.querySelectorAll('.mr-n.is-word');
  cells.forEach((e) => e.classList.remove('is-small'));
  const over = [...cells].filter((e) => e.scrollWidth > e.clientWidth + 1);
  over.forEach((e) => e.classList.add('is-small'));
}
