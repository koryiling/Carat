/* 自己的服务器（VPS）用：一个 Node 程序同时提供网页文件 + /api（跟 Vercel 上的行为一样）
   启动：node server/prod.js（端口用 PORT，默认 3000；前面由 Caddy 负责 HTTPS）
   需要的环境变量：DATABASE_URL（放在 /etc/carat.env，只存在服务器上） */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;
// 每次更新不同的版本号：网页发现变了会自动重新载入（Vercel 上用的是部署编号）
try { process.env.VERCEL_GIT_COMMIT_SHA = process.env.VERCEL_GIT_COMMIT_SHA || execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch (e) { /* 没有 git 就用 dev */ }
const api = require('../api/index.js');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);
const BLOCK = /^\/(\.git|\.env|node_modules|server|deploy|tests|supabase|design-reference\d*|api\/|package(-lock)?\.json|vercel\.json|README)/i; // 不对外提供

// 网页文件放在内存里（含 gzip 版本），用 ETag 让手机只在文件变了才重新下载
const cache = new Map();
function load(file) {
  const st = fs.statSync(file); const c = cache.get(file);
  if (c && c.mtime === st.mtimeMs && c.size === st.size) return c;
  const data = fs.readFileSync(file); const ext = path.extname(file).toLowerCase();
  const e = { mtime: st.mtimeMs, size: st.size, data, ext, etag: '"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"', gz: TEXT.has(ext) && data.length > 1024 ? zlib.gzipSync(data, { level: 9 }) : null };
  if (data.length < 8 * 1024 * 1024) cache.set(file, e); return e;
}

function serveStatic(req, res, pathname) {
  let p = pathname; if (p === '/' || p === '') p = '/index.html';
  if (BLOCK.test(p)) { res.statusCode = 404; return res.end('Not found'); }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) { res.statusCode = 403; return res.end('Forbidden'); }
  let e; try { if (!fs.statSync(file).isFile()) throw 0; e = load(file); } catch (x) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Not found'); }
  res.setHeader('Content-Type', TYPES[e.ext] || 'application/octet-stream'); res.setHeader('ETag', e.etag); res.setHeader('Vary', 'Accept-Encoding');
  // 网页 / 程序：每次问一下有没有新版本（没变只回 304，几乎不耗流量）；图片影片：一天内不用问
  res.setHeader('Cache-Control', TEXT.has(e.ext) || p === '/maint.json' ? 'no-cache' : 'public, max-age=86400');
  if (req.headers['if-none-match'] === e.etag) { res.statusCode = 304; return res.end(); }
  const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (rg && !TEXT.has(e.ext)) { // 影片分段读取（iPhone 播放需要）
    const n = e.data.length; let a = rg[1] === '' ? n - (+rg[2] || 0) : +rg[1]; let b = rg[2] === '' || rg[1] === '' ? n - 1 : Math.min(+rg[2], n - 1); if (a < 0) a = 0;
    if (a > b || a >= n) { res.statusCode = 416; res.setHeader('Content-Range', 'bytes */' + n); return res.end(); }
    res.statusCode = 206; res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Content-Range', 'bytes ' + a + '-' + b + '/' + n); res.setHeader('Content-Length', b - a + 1); return res.end(req.method === 'HEAD' ? undefined : e.data.subarray(a, b + 1));
  }
  const useGz = e.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''); const body = useGz ? e.gz : e.data;
  if (useGz) res.setHeader('Content-Encoding', 'gzip'); if (!TEXT.has(e.ext)) res.setHeader('Accept-Ranges', 'bytes');
  res.statusCode = 200; res.setHeader('Content-Length', body.length); res.end(req.method === 'HEAD' ? undefined : body);
}

// /api：跟 Vercel 一样先把 JSON 内容解析成 req.body
function readBody(req, limit) {
  return new Promise((resolve, reject) => { const parts = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts))); req.on('error', reject); });
}

// 图片 / 影片（资料库里的 carat_img）存到服务器硬碟：同一个档案只向 Supabase 拿一次（省 Supabase 流量）
const IMGDIR = path.join(require('os').homedir(), 'img-cache'); try { fs.mkdirSync(IMGDIR, { recursive: true }); } catch (e) { /* 没有就不缓存 */ }
const imgWait = new Map();
function fetchImg(id) { // 叫原本的 /api 拿完整档案（不带 Range），成功就存起来
  if (imgWait.has(id)) return imgWait.get(id);
  const pr = new Promise(resolve => { const chunks = []; const h = {};
    const fakeReq = { method: 'GET', url: '/api/index?op=img&id=' + id, headers: {} };
    const fakeRes = { statusCode: 200, headersSent: false, setHeader(k, v) { h[k.toLowerCase()] = v; }, getHeader(k) { return h[k.toLowerCase()]; }, write(c) { if (c) chunks.push(Buffer.from(c)); }, end(c) { if (c) chunks.push(Buffer.from(c)); const body = Buffer.concat(chunks);
      if (fakeRes.statusCode === 200 && body.length) { try { fs.writeFileSync(path.join(IMGDIR, id + '.bin'), body); fs.writeFileSync(path.join(IMGDIR, id + '.type'), String(h['content-type'] || 'application/octet-stream')); } catch (e) { /* 硬碟满了就只回传 */ } resolve({ data: body, type: h['content-type'] || 'application/octet-stream' }); } else resolve(null); } };
    Promise.resolve(api(fakeReq, fakeRes)).catch(() => resolve(null)); }).finally(() => imgWait.delete(id));
  imgWait.set(id, pr); return pr;
}
async function serveImg(req, res, id) {
  let e = null; const f = path.join(IMGDIR, id + '.bin');
  try { e = { data: fs.readFileSync(f), type: fs.readFileSync(path.join(IMGDIR, id + '.type'), 'utf8') }; } catch (x) { e = await fetchImg(id); }
  if (!e) { res.statusCode = 404; return res.end(''); }
  res.setHeader('Content-Type', e.type); res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('ETag', '"' + id + '"');
  if (req.headers['if-none-match'] === '"' + id + '"') { res.statusCode = 304; return res.end(); }
  const n = e.data.length; const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (rg) { let a = rg[1] === '' ? n - (+rg[2] || 0) : +rg[1]; let b = rg[2] === '' || rg[1] === '' ? n - 1 : Math.min(+rg[2], n - 1); if (a < 0) a = 0;
    if (a > b || a >= n) { res.statusCode = 416; res.setHeader('Content-Range', 'bytes */' + n); return res.end(); }
    res.statusCode = 206; res.setHeader('Content-Range', 'bytes ' + a + '-' + b + '/' + n); res.setHeader('Content-Length', b - a + 1); return res.end(e.data.subarray(a, b + 1)); }
  res.statusCode = 200; res.setHeader('Content-Length', n); res.end(req.method === 'HEAD' ? undefined : e.data);
}

const server = http.createServer(async (req, res) => {
  const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  try {
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const q = new URLSearchParams((req.url || '').split('?')[1] || ''); if (q.get('op') === 'img') { const id = String(q.get('id') || '').replace(/[^a-f0-9]/g, '').slice(0, 40); if (id) return await serveImg(req, res, id); }
      if (req.method === 'POST' || req.method === 'PUT') {
        const raw = await readBody(req, 12 * 1024 * 1024); const ct = String(req.headers['content-type'] || '');
        req.body = raw.length && ct.includes('json') ? JSON.parse(raw.toString('utf8')) : (raw.length ? raw.toString('utf8') : undefined);
      }
      return await api(req, res);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end(); }
    return serveStatic(req, res, pathname);
  } catch (e) {
    console.error('[req]', req.method, pathname, e && (e.stack || e.message));
    if (!res.headersSent) { res.statusCode = e && e.code === 413 ? 413 : 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ ok: false, code: e && e.code === 413 ? 'TOO_LARGE' : 'SERVER_ERROR' })); } else res.end();
  }
});
server.keepAliveTimeout = 65000; server.headersTimeout = 70000;
server.listen(PORT, '127.0.0.1', () => console.log('[carat] listening on 127.0.0.1:' + PORT + ' build ' + String(process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 12)));

// 每天一次让 Supabase 保持活跃（以前是 Vercel 的定时任务）
setInterval(() => { const req = { method: 'GET', url: '/api/index?op=keepalive', headers: {} }; const res = { statusCode: 200, setHeader() {}, getHeader() {}, end() {}, write() {} }; Promise.resolve(api(req, res)).catch(() => {}); }, 24 * 3600 * 1000).unref();
process.on('unhandledRejection', e => console.error('[unhandled]', e && (e.stack || e.message)));
