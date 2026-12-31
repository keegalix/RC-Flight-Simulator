// Bundles everything (three.js included) into one self-contained HTML file. `node build.mjs some/other.html` writes only that file, for trying things out.
import { build } from 'esbuild'; import fs from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), page = fs.readFileSync('src/page.html', 'utf8') + '<script>' + js + '</script>\n';
// the bundle drops licence comments, so the notices go at the top of the file instead
const notice = '<!--\nRC Flight Sim\n\n' + fs.readFileSync('LICENSE', 'utf8') + '\nIncludes three.js\n\n' + fs.readFileSync('node_modules/three/LICENSE', 'utf8') + '-->\n';
const out = process.argv[2]; if (!out) { fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/page.html', page); }
fs.writeFileSync(out || 'RC Flight Sim.html', '<!doctype html>\n' + notice + '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}</style></head><body>' + page + '</body></html>\n');
console.log((page.length / 1024).toFixed(0) + ' KB');
