// Copies only the public files into dist/ (what gets deployed). Run: node tools/make-dist.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const f of fs.readdirSync(root).filter((f) => /\.(html|css|js|webmanifest)$/.test(f) || ['robots.txt', 'sitemap.xml', 'llms.txt'].includes(f))) fs.copyFileSync(path.join(root, f), path.join(dist, f));
for (const d of ['img', 'data']) fs.cpSync(path.join(root, d), path.join(dist, d), { recursive: true });
// the functions (login, saving, uploaded photos) only run for these routes
fs.writeFileSync(path.join(dist, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*', '/u/*'], exclude: [] }, null, 2));
fs.writeFileSync(path.join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
`);
console.log('dist ready:', fs.readdirSync(dist).join(', '));
