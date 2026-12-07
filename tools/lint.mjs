#!/usr/bin/env node
/* RIVL design-system lint. No dependencies.

     node tools/lint.mjs app            lint every .css, .js, .mjs, .html and .svg file under app/
     node tools/lint.mjs a.css b.js     lint these files

   Exit code 1 when anything fails, with one line per finding: path:line: rule: message.

   Rules
     colour      raw hex, rgb(), rgba(), hsl(), hsla() outside app/ui/tokens.css
     px          a raw px length (other than 0) outside app/ui/tokens.css
     important   !important anywhere
     style       an inline style: a style="..." attribute, <style> in HTML, element.style writes, setAttribute('style').
                 Allowed: style=${fn(...)} in a template where fn is imported from ui/color.js or ui/photo.js, and inside
                 those two files only --team* and --photo-* custom properties.
     html        innerHTML, outerHTML or insertAdjacentHTML writes, document.write, unsafeHTML
     dash        an em dash (U+2014) anywhere
     blue        one of the banned blues (#374EF6, #2C6BED, #1D5FE0, #0F1B3D, #7A8BFF) anywhere, tokens.css included (round 10:
                 no blue in the system)
   A line holding "lint-allow <rule>" in a comment is exempt from that rule (used once: the renderer's own template parse).
   Comments are not checked for colour, px or dash. */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, basename, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXT = /\.(css|js|mjs|html|svg)$/;
const TOKENS = /(^|[\\/])ui[\\/]tokens\.css$/;
const STYLE_HELPERS = /(^|[\\/])ui[\\/](color|photo)\.js$/;

/* Replace comments with spaces (newlines kept so line numbers hold). Strings are respected for JS. */
export function stripComments(text, kind) {
  let out = '';
  let i = 0;
  const n = text.length;
  let quote = '';
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (quote) {
      out += c;
      if (c === '\\' && kind !== 'css') { out += d || ''; i += 2; continue; }
      if (c === quote) quote = '';
      i++;
      continue;
    }
    if (kind === 'html' && text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      const stop = end < 0 ? n : end + 3;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (c === '/' && d === '*' && kind !== 'html') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (c === '/' && d === '/' && kind === 'js' && !/[:\\]$/.test(out)) {
      const end = text.indexOf('\n', i);
      const stop = end < 0 ? n : end;
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }
    if ((c === '"' || c === "'" || c === '`') && kind === 'js') quote = c;
    out += c;
    i++;
  }
  return out;
}

const COLOUR = /(^|[^\w&$-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|\b(?:rgba?|hsla?)\s*\(/;
const PX = /(^|[^\w.$-])(?!0+(?:\.0+)?px)\d*\.?\d+px\b/;
const IMPORTANT = /!\s*important/i;
const RAWHTML = /\.(?:innerHTML|outerHTML)\s*\+?=(?!=)|\.insertAdjacentHTML\s*\(|\bdocument\.write(?:ln)?\s*\(|\bunsafeHTML\b/;
const DASH = /\u2014/;
const BLUE = /#(?:374EF6|2C6BED|1D5FE0|0F1B3D|7A8BFF)(?![0-9A-Fa-f])/i;

/** Lint one file's text. Returns [{line, rule, message}]. */
export function lintText(path, text) {
  const kind = /\.css$/.test(path) ? 'css' : /\.(html|svg)$/.test(path) ? 'html' : 'js';
  const isTokens = TOKENS.test(path);
  const isHelper = STYLE_HELPERS.test(path);
  const raw = text.split('\n');
  const code = stripComments(text, kind).split('\n');
  const found = [];
  const allowed = (i, rule) => new RegExp('lint-allow\\b[^\\n]*\\b' + rule + '\\b').test(raw[i]);
  const add = (i, rule, message) => { if (!allowed(i, rule)) found.push({ line: i + 1, rule, message }); };

  // names imported from the style helpers, the only calls allowed in style=${...}
  const helpers = new Set();
  if (kind === 'js') {
    const re = /import\s*\{([^}]*)\}\s*from\s*['"][^'"]*ui\/(?:color|photo)\.js['"]/g;
    let m;
    while ((m = re.exec(text))) m[1].split(',').forEach((s) => { const nm = s.trim().split(/\s+as\s+/).pop(); if (nm) helpers.add(nm); });
  }

  code.forEach((line, i) => {
    if (!isTokens) {
      const c = line.match(COLOUR);
      if (c) add(i, 'colour', 'raw colour "' + c[0].trim() + '": use a token from ui/tokens.css');
      const p = line.match(PX);
      if (p) add(i, 'px', 'raw length "' + p[0].trim() + '": use a token from ui/tokens.css');
    }
    if (IMPORTANT.test(line)) add(i, 'important', '!important is not allowed: use cascade layers');
    if (RAWHTML.test(line)) add(i, 'html', 'raw HTML write: render with html`` from core/html.js');
    const bl = line.match(BLUE);
    if (bl) add(i, 'blue', 'banned blue ' + bl[0] + ': the system has no blue (round 10)');
    if (DASH.test(raw[i])) add(i, 'dash', 'em dash: rewrite the sentence (no em dashes in RIVL copy or code)');

    // inline styles
    if (kind === 'html') {
      if (/\sstyle\s*=/.test(line)) add(i, 'style', 'inline style attribute: use classes from ui/*.css');
      if (/<style[\s>]/i.test(line) && !/\.svg$/.test(path)) add(i, 'style', '<style> block: styles live in ui/*.css');
    }
    if (kind === 'js') {
      const re = /\sstyle=(["']|\$\{\s*([A-Za-z_$][\w$]*)\s*\()?/g;
      let sm;
      while ((sm = re.exec(line))) {
        if (!(sm[2] && helpers.has(sm[2]))) add(i, 'style', 'inline style: only style=${teamVars(...)} or a photo helper imported from ui/color.js or ui/photo.js');
      }
      if (/\.style\.(?!setProperty\b)[A-Za-z]+\s*=(?!=)|\.style\s*=(?!=)|\.style\.cssText/.test(line)) add(i, 'style', 'element.style write: use a class, or a custom property from ui/color.js or ui/photo.js');
      const sp = line.match(/\.style\.setProperty\s*\(\s*(['"`])([^'"`]*)/);
      if (sp && !(isHelper && /^--(team|photo-)/.test(sp[2]))) add(i, 'style', 'style.setProperty is only for --team* and --photo-* in ui/color.js and ui/photo.js');
      if (/setAttribute\s*\(\s*['"`]style['"`]/.test(line)) add(i, 'style', "setAttribute('style') is not allowed");
      if (isHelper) {
        const props = line.match(/--[\w-]+\s*:/g) || [];
        props.forEach((pr) => { if (!/^--(team|photo-)/.test(pr)) add(i, 'style', 'the style helpers may set only --team* and --photo-* (found ' + pr.replace(':', '') + ')'); });
      }
    }
  });
  return found;
}

export function walk(target) {
  const st = statSync(target);
  if (st.isFile()) return EXT.test(target) ? [target] : [];
  const out = [];
  for (const name of readdirSync(target).sort()) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    out.push(...walk(join(target, name)));
  }
  return out;
}

export function lintPaths(paths) {
  const findings = [];
  for (const p of paths) {
    for (const f of walk(p)) {
      for (const x of lintText(f, readFileSync(f, 'utf8'))) findings.push({ file: f, ...x });
    }
  }
  return findings;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  if (!args.length) { console.error('usage: node tools/lint.mjs <dir or file>...'); process.exit(2); }
  const t0 = Date.now();
  const findings = lintPaths(args);
  for (const f of findings) console.log(relative(process.cwd(), f.file).split(sep).join('/') + ':' + f.line + ': ' + f.rule + ': ' + f.message);
  const files = args.reduce((n, a) => n + walk(a).length, 0);
  console.log((findings.length ? findings.length + ' problem' + (findings.length === 1 ? '' : 's') : 'clean') + ' in ' + files + ' files (' + (Date.now() - t0) + ' ms)');
  process.exit(findings.length ? 1 : 0);
}
export const _name = basename(fileURLToPath(import.meta.url));
