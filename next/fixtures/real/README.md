# Real ESPN fixtures (`?fx=real`)

Raw ESPN answers read through a browser on Sat Dec 5 2026 (US Central) and saved under `espn/`. Open the app as
`/rivl/app/?fx=real#today`: `boot.js` (a plain script tag in `app/index.html`) loads `loader.js`, which sets the clock
to `manifest.json` `now` and answers every ESPN address listed in `manifest.json` `files` from the saved file. RV and HW
run their normal live path; nothing in them changes. An ESPN address with no saved answer gets a 404 (as a missing feed
would) and is listed in `window.RVREAL.misses`. Local `data/*.json` files are served as they are.

Trimmed: `links`, `uid`, `guid`, `$ref`, geo and device restriction lists, long descriptions, most plays and
win-probability points, and slates cut to the events read in full (see `read` in the manifest). Every value kept is as
ESPN sent it, including quirks: summary team stats send percents as whole numbers ("44" for 32-72), header line scores
carry only `displayValue`, scoreboard odds and the summary's `pickcenter` carry betting lines, and a recap headline
starts with an em dash.

Add a capture: save the answer as `espn/<name>.json` and add `"<exact address the app asks for>": "<name>.json"` to
`files`. `python3 tools/test_real.py` checks the main screens against this set.
