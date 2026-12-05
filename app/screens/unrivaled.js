/* Unrivaled (#unr, #unr/<club|game|player>/<id>). STUB: the screen agent replaces the view.
   Contract: view(route, app) returns an html result; route.params holds the parsed address. */
import { html } from '../core/html.js';

export const title = 'Unrivaled';

export function view(route, app) {
  return html`
    <button type="button" class="back" @click=${() => app.back()}>Back</button>
    <h1>Unrivaled</h1>
    <p data-params=${JSON.stringify(route.params)}>Placeholder</p>`;
}
