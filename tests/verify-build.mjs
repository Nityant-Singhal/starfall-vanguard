// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MAX_GZIP_BYTES = 500 * 1024;

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('FAIL: dist/ directory does not exist.');
  process.exit(1);
}

const files = walk(DIST_DIR);
const relFiles = files.map((f) => path.relative(DIST_DIR, f).replace(/\\/g, '/'));

const required = ['index.html', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png'];
for (const req of required) {
  if (!relFiles.includes(req)) {
    console.error(`FAIL: Missing required artifact dist/${req}`);
    process.exit(1);
  }
}

const maps = relFiles.filter((f) => f.endsWith('.map'));
if (maps.length > 0) {
  console.error(`FAIL: Sourcemap files found in dist/: ${maps.join(', ')}`);
  process.exit(1);
}

const jsFiles = relFiles.filter((f) => f.endsWith('.js') && !f.startsWith('sw') && !f.startsWith('workbox-'));
if (jsFiles.length === 0) {
  console.error('FAIL: No built JavaScript bundle chunks found in dist/.');
  process.exit(1);
}

const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
if (!indexHtml.includes('Starfall Vanguard')) {
  console.error('FAIL: dist/index.html missing Starfall Vanguard title.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(path.join(DIST_DIR, 'manifest.json'), 'utf8'));
if (!manifest.name || !Array.isArray(manifest.icons) || manifest.icons.length < 2) {
  console.error('FAIL: dist/manifest.json is incomplete.');
  process.exit(1);
}

let rawTotal = 0;
let gzTotal = 0;
for (const f of files) {
  const rel = path.relative(DIST_DIR, f).replace(/\\/g, '/');
  if (rel.endsWith('.js') || rel.endsWith('.css') || rel.endsWith('.html')) {
    const buf = fs.readFileSync(f);
    rawTotal += buf.length;
    gzTotal += zlib.gzipSync(buf, { level: 9 }).length;
  }
}

if (gzTotal >= MAX_GZIP_BYTES) {
  console.error(`FAIL: Gzipped bundle ${gzTotal} bytes exceeds limit ${MAX_GZIP_BYTES} bytes.`);
  process.exit(1);
}

console.log('BUILD VERIFICATION PASSED');
console.log(`- Files in dist/: ${relFiles.length}`);
console.log(`- App JS chunks: ${jsFiles.join(', ')}`);
console.log(`- Sourcemaps: 0`);
console.log(`- HTML/CSS/JS Raw: ${(rawTotal / 1024).toFixed(2)} KB`);
console.log(`- HTML/CSS/JS Gzipped: ${(gzTotal / 1024).toFixed(2)} KB (limit 500 KB)`);
