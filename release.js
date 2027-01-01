// Writes release/index.html: the whole game (script, pictures, sounds) in one file.
// Run after build.js. Nothing else has to be uploaded next to it.
const fs = require('fs');
const path = require('path');

const SCRIPT_TAG = '<script src="dist/bundle.js"></script>';
const ASSET_DIRS = ['blocks', 'tiles', 'sounds', 'help', 'characters', 'logo', 'icons'];
const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.wav': 'audio/wav' };

const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf-8');

// Keys are the paths the game asks for (see src/assetUrl.ts)
const assets = {};
for (const dir of ASSET_DIRS) {
  for (const file of fs.readdirSync(path.join(__dirname, 'assets', dir)).sort()) {
    const mime = MIME[path.extname(file).toLowerCase()];
    // 새 그림으로 바뀐 옛 타일은 게임이 읽지 않는다. block99 는 99번이 아니라 난희(67번)의 그림이다
    const old = dir === 'blocks' ? Number(/^block(\d+)\.png$/.exec(file)?.[1] ?? NaN) : NaN;
    if (old === 0 || (old <= 65 && fs.existsSync(path.join(__dirname, 'assets/tiles', `${old}.webp`)))) continue;
    if (!mime) throw new Error(`assets/${dir}/${file}: unknown file type`);
    const data = fs.readFileSync(path.join(__dirname, 'assets', dir, file));
    assets[`assets/${dir}/${file}`] = `data:${mime};base64,${data.toString('base64')}`;
  }
}

const html = read('index.html');
if (html.split(SCRIPT_TAG).length !== 2) throw new Error(`index.html must contain ${SCRIPT_TAG} exactly once`);

const bundle = read('dist/bundle.js');
// Either of these inside an inline script would change where the browser thinks it ends
if (/<\/script|<!--/i.test(bundle)) throw new Error('dist/bundle.js contains "</script" or "<!--" and cannot be inlined');

const inline = `<script>globalThis.__ASSETS__ = ${JSON.stringify(assets)};</script>\n  <script>\n${bundle}</script>`;
// A function, because "$" in a replacement string has a special meaning
const page = html.replace(SCRIPT_TAG, () => inline);

const outPath = path.join(__dirname, 'release', 'index.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, page);
console.log(`Release written to ${outPath} (${Object.keys(assets).length} assets, ${(Buffer.byteLength(page) / 1024 / 1024).toFixed(2)} MB)`);
