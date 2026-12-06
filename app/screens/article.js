/* Article. STUB: the screen agent replaces the view.
   Contract: view(route, app) returns an html result; route.params holds the parsed address. */
import { html } from '../core/html.js';

export const title = 'Article';

export function view(route, app) {
  return html`
    <h1>Article</h1>
    <p data-params=${JSON.stringify(route.params)}>Placeholder</p>`;
}
