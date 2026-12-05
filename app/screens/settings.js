/* Settings (#settings[/<cat>]). STUB: the screen agent replaces the view.
   Contract: view(route, app) returns an html result; route.params holds the parsed address. */
import { html } from '../core/html.js';

export const title = 'Settings';

export function view(route, app) {
  return html`
    <button type="button" class="back" @click=${() => app.back()}>Back</button>
    <h1>Settings</h1>
    <p data-params=${JSON.stringify(route.params)}>Placeholder</p>`;
}
