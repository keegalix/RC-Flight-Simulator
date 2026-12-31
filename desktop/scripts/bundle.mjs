// Prepares the built game page for the Mac window: fonts bundled in, room for the window buttons.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const desk = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(desk, 'out');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
let css = '';
for (const [family, pkg, weights] of [['Barlow', 'barlow', [500, 600]], ['Barlow Condensed', 'barlow-condensed', [600, 700]]]) for (const w of weights) {
  const f = `${pkg}-latin-${w}-normal.woff2`; fs.copyFileSync(path.join(desk, 'node_modules/@fontsource', pkg, 'files', f), path.join(out, 'fonts', f));
  css += `@font-face{font-family:"${family}";font-weight:${w};src:url(fonts/${f}) format("woff2")}`;
}
for (const pkg of ['barlow', 'barlow-condensed']) fs.copyFileSync(path.join(desk, 'node_modules/@fontsource', pkg, 'LICENSE'), path.join(out, 'fonts', `${pkg}-LICENSE.txt`));
css += '#titlebar{position:fixed;inset:0 0 auto;height:30px;-webkit-app-region:drag;z-index:5}#task{top:44px}#menu{padding-top:38px}';
let html = fs.readFileSync(path.join(desk, '../RC Flight Sim.html'), 'utf8');
const swap = (a, b) => { if (!html.match(a)) throw new Error('bundle: the page changed, cannot find ' + a); html = html.replace(a, () => b); };
swap(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '');
swap('</style>\n<canvas id="view"', css + '</style>\n<div id="titlebar"></div>\n<canvas id="view"');
fs.writeFileSync(path.join(out, 'index.html'), html); fs.copyFileSync(path.join(desk, 'src/main.js'), path.join(out, 'main.js'));
console.log('bundled into desktop/out');
