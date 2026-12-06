/* Following tab root (#following). Placeholder so the route, the tab and the tests run: stream B's screen replaces this
   file whole. */
import { html } from '../core/html.js';
import * as ui from '../ui/components/index.js';

export const title = 'Following';

export function view() {
  return html`<div class="pg pg--following">
    ${ui.pageHeader({ title: 'Following', actions: [{ icon: 'find', label: 'Search', href: '#search' }] })}
    <div class="stack">${ui.card({ body: ui.empty('Your teams and players will show here') })}</div></div>`;
}
