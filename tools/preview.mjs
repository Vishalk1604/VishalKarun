// Build a standalone, offline copy of the site for local review.
// Only include the published assets referenced below. No source photos or depth maps.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const source = path => read(path).toString('utf8');
const mime = {
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.pdf': 'application/pdf', '.bin': 'application/octet-stream',
};
const uri = file => `data:${mime[extname(file)]};base64,${read(file).toString('base64')}`;
const inlineAssets = text => text.replace(/(?:\.\.\/)?((?:assets|tools\/src)\/[\w/-]+\.(?:woff2|ttf|svg|webp))/g, (_, file) => uri(file));

const shapes = JSON.parse(source('assets/data/shapes.json'));
for (const item of Object.values(shapes.shapes)) item.file = uri('assets/data/' + item.file);
const entry = source('js/main.js')
  .replace("await fetch('assets/data/shapes.json').then(r => r.json())", () => JSON.stringify(shapes))
  .replace('`assets/data/${meta[n].file}`', 'meta[n].file')
  .replace(/'\.\/(.+?\.js)'/g, (_, file) => {
    const module = inlineAssets(source('js/' + file));
    return "'data:text/javascript;base64," + Buffer.from(module).toString('base64') + "'";
  });
const pdf = read('assets/Vishal_Karun_Resume.pdf').toString('base64');
const licenses = ['vendor/LICENSE-lenis.txt', 'tools/src/OFL.txt', 'assets/fonts/Geist-LICENSE.txt',
  'assets/fonts/GeistMono-LICENSE.txt'].map(source).join('\n');
const page = inlineAssets(source('index.html')
  .replace(/ *<(?:link rel="preload"|meta property="og:image")[^>]*>\r?\n/g, '')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => '<style>' + source(file) + '</style>'))
  .replace('<script src="vendor/lenis.min.js"></script>', () => '<script>' + source('vendor/lenis.min.js') + '\n</script>')
  .replace('<script type="module" src="js/main.js"></script>', () => `
    <script type="text/plain" id="licenses">${licenses}</script>
    <script>
      const pdfBytes = Uint8Array.from(atob('${pdf}'), c => c.charCodeAt(0));
      const resumeUrl = URL.createObjectURL(new Blob([pdfBytes], {type: 'application/pdf'}));
      document.querySelectorAll('a[href$=".pdf"]').forEach(a => a.href = resumeUrl);
    </script>
    <script type="module">${entry}</script>`);
mkdirSync(new URL('.preview/', root), { recursive: true });
const output = new URL('.preview/Portfolio.html', root);
writeFileSync(output, page);
console.log(fileURLToPath(output));
