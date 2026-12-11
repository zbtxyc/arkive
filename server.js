'use strict';
/* Beat store server. No dependencies: just Node 18+.
   Public store:  /
   Admin window:  /admin   (password = ADMIN_PASSWORD)            */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UP_DIR = path.join(DATA_DIR, 'uploads');
const PUB_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
const PASSWORD = process.env.ADMIN_PASSWORD || '';
console.log('Starting store. Node ' + process.versions.node + (Number(process.versions.node.split('.')[0]) < 18 ? '  (TOO OLD: need Node 18 or newer)' : ''));
if (PASSWORD.length < 8) {
  console.error('\nERROR: ADMIN_PASSWORD is missing or shorter than 8 characters.\nOn Railway: open your service > Variables, add ADMIN_PASSWORD (no quotes, no spaces), then click Deploy.\nOn your computer: ADMIN_PASSWORD="my-long-password" node server.js\n');
  process.exit(1);
}
console.log('ADMIN_PASSWORD found (' + PASSWORD.length + ' characters).');
const SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('ni-store-secret:' + PASSWORD).digest('hex');
try { fs.mkdirSync(UP_DIR, { recursive: true }); fs.accessSync(DATA_DIR, fs.constants.W_OK); }
catch (e) {
  console.error('\nERROR: cannot write to DATA_DIR (' + DATA_DIR + '): ' + e.message + '\nOn Railway: the Volume mount path and the DATA_DIR variable must be exactly the same (for example /data).\n');
  process.exit(1);
}

/* ---------------- data ---------------- */
const DEFAULTS = {
  settings: {
    name: 'Noah Israel', email: 'you@example.com', paypalUser: '', accent: '#ffffff',
    text: {
      headline: 'Level up your sound',
      sub: 'Listen, pick a license, and check out in under a minute. Your files are sent to you right after payment.',
      beatsTitle: 'Beats', kitsTitle: 'Drum & sound kits', licTitle: 'Beat licenses'
    },
    licenses: [
      { id: 'mp3', name: 'MP3 Lease', price: 29, perks: ['MP3 file', 'Up to 50,000 streams', '1 music video', 'Credit the producer'] },
      { id: 'wav', name: 'WAV Lease', price: 59, perks: ['WAV + MP3 files', 'Up to 250,000 streams', '2 music videos', 'Credit the producer'] },
      { id: 'ex', name: 'Exclusive', price: 299, perks: ['WAV + MP3 + stems', 'Unlimited streams', 'Beat removed from the store', 'Full commercial use'] }
    ]
  },
  items: []
};
const FONTS = {  // font name -> Google Fonts weights ('' = single weight)
  'Bricolage Grotesque':'400;600;800','Figtree':'400;500;600','Inter':'400;500;600;800','DM Sans':'400;500;700','Manrope':'400;600;800',
  'Poppins':'400;600;800','Montserrat':'400;600;800','Space Grotesk':'400;500;700','Oswald':'400;600;700','Rubik':'400;600;800',
  'Syne':'400;600;800','Unbounded':'400;600;800','Playfair Display':'400;600;800','Lora':'400;700','Space Mono':'400;700',
  'Anton':'','Bebas Neue':'','Archivo Black':'','DM Serif Display':'','Righteous':'','Permanent Marker':''
};
const THEME_DEF = { bg:'#050506', panel:'#0e0e11', text:'#ededf0', headingFont:'Bricolage Grotesque', bodyFont:'Figtree',
  radius:'round', heroSize:'large', align:'left', meterHeight:'medium', meterLow:'#2bd45a', meterMid:'#ffb300', meterHigh:'#ff6a00',
  showMeter:true, showKits:true, showLicenses:true };
const ENUMS = { radius:['sharp','soft','round','pill'], heroSize:['small','medium','large','huge'], align:['left','center'], meterHeight:['short','medium','tall'] };
const withMeta = o => ({ ...o, fonts: FONTS, themeDefaults: THEME_DEF });
const clone = o => JSON.parse(JSON.stringify(o));
const rnd = n => crypto.randomBytes(n).toString('hex');
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0; };
const upl = v => (typeof v === 'string' && /^\/uploads\/[a-f0-9]{16,}\.[a-z0-9]{2,5}$/.test(v)) ? v : '';
const link = v => (typeof v === 'string' && /^https:\/\/\S+$/.test(v.trim())) ? v.trim().slice(0, 500) : '';

function sanitize(d) {
  d = d && typeof d === 'object' ? d : {};
  const s = d.settings && typeof d.settings === 'object' ? d.settings : {}, t = s.text || {}, def = DEFAULTS.settings;
  const text = {}; for (const k of Object.keys(def.text)) text[k] = str(t[k], 300) || def.text[k];
  const seen = new Set();
  let licenses = (Array.isArray(s.licenses) ? s.licenses : []).slice(0, 6).map(l => {
    l = l || {};
    let id = String(l.id || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
    if (!id || id === 'kit' || seen.has(id)) id = 'l' + rnd(3);
    seen.add(id);
    return { id, name: str(l.name, 60) || 'License', price: num(l.price, 0, 100000),
      perks: (Array.isArray(l.perks) ? l.perks : []).slice(0, 10).map(p => str(p, 120)).filter(Boolean) };
  });
  if (!licenses.length) licenses = clone(def.licenses);
  const th = s.theme && typeof s.theme === 'object' ? s.theme : {}, hx = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) ? v.toLowerCase() : d;
  const bool = (v, d) => typeof v === 'boolean' ? v : d, pick = (v, list, d) => list.includes(v) ? v : d;
  const theme = {
    bg: hx(th.bg, THEME_DEF.bg), panel: hx(th.panel, THEME_DEF.panel), text: hx(th.text, THEME_DEF.text),
    headingFont: Object.prototype.hasOwnProperty.call(FONTS, th.headingFont) ? th.headingFont : THEME_DEF.headingFont,
    bodyFont: Object.prototype.hasOwnProperty.call(FONTS, th.bodyFont) ? th.bodyFont : THEME_DEF.bodyFont,
    radius: pick(th.radius, ENUMS.radius, THEME_DEF.radius), heroSize: pick(th.heroSize, ENUMS.heroSize, THEME_DEF.heroSize),
    align: pick(th.align, ENUMS.align, THEME_DEF.align), meterHeight: pick(th.meterHeight, ENUMS.meterHeight, THEME_DEF.meterHeight),
    meterLow: hx(th.meterLow, THEME_DEF.meterLow), meterMid: hx(th.meterMid, THEME_DEF.meterMid), meterHigh: hx(th.meterHigh, THEME_DEF.meterHigh),
    showMeter: bool(th.showMeter, true), showKits: bool(th.showKits, true), showLicenses: bool(th.showLicenses, true)
  };
  const settings = {
    theme,
    name: str(s.name, 60) || def.name, email: str(s.email, 120) || def.email,
    paypalUser: str(s.paypalUser, 80).replace(/^.*paypal\.me\//i, '').replace(/[^A-Za-z0-9._-]/g, ''),
    accent: (/^#[0-9a-f]{6}$/i.test(s.accent) && s.accent.toLowerCase() !== '#9b5cff') ? s.accent : def.accent, text, licenses
  };
  const keys = [...licenses.map(l => l.id), 'kit'], ids = new Set();
  const items = (Array.isArray(d.items) ? d.items : []).slice(0, 500).map(i => {
    if (!i || typeof i !== 'object') return null;
    let id = String(i.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
    if (!id || ids.has(id)) id = 'i' + rnd(5);
    ids.add(id);
    const st = {}; for (const k of keys) { const u = link(i.stripe && i.stripe[k]); if (u) st[k] = u; }
    return {
      id, kind: i.kind === 'kit' ? 'kit' : 'beat', title: str(i.title, 120) || 'Untitled',
      tags: (Array.isArray(i.tags) ? i.tags : []).slice(0, 8).map(x => str(x, 30)).filter(Boolean),
      bpm: num(i.bpm, 0, 300), key: str(i.key, 20), price: num(i.price, 0, 100000), desc: str(i.desc, 500),
      audio: upl(i.audio), cover: upl(i.cover), stripe: st, hidden: !!i.hidden
    };
  }).filter(Boolean);
  return { settings, items };
}
let store;
try { store = sanitize(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch (e) { store = sanitize(clone(DEFAULTS)); }
function saveStore() {
  const tmp = DATA_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(store, null, 2)); fs.renameSync(tmp, DATA_FILE);
}
if (!fs.existsSync(DATA_FILE)) saveStore();

function cleanupUploads() {
  const used = new Set(store.items.flatMap(i => [i.audio, i.cover]).filter(Boolean).map(u => path.basename(u)));
  for (const f of fs.readdirSync(UP_DIR)) {
    if (used.has(f)) continue;
    const p = path.join(UP_DIR, f);
    try { if (Date.now() - fs.statSync(p).mtimeMs > 3600e3) fs.unlinkSync(p); } catch (e) {}
  }
}

/* ---------------- auth ---------------- */
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const makeToken = () => { const exp = Date.now() + 7 * 864e5; return exp + '.' + sign(String(exp)); };
function parseCookies(req) {
  const out = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return out;
}
function authed(req) {
  const c = parseCookies(req).ni_session; if (!c) return false;
  const [exp, sig] = c.split('.'); if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(exp));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const passOk = p => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(p), h(PASSWORD)); };
const attempts = new Map();
const ipOf = req => { const xf = req.headers['x-forwarded-for']; return xf ? String(xf).split(',').pop().trim() : req.socket.remoteAddress; };
const isHttps = req => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
function sameOrigin(req) { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch (e) { return false; } }

/* ---------------- http helpers ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.aac': 'audio/aac',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
function secHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', CSP); res.setHeader('X-Frame-Options', 'SAMEORIGIN');
}
function send(res, status, body, headers) {
  const isObj = body && typeof body === 'object';
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isObj ? JSON.stringify(body) : String(body));
}
function readJson(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(Object.assign(new Error('Bad JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}
function serveFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const h = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache || 'no-cache' };
    let start = 0, end = st.size - 1, status = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      if (m[1] === '') { start = Math.max(0, st.size - Number(m[2])); }
      else { start = Number(m[1]); if (m[2] !== '') end = Math.min(Number(m[2]), st.size - 1); }
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
      status = 206; h['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    h['Content-Length'] = end - start + 1;
    res.writeHead(status, h);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
}

/* ---------------- uploads (raw body, validated) ---------------- */
function handleUpload(req, res, q) {
  const kind = q.get('kind'), orig = String(q.get('name') || '');
  const e = (orig.split('.').pop() || '').toLowerCase();
  const allowed = kind === 'audio' ? ['mp3', 'wav', 'm4a', 'ogg', 'aac'] : kind === 'image' ? ['jpg', 'jpeg', 'png', 'webp', 'gif'] : [];
  if (!allowed.includes(e)) return send(res, 400, { error: 'That file type is not allowed. Audio: mp3, wav, m4a, ogg, aac. Images: jpg, png, webp, gif.' });
  const max = kind === 'audio' ? 80 * 1024 * 1024 : 10 * 1024 * 1024;
  if (Number(req.headers['content-length']) > max) return send(res, 413, { error: 'File is too large (audio max 80 MB, images max 10 MB).' });
  const name = rnd(10) + '.' + e, final = path.join(UP_DIR, name), tmp = final + '.tmp';
  const ws = fs.createWriteStream(tmp); let size = 0, failed = false;
  const fail = (code, msg) => { if (failed) return; failed = true; ws.destroy(); fs.unlink(tmp, () => {}); if (!res.headersSent) send(res, code, { error: msg }); };
  req.on('data', c => { size += c.length; if (size > max) { req.unpipe(ws); fail(413, 'File is too large.'); } });
  req.on('aborted', () => fail(400, 'Upload cancelled.'));
  req.on('error', () => fail(400, 'Upload failed.'));
  ws.on('error', () => fail(500, 'Could not save the file.'));
  ws.on('finish', () => { if (failed) return; if (size === 0) return fail(400, 'The file is empty.'); fs.rename(tmp, final, err => err ? fail(500, 'Could not save the file.') : send(res, 200, { url: '/uploads/' + name })); });
  req.pipe(ws);
}

/* ---------------- routes ---------------- */
async function route(req, res) {
  secHeaders(res);
  const u = new URL(req.url, 'http://x'); let p;
  try { p = decodeURIComponent(u.pathname); } catch (e) { return send(res, 400, 'Bad request'); }
  const M = req.method;

  if (p === '/health') return send(res, 200, 'ok');
  if (p === '/api/store' && M === 'GET') return send(res, 200, withMeta({ settings: store.settings, items: store.items.filter(i => !i.hidden) }));

  if (p === '/api/login' && M === 'POST') {
    if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden' });
    const ip = ipOf(req), now = Date.now(); let a = attempts.get(ip);
    if (!a || a.reset < now) { a = { n: 0, reset: now + 15 * 60e3 }; attempts.set(ip, a); }
    if (a.n >= 10) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
    const body = await readJson(req, 5000);
    if (!passOk(body.password || '')) { a.n++; return send(res, 401, { error: 'Wrong password.' }); }
    attempts.delete(ip);
    return send(res, 200, { ok: true }, { 'Set-Cookie': `ni_session=${makeToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${isHttps(req) ? '; Secure' : ''}` });
  }
  if (p === '/api/logout' && M === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': 'ni_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });

  if (p.startsWith('/api/admin/')) {
    if (!authed(req)) return send(res, 401, { error: 'Please log in.' });
    if (M !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'Forbidden' });
    if (p === '/api/admin/store' && M === 'GET') return send(res, 200, withMeta(store));
    if (p === '/api/admin/store' && M === 'PUT') {
      store = sanitize(await readJson(req, 2e6)); saveStore(); cleanupUploads(); return send(res, 200, withMeta(store));
    }
    if (p === '/api/admin/upload' && M === 'POST') return handleUpload(req, res, u.searchParams);
    return send(res, 404, { error: 'Not found' });
  }
  if (p.startsWith('/api/')) return send(res, 404, { error: 'Not found' });

  if (M !== 'GET' && M !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (p.startsWith('/uploads/')) {
    const f = path.basename(p); if (!/^[a-f0-9]{16,}\.[a-z0-9]{2,5}$/.test(f)) return send(res, 404, 'Not found');
    return serveFile(req, res, path.join(UP_DIR, f), 'public, max-age=31536000, immutable');
  }
  if (p === '/' || p === '/index.html') return serveFile(req, res, path.join(PUB_DIR, 'index.html'));
  if (p === '/admin' || p === '/admin/') { res.setHeader('Cache-Control', 'no-store'); return serveFile(req, res, path.join(PUB_DIR, 'admin.html'), 'no-store'); }
  const f = path.normalize(path.join(PUB_DIR, p));
  if (!f.startsWith(PUB_DIR + path.sep) || path.basename(f).startsWith('.')) return send(res, 404, 'Not found');
  return serveFile(req, res, f);
}

http.createServer((req, res) => {
  route(req, res).catch(e => {
    if (e && e.status !== 413 && e.status !== 400) console.error(e);
    if (!res.headersSent) send(res, (e && e.status) || 500, { error: (e && e.status) ? e.message : 'Server error' }); else res.end();
  });
}).listen(PORT, () => console.log(`Store running:  http://localhost:${PORT}\nAdmin window:   http://localhost:${PORT}/admin\nData folder:    ${DATA_DIR}`));
