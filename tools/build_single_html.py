"""Package the existing app and real local model into a double-clickable HTML.

No inference results are prefilled. JavaScript modules, images, font, WASM and
model weights are embedded; optional remote text review stays disabled.
"""
from pathlib import Path
import base64
import gzip
import json
import mimetypes
import re

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'app/dist'
OUT = ROOT / 'deliverables/提交版'
OUT.mkdir(parents=True, exist_ok=True)
sources = {'/' + p.relative_to(DIST).as_posix(): p.read_text()
           for p in (DIST / 'src').rglob('*.js')}
css = '\n'.join((DIST / 'src' / n).read_text() for n in
                ['style.css', 'pages.css', 'book.css', 'splash.css'])
paths = set(re.findall(r'[\'"`](/(?:artworks|demo)/[^\'"`]+)[\'"`]', '\n'.join(sources.values())))
paths.update(['/artworks/CJK.ttf', '/book-desk.jpg', '/favicon.svg',
              '/wasm/vision_bundle.mjs', '/wasm/vision_wasm_internal.js',
              '/wasm/vision_wasm_internal.wasm', '/models/pose_landmarker_full.task'])
assets = {}
for name in sorted(paths):
    p = DIST / name.lstrip('/')
    mime = {'.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm',
            '.task': 'application/octet-stream', '.ttf': 'font/ttf'}.get(p.suffix)
    content = p.read_bytes()
    if name == '/wasm/vision_bundle.mjs':
        # file:// pages cannot initialize module Workers in Chrome. Preserve the
        # official bundle's implementation and expose its exports in a classic
        # Worker instead; classic WASM loaders are shipped alongside it upstream.
        script = re.sub(r'\n//# sourceMappingURL=[^\n]*', '', content.decode()).strip()
        exports = re.search(r'export\s*\{([^}]+)\}\s*;?\s*$', script)
        if not exports:
            raise ValueError('Unsupported MediaPipe export syntax')
        fields = []
        for field in exports[1].split(','):
            parts = re.split(r'\s+as\s+', field.strip())
            fields.append((parts[-1] + ':' + parts[0]))
        content = (script[:exports.start()] + 'self.__meetVision={' + ','.join(fields) + '};').encode()
    assets[name] = {'mime': mime or mimetypes.guess_type(p.name)[0] or 'application/octet-stream',
                    'gzip': base64.b64encode(gzip.compress(content, mtime=0)).decode()}

licenses = {p.name: p.read_text() for p in (DIST / 'licenses').glob('*') if p.is_file()}
payload = json.dumps({'assets': assets, 'modules': sources, 'css': css, 'licenses': licenses}, ensure_ascii=False).replace('</', '<\\/')
boot = r'''
const payload = JSON.parse(document.getElementById('embedded-app').textContent);
const urls = {}, moduleUrls = {}, texts = {};
const status = document.getElementById('loading-status');
try {
  if (!globalThis.DecompressionStream) throw new Error('请使用较新的 Chrome 或 Edge 浏览器打开。');
  for (const [name, asset] of Object.entries(payload.assets)) {
    if (name.endsWith('.wasm') || name.endsWith('.task')) continue;
    const binary = atob(asset.gzip), data = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes = await new Response(stream).arrayBuffer();
    if (name.startsWith('/wasm/')) texts[name] = new TextDecoder().decode(bytes);
    urls[name] = URL.createObjectURL(new Blob([bytes], {type: asset.mime}));
  }
  const paths = Object.keys(urls).sort((a,b) => b.length-a.length);
  function embedded(text) { for (const name of paths) text = text.split(name).join(urls[name]); return text; }
  function makeModule(name) {
    if (moduleUrls[name]) return moduleUrls[name];
    let source = payload.modules[name];
    if (source === undefined) throw new Error('缺少网页模块：' + name);
    if (name === '/src/pose.worker.js') {
      source = source.replace(/const library = await import\([^;]+;/,
        'const compiled = await WebAssembly.compile(await __decode(__wasm)); self.ModuleFactory = __factory; self.Module = {instantiateWasm:(imports,ready)=>ready(new WebAssembly.Instance(compiled,imports))}; const library = self.__meetVision;');
      source = source.replace(/const fileset = await library\.FilesetResolver\.forVisionTasks\([^;]+;/,
        'const fileset = {wasmLoaderPath:"",wasmBinaryPath:"embedded.wasm"};');
      source = source.replace(/modelAssetPath:\s*['"][^'"]+['"]/,
        'modelAssetBuffer: await __decode(__model)');
      const decode = 'async function __decode(s){const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());}';
      source = texts['/wasm/vision_bundle.mjs'] + '\n' + texts['/wasm/vision_wasm_internal.js'] + '\nconst __factory = ModuleFactory;\n'
        + 'const __wasm=' + JSON.stringify(payload.assets['/wasm/vision_wasm_internal.wasm'].gzip) + ';\n'
        + 'const __model=' + JSON.stringify(payload.assets['/models/pose_landmarker_full.task'].gzip) + ';\n' + decode + '\n' + source;
    }
    if (name === '/src/detector.js') {
      source = source.replace(/type:\s*['"]module['"]/, "type: 'classic'");
    }
    source = source.replace(/new URL\(['"]\.\/pose\.worker\.js['"],\s*import\.meta\.url\)/g,
      () => JSON.stringify(makeModule('/src/pose.worker.js')));
    source = source.replace(/fetch\(['"]\/api\/ai-status['"]\)/g,
      'Promise.resolve(new Response(JSON.stringify({enabled:false,model:null})))');
    source = source.replace(/\bfrom\s*(['"])(\.[^'"\n]+)\1/g, (_, quote, relative) => {
      const path = new URL(relative, 'https://embedded.local' + name).pathname;
      return 'from ' + JSON.stringify(makeModule(path));
    });
    moduleUrls[name] = URL.createObjectURL(new Blob([embedded(source)], {type:'text/javascript'}));
    return moduleUrls[name];
  }
  const style = document.createElement('style'); style.textContent = embedded(payload.css); document.head.append(style);
  const icon = document.createElement('link');icon.rel='icon';icon.href=urls['/favicon.svg'];document.head.append(icon);
  await import(makeModule('/src/main.js'));
  document.getElementById('offline-loading').remove();
} catch (error) {
  status.textContent = '打开失败：' + error.message;
  console.error(error);
}
'''
html = '''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f6f2e9"><title>与画相逢 · 作品体验</title></head>
<body><div id="offline-loading" style="padding:70px 30px;text-align:center;font:18px/1.8 'Microsoft YaHei',sans-serif;background:#f6f2e9;color:#282e29">
<h1>与画相逢</h1><p id="loading-status">正在打开作品，请稍候……</p>
<p>所有图片和姿态识别模型已包含在此文件内，无需安装软件或填写 API。</p></div>
<div id="app"></div><div id="toast" role="status" aria-live="polite"></div>
<script type="application/json" id="embedded-app">''' + payload + '</script>\n<script type="module">' + boot + '</script></body></html>'
target = OUT / '朱昭荣+宋琪语_与画相逢_作品体验.html'
target.write_text(html)
print(json.dumps({'file': str(target), 'bytes': target.stat().st_size,
                  'modules': len(sources), 'embeddedAssets': len(assets)}, ensure_ascii=False))
