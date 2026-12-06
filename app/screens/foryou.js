/* For you tab root (#foryou). Placeholder from round 6 stream AA so the app runs; stream AB writes the real screen. */
import { html } from '../core/html.js';
import * as ui from '../ui/components/index.js';

export const title = 'For you';

export function view() {
  return html`<div class="pg pg--foryou">${ui.topBand({ title: 'For you' })}<div class="stack">${ui.card({ body: ui.empty('For you is on its way') })}</div></div>`;
}
