// Controleert de gebouwde index.html: precies één CSP, letterlijk gelijk aan EXPECTED_CSP (uit de
// workflow), vóór elk script en elke stylesheet, en geen inline script.
// Lokaal: EXPECTED_CSP="..." node scripts/check-dist.mjs (in site/, na npm run build).
import { readFileSync } from 'node:fs';

const expected = process.env.EXPECTED_CSP;
const fail = (msg) => { console.error('check-dist: ' + msg); process.exit(1); };
if (!expected) fail('EXPECTED_CSP ontbreekt');

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/gi)];
if (metas.length !== 1) fail(`verwacht precies één CSP-meta, gevonden: ${metas.length}`);
const csp = metas[0][1].replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
if (csp !== expected) fail(`CSP wijkt af.\n  gebouwd:   ${csp}\n  verwacht:  ${expected}`);

// De meta geldt alleen voor wat erna komt: hij moet vóór het eerste script en de eerste stylesheet staan.
const at = metas[0].index;
const firstLoad = html.search(/<script\b|<link\b[^>]*rel="(?:stylesheet|modulepreload)"|<style\b/i);
if (firstLoad !== -1 && firstLoad < at) fail('CSP-meta staat na een script of stylesheet');

// Geen inline script: elk <script> heeft een src en is leeg.
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
  if (!/\bsrc=/.test(m[1]) || m[2].trim()) fail('inline script gevonden: ' + m[0].slice(0, 80));
}
console.log('check-dist: CSP en scripts in orde.');
