// Runs before every build: stops it when files the game needs are missing, so that a broken game is never published.
import { existsSync, readdirSync, readFileSync } from 'node:fs'; import { execSync } from 'node:child_process'; import { PARTS } from '../src/people/wardrobe.js';
const bad = [], need = (f) => { if (!existsSync('public/' + f)) bad.push('missing: public/' + f); };
for (const f of ['art/moves.json', 'art/moves.bin', 'things/organs.json', 'things/organs.bin']) need(f);
const src = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? src(`${d}/${e.name}`) : e.name.endsWith('.js') ? [readFileSync(`${d}/${e.name}`, 'utf8')] : [])).join('\n');
const code = src('src'), of = (d) => readdirSync('public/' + d);
for (const d of ['people', 'things']) for (const f of of(d)) if (f.endsWith('.json')) need(`${d}/${f.replace('.json', '.bin')}`);
for (const m of new Set(code.match(/\b(?:hvt|sniper|desert|jungle|urban|arctic)_[a-z]+\b/g))) if (new RegExp(`who: *'${m}'|clothes: *'${m}'`).test(code)) for (const f of PARTS[m] ? PARTS[m].map((q) => q[0]) : [m]) for (const e of ['.json', '.bin', '_c.webp', '_n.webp']) need(`people/${f}${e}`); // a part is played by the figures in the wardrobe
for (const id of of('models')) need(`models/${id}/info.json`);
// on the machine where the game is made: everything in public/ must also be in the repository
if (existsSync('.git') && !process.env.CI) for (const o of ['-o', '-oi']) { const l = execSync(`git ls-files ${o} --exclude-standard public`, { encoding: 'utf8' }).trim(); if (l) bad.push(...l.split('\n').map((f) => 'not in the repository, so it would be missing online: ' + f)); }
if (bad.length) { console.error([...new Set(bad)].slice(0, 40).join('\n')); process.exit(1); } console.log('All game files are there.');
