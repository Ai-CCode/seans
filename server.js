'use strict';


const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { Readable } = require('stream');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const ACCOUNTS_DIR = path.join(ROOT, 'accounts');
const PORT = Number(process.env.PORT) || 3000;
const BIND_HOST = process.env.HOST || '0.0.0.0';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BODY = 64 * 1024;
const COOKIE_NAME = 'seans_sid';

fs.mkdirSync(ACCOUNTS_DIR, { recursive: true });


const SECRET_FILE = path.join(ACCOUNTS_DIR, '.secret');
if (!fs.existsSync(SECRET_FILE)) {
  fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
}
const SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();

const accounts = new Map();       // id -> account
const accountsByNick = new Map(); // nickname.toLowerCase() -> account

function defaultStats() {
  return {
    onlineSeconds: 0,
    watchSeconds: 0,
    sessions: 0,
    lobbiesCreated: 0,
    lobbiesJoined: 0,
    filmsWatched: 0,
    lastSeenAt: null,
    history: []
  };
}

function normalizeAccount(raw) {
  if (!raw || !raw.id || !raw.nickname) return null;
  raw.nickname = String(raw.nickname).slice(0, 40);
  if (raw.password !== undefined) raw.password = String(raw.password).slice(0, 200);
  raw.createdAt = raw.createdAt || new Date().toISOString();
  raw.stats = Object.assign(defaultStats(), raw.stats || {});
  if (!Array.isArray(raw.stats.history)) raw.stats.history = [];
  for (const key of ['onlineSeconds', 'watchSeconds', 'sessions', 'lobbiesCreated', 'lobbiesJoined', 'filmsWatched']) {
    raw.stats[key] = Math.max(0, Math.floor(Number(raw.stats[key]) || 0));
  }
  delete raw.email;
  delete raw.emailVerified;
  delete raw.googleSub;
  if (raw.password) {
    delete raw.hash;
    delete raw.salt;
  }
  return raw;
}

function loadAccounts() {
  let files = [];
  try {
    files = fs.readdirSync(ACCOUNTS_DIR).filter((name) => name.endsWith('.json'));
  } catch (err) {
    console.error('Не удалось прочитать папку accounts:', err.message);
    return;
  }
  for (const file of files) {
    const fullPath = path.join(ACCOUNTS_DIR, file);
    try {
      const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const hasAuth = (raw && typeof raw.password === 'string') || (raw && raw.salt && raw.hash);
      const account = normalizeAccount(raw);
      if (!account || !hasAuth) continue;
      if (raw && raw.salt && raw.hash && !raw.password) {
        account._legacySalt = String(raw.salt);
        account._legacyHash = String(raw.hash);
      }
      account.file = fullPath;
      accounts.set(account.id, account);
      accountsByNick.set(account.nickname.toLowerCase(), account);
    } catch (err) {
      console.warn(`Пропущен повреждённый файл accounts/${file}: ${err.message}`);
    }
  }
}

function saveAccount(account) {
  const tmp = account.file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(account, null, 2), 'utf8');
  fs.renameSync(tmp, account.file);
}

function publicProfile(account) {
  return {
    id: account.id,
    nickname: account.nickname,
    createdAt: account.createdAt,
    stats: {
      onlineSeconds: account.stats.onlineSeconds,
      watchSeconds: account.stats.watchSeconds,
      sessions: account.stats.sessions,
      lobbiesCreated: account.stats.lobbiesCreated,
      lobbiesJoined: account.stats.lobbiesJoined,
      filmsWatched: account.stats.filmsWatched,
      lastSeenAt: account.stats.lastSeenAt,
      history: account.stats.history.slice(0, 15)
    }
  };
}

function cleanNickname(value) {
  const nick = String(value || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (nick.length < 2 || nick.length > 24) {
    throw new Error('Ник должен быть от 2 до 24 символов.');
  }
  if (!/^[\p{L}\p{N}_. -]+$/u.test(nick)) {
    throw new Error('В нике можно использовать буквы, цифры, пробел, точку, дефис и _.');
  }
  if (/^[.\s-]/.test(nick) || /[.\s-]$/.test(nick)) {
    throw new Error('Ник не должен начинаться или заканчиваться точкой, пробелом или дефисом.');
  }
  return nick;
}

function makeAccountFile(nickname, id) {
  let base = nickname.toLowerCase()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 40);
  if (!base) base = 'user';
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = 'user-' + base;
  let candidate = `${base}-${id.slice(0, 6)}.json`;
  let n = 1;
  while (fs.existsSync(path.join(ACCOUNTS_DIR, candidate))) {
    candidate = `${base}-${id.slice(0, 6)}-${n++}.json`;
  }
  return path.join(ACCOUNTS_DIR, candidate);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safePasswordMatch(password, account) {
  if (typeof account.password === 'string' && account.password.length > 0) {
    const a = Buffer.from(String(password));
    const b = Buffer.from(account.password);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  try {
    if (!account.salt || !account.hash) return false;
    const actual = Buffer.from(hashPassword(password, account.salt), 'hex');
    const expected = Buffer.from(account.hash, 'hex');
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;
    account.password = String(password);
    delete account.salt;
    delete account.hash;
    saveAccount(account);
    return true;
  } catch {
    return false;
  }
}

function createAccount(nickname, password) {
  const nick = cleanNickname(nickname);
  if (accountsByNick.has(nick.toLowerCase())) {
    throw new Error('Этот ник уже занят. Выберите другой.');
  }
  if (typeof password !== 'string' || password.length < 4 || password.length > 100) {
    throw new Error('Пароль должен быть от 4 до 100 символов.');
  }
  const id = crypto.randomBytes(5).toString('hex');
  const account = normalizeAccount({
    id,
    nickname: nick,
    password: String(password),
    createdAt: new Date().toISOString(),
    stats: defaultStats()
  });
  account.file = makeAccountFile(nick, id);
  account.stats.sessions = 1;
  account.stats.lastSeenAt = new Date().toISOString();
  accounts.set(id, account);
  accountsByNick.set(nick.toLowerCase(), account);
  saveAccount(account);
  return account;
}


function sign(value) {
  return crypto.createHmac('sha256', SECRET).update(value).digest('base64url');
}

function createSession(account) {
  const payload = Buffer.from(JSON.stringify({
    uid: account.id,
    exp: Date.now() + SESSION_MS
  })).toString('base64url');
  return payload + '.' + sign(payload);
}

function readSession(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || !data.exp || data.exp < Date.now()) return null;
    return accounts.get(data.uid) || null;
  } catch {
    return null;
  }
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      out[key] = part.slice(index + 1).trim();
    }
  }
  return out;
}

function authFromRequest(req) {
  return readSession(parseCookies(req.headers.cookie || '')[COOKIE_NAME]);
}

function sessionCookie(token) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_MS / 1000)}`;
}

function clearCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}



function isPrivateIPv4(ip) {
  return /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^169\.254\./.test(ip);
}

function networkInfo() {
  const result = [];
  const interfaces = os.networkInterfaces();
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const item of addresses || []) {
      if (item.family !== 'IPv4' || item.internal) continue;
      let kind = 'other';
      let label = 'Другая сеть';
      if (/radmin/i.test(name) || /^26\./.test(item.address)) {
        kind = 'radmin';
        label = 'Radmin VPN';
      } else if (isPrivateIPv4(item.address)) {
        kind = 'local';
        label = 'Локальная сеть';
      }
      result.push({
        name,
        address: item.address,
        kind,
        label,
        url: `http://${item.address}:${PORT}`
      });
    }
  }
  const order = { local: 0, radmin: 1, other: 2 };
  result.sort((a, b) => order[a.kind] - order[b.kind] || a.address.localeCompare(b.address));
  return {
    hostname: os.hostname(),
    port: PORT,
    addresses: result,
    localUrl: `http://localhost:${PORT}`
  };
}

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours} ч ${minutes} мин`;
  if (minutes > 0) return `${minutes} мин`;
  return 'меньше минуты';
}


const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function baseHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Cache-Control': 'no-store'
  };
}

function sendJson(res, status, payload, extraHeaders) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, Object.assign({
    ...baseHeaders(),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length
  }, extraHeaders || {}));
  res.end(body);
}

function sendText(res, status, text, extraHeaders) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, Object.assign({
    ...baseHeaders(),
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length
  }, extraHeaders || {}));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Слишком большой запрос.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Некорректный JSON.');
  }
}

function sendFile(res, filePath, status = 200) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendText(res, err.code === 'ENOENT' ? 404 : 500, err.code === 'ENOENT' ? 'Не найдено' : 'Ошибка чтения файла');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(status, {
      ...baseHeaders(),
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length
    });
    res.end(data);
  });
}

const rateBuckets = new Map();
function hitRateLimit(key, max, windowMs) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  return bucket.count <= max;
}
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (bucket.resetAt < now) rateBuckets.delete(key);
  }
}, 60 * 1000).unref();


function cleanTitle(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function parseRutube(url) {
  const parts = url.pathname.split('/').filter(Boolean);
  let id = '';
  let live = false;
  if (parts[0] === 'play' && parts[1] === 'embed') id = parts[2] || '';
  else if (parts[0] === 'video' && parts[1] === 'private') id = parts[2] || '';
  else if (parts[0] === 'live' && parts[1] === 'video') { id = parts[2] || ''; live = true; }
  else if (parts[0] === 'live') { id = parts[1] || ''; live = true; }
  else if (parts[0] === 'video') id = parts[1] || '';
  else if (parts[0] === 'shorts') id = parts[1] || '';
  id = decodeURIComponent(id).replace(/[^A-Za-z0-9_-]/g, '');
  if (id.length < 8 || id.length > 80) {
    throw new Error('Не удалось распознать ID видео RuTube. Скопируйте обычную ссылку на видео.');
  }
  const access = url.searchParams.get('p');
  const accessQuery = access ? `?p=${encodeURIComponent(access)}` : '';
  const embedUrl = `https://rutube.ru/play/embed/${id}/` + accessQuery;
  const sourceUrl = live
    ? `https://rutube.ru/live/video/${id}/` + accessQuery
    : `https://rutube.ru/video/${id}/` + accessQuery;
  return {
    provider: 'rutube',
    id,
    key: `rutube:${id}`,
    embedUrl,
    sourceUrl,
    hlsUrl: `/api/rutube/${encodeURIComponent(id)}/stream.m3u8` +
      (access ? `?p=${encodeURIComponent(access)}` : ''),
    defaultTitle: 'Видео на RuTube'
  };
}

function parseVk(url) {
  let oid = url.searchParams.get('oid');
  let videoId = url.searchParams.get('id');
  const hash = url.searchParams.get('hash') || url.searchParams.get('access_key');
  if (!oid || !videoId) {
    const z = url.searchParams.get('z') || url.pathname;
    const match = decodeURIComponent(z).match(/(?:video|clip)(-?\d+)_(\d+)/) ||
      decodeURIComponent(z).match(/(-?\d+)_(\d+)/);
    if (match) {
      oid = match[1];
      videoId = match[2];
    }
  }
  if (!oid || !videoId || !/^-?\d+$/.test(oid) || !/^\d+$/.test(videoId)) {
    throw new Error('Не удалось распознать видео VK. Нужна ссылка вида vk.com/video-123_456.');
  }
  const key = `vk:${oid}_${videoId}`;
  const embedUrl = `https://vk.ru/video_ext.php?oid=${encodeURIComponent(oid)}&id=${encodeURIComponent(videoId)}&hd=2&js_api=1` +
    (hash ? `&hash=${encodeURIComponent(hash)}` : '');
  const sourceUrl = `https://vk.ru/video${oid}_${videoId}`;
  return {
    provider: 'vk',
    id: `${oid}_${videoId}`,
    key,
    embedUrl,
    sourceUrl,
    hlsUrl: `/api/vk/${encodeURIComponent(oid)}/${encodeURIComponent(videoId)}/stream.m3u8` +
      (hash ? `?hash=${encodeURIComponent(hash)}` : ''),
    defaultTitle: 'Видео ВКонтакте'
  };
}

function parseYoutube(url) {
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  let id = '';
  if (host === 'youtu.be') {
    id = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] || '');
  } else {
    const v = url.searchParams.get('v');
    if (v) id = v;
    else {
      const embedMatch = url.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})/);
      const shortsMatch = url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
      const liveMatch = url.pathname.match(/^\/live\/([A-Za-z0-9_-]{11})/);
      id = (embedMatch || shortsMatch || liveMatch)?.[1] || '';
    }
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) {
    throw new Error('Не удалось распознать ID видео YouTube. Скопируйте обычную ссылку на видео.');
  }
  const embedUrl = `https://www.youtube.com/embed/${id}`;
  const sourceUrl = `https://www.youtube.com/watch?v=${id}`;
  return {
    provider: 'youtube',
    id,
    key: `youtube:${id}`,
    embedUrl,
    sourceUrl,
    defaultTitle: 'Видео YouTube'
  };
}

function isVkHost(host) {
  return host === 'vk.com' || host.endsWith('.vk.com') ||
    host === 'vk.ru' || host.endsWith('.vk.ru') ||
    host === 'vkvideo.ru' || host.endsWith('.vkvideo.ru');
}

async function expandVkShortLink(url) {
  const host = url.hostname.toLowerCase();
  if (host !== 'vk.cc' && host !== 'vk.link' && host !== 'vk.to') return url;
  try {
    const response = await fetch(url.href, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'user-agent': HLS_UA, 'accept-language': 'ru-RU,ru;q=0.9' },
      signal: AbortSignal.timeout(7000)
    });
    const location = response.headers.get('location');
    if (location) return new URL(location, url);
  } catch {}
  return url;
}

async function parseVideoInput(raw, requestedTitle) {
  let input = String(raw || '').trim();
  if (!input) throw new Error('Вставьте ссылку на видео.');
  if (/<iframe/i.test(input)) {
    const match = /src\s*=\s*["']([^"']+)["']/i.exec(input);
    if (!match) throw new Error('В коде iframe не найден src.');
    input = match[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  }
  if (input.startsWith('//')) input = 'https:' + input;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(input) && /^[\w.-]+\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(input)) {
    input = 'https://' + input;
  }
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Это не похоже на ссылку.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Ссылка должна начинаться с http:// или https://.');
  }
  url = await expandVkShortLink(url);
  let host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let parsed;
  let provider = '';
  if (host === 'rutube.ru' || host.endsWith('.rutube.ru')) {
    parsed = parseRutube(url);
    provider = 'RuTube';
  } else if (isVkHost(host)) {
    parsed = parseVk(url);
    provider = 'VK Видео';
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtu.be') {
    parsed = parseYoutube(url);
    provider = 'YouTube';
  } else if (/\.(mp4|webm|ogv|ogg|m4v)$/i.test(url.pathname)) {
    let basename = '';
    try {
      basename = decodeURIComponent(url.pathname.split('/').pop() || '');
    } catch {}
    basename = basename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    parsed = {
      provider: 'direct',
      id: url.href,
      key: `direct:${url.href}`,
      src: url.href,
      sourceUrl: url.href,
      defaultTitle: basename ? basename.slice(0, 90) : 'Прямое видео'
    };
    provider = 'прямой ссылке';
  } else {
    throw new Error('Поддерживаются VK Видео, RuTube, YouTube и прямые ссылки на .mp4/.webm/.ogg.');
  }
  const title = cleanTitle(requestedTitle) || parsed.defaultTitle;
  const video = {
    key: parsed.key,
    provider: parsed.provider,
    id: parsed.id,
    title,
    sourceUrl: parsed.sourceUrl,
    providerLabel: provider
  };
  if (parsed.embedUrl) video.embedUrl = parsed.embedUrl;
  if (parsed.hlsUrl) video.hlsUrl = parsed.hlsUrl;
  if (parsed.src) video.src = parsed.src;
  return video;
}


const HLS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function isAllowedHlsUrl(value) {
  let url;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  const allowed = (domain) => host === domain || host.endsWith('.' + domain);
  return allowed('rutube.ru') || allowed('rtbcdn.ru') ||
    allowed('okcdn.ru') || allowed('vk-cdn.net') || allowed('vk-cdn.ru') ||
    allowed('vk.com') || allowed('vk.ru') || allowed('vkvideo.ru');
}

function encodeHlsTarget(value) {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function decodeHlsTarget(value) {
  if (!value || value.length > 8192) return '';
  try { return Buffer.from(value, 'base64url').toString('utf8'); } catch { return ''; }
}

function proxiedHlsUrl(target) {
  return '/hls?u=' + encodeHlsTarget(target);
}

function rewriteHlsPlaylist(text, baseUrl) {
  const absolute = (value) => {
    try { return new URL(value, baseUrl).href; } catch { return ''; }
  };
  const rewriteAttributes = (line) => line.replace(/URI="([^"]+)"/g, (match, uri) => {
    const target = absolute(uri);
    return target ? `URI="${proxiedHlsUrl(target)}"` : match;
  });
  return text.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith('#')) {
      if (/^#EXT-X-(KEY|SESSION-KEY|MAP|MEDIA|I-FRAME-STREAM-INF|PART|PRELOAD-HINT):/i.test(trimmed)) {
        return rewriteAttributes(line);
      }
      return line;
    }
    const target = absolute(trimmed);
    return target ? proxiedHlsUrl(target) : line;
  }).join('\n');
}

const rutubeStreamCache = new Map();

async function resolveRutubeStream(id, access) {
  const cacheKey = `${id}|${access || ''}`;
  const cached = rutubeStreamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const api = 'https://rutube.ru/api/play/options/' + encodeURIComponent(id) +
    '/?no_404=true' + (access ? '&p=' + encodeURIComponent(access) : '');
  const response = await fetch(api, {
    headers: {
      'user-agent': HLS_UA,
      'accept-language': 'ru-RU,ru;q=0.9',
      referer: 'https://rutube.ru/'
    },
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error('RuTube API ответил ' + response.status);
  const data = await response.json().catch(() => null);
  const balancer = data && data.video_balancer;
  const stream = balancer && (balancer.m3u8 || balancer.default);
  if (!stream || typeof stream !== 'string') throw new Error('RuTube не отдал поток для этого видео.');
  const absolute = new URL(stream, 'https://rutube.ru/').href;
  if (!isAllowedHlsUrl(absolute)) throw new Error('Неожиданный адрес потока RuTube.');
  rutubeStreamCache.set(cacheKey, { url: absolute, expiresAt: Date.now() + 4 * 60 * 1000 });
  return absolute;
}

async function serveHlsMaster(res, master, referer, errorLabel) {
  let upstream;
  try {
    upstream = await fetch(master, {
      headers: {
        'user-agent': HLS_UA,
        'accept-language': 'ru-RU,ru;q=0.9',
        referer
      },
      signal: AbortSignal.timeout(9000)
    });
  } catch {
    sendJson(res, 502, { error: 'Не удалось получить поток ' + errorLabel + '.' });
    return;
  }
  if (!upstream.ok) {
    sendJson(res, 502, { error: errorLabel + ' вернул ошибку ' + upstream.status + '.' });
    return;
  }
  const text = await upstream.text();
  const body = Buffer.from(rewriteHlsPlaylist(text, upstream.url || master), 'utf8');
  res.writeHead(200, {
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

async function serveRutubeStream(res, id, access) {
  let master;
  try {
    master = await resolveRutubeStream(id, access);
  } catch (err) {
    sendJson(res, 404, { error: err.message || 'Поток RuTube недоступен.' });
    return;
  }
  await serveHlsMaster(res, master, 'https://rutube.ru/', 'RuTube');
}


const VK_CLIENT_ID = '6287487';
const VK_CLIENT_SECRET = 'QbYic1K3lEV5kTGiqlq2';
const VK_SCOPES = 'audio_anonymous,video_anonymous,photos_anonymous,profile_anonymous';

let vkTokenCache = { token: '', expiresAt: 0 };

async function getVkAnonToken(force = false) {
  if (!force && vkTokenCache.token && vkTokenCache.expiresAt > Date.now()) return vkTokenCache.token;
  if (vkTokenPromise && !force) return vkTokenPromise;
  const load = (async () => {
    const body = new URLSearchParams({
      client_secret: VK_CLIENT_SECRET,
      client_id: VK_CLIENT_ID,
      scopes: VK_SCOPES,
      isApiOauthAnonymEnabled: 'false',
      version: '1',
      app_id: VK_CLIENT_ID
    });
    const response = await fetch('https://login.vk.ru/?act=get_anonym_token', {
      method: 'POST',
      headers: {
        'user-agent': HLS_UA,
        'accept-language': 'ru-RU,ru;q=0.9',
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://vk.ru',
        referer: 'https://vk.ru/'
      },
      body,
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw new Error('VK не выдал анонимный ключ (' + response.status + ').');
    const data = await response.json().catch(() => null);
    const token = data && data.data && data.data.access_token;
    if (!token || typeof token !== 'string') throw new Error('VK не выдал анонимный ключ.');
    vkTokenCache = { token, expiresAt: Date.now() + 50 * 60 * 1000 };
    return token;
  })();
  vkTokenPromise = load;
  try {
    return await load;
  } finally {
    if (vkTokenPromise === load) vkTokenPromise = null;
  }
}

let vkTokenPromise = null;
const vkStreamCache = new Map();

function pickVkHlsUrl(formats) {
  if (!formats || typeof formats !== 'object') return '';
  for (const key of ['hls', 'hls_fmp4', 'hls_live_playback', 'live_hls']) {
    const value = formats[key];
    if (typeof value === 'string' && /^https:\/\//i.test(value)) return value;
  }
  for (const value of Object.values(formats)) {
    if (typeof value === 'string' && /^https:\/\//i.test(value) && /\.m3u8(\?|$)/i.test(value)) return value;
  }
  return '';
}

function firstFulfilled(promises) {
  return new Promise((resolve, reject) => {
    let pending = promises.length;
    let firstError = null;
    for (const promise of promises) {
      Promise.resolve(promise).then(resolve, (error) => {
        if (!firstError && error) firstError = error;
        pending -= 1;
        if (pending === 0) reject(firstError || new Error('VK не отдал прямой поток для этого видео.'));
      });
    }
  });
}

async function resolveVkByAlVideo(oid, videoId) {
  const response = await fetch('https://vk.com/al_video.php', {
    method: 'POST',
    headers: {
      'user-agent': HLS_UA,
      'accept-language': 'ru-RU,ru;q=0.9',
      'content-type': 'application/x-www-form-urlencoded',
      'x-requested-with': 'XMLHttpRequest',
      origin: 'https://vk.com',
      referer: 'https://vk.com/'
    },
    body: new URLSearchParams({ act: 'show', video: `${oid}_${videoId}`, al: '1' }),
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error('VK ответил ' + response.status + '.');
  const data = await response.json().catch(() => null);
  if (!data || !Array.isArray(data.payload)) throw new Error('VK вернул неожиданный ответ.');
  if (data.payload[0] !== 0) {
    const payload = data.payload[1];
    let detail = Array.isArray(payload) && typeof payload[0] === 'string' ? payload[0] : '';
    detail = detail.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    throw new Error(detail || 'VK не отдал это видео для встраивания.');
  }
  const parts = data.payload[1];
  const opts = Array.isArray(parts)
    ? [...parts].reverse().find((item) => item && typeof item === 'object' && (item.player || item.mvData))
    : null;
  const params = opts && opts.player && Array.isArray(opts.player.params) ? opts.player.params[0] : null;
  const url = pickVkHlsUrl(params);
  if (!url) throw new Error('VK не отдал прямой поток для этого видео.');
  const mv = (opts && opts.mvData) || {};
  return {
    url,
    title: typeof mv.title === 'string' ? mv.title : '',
    duration: Number(mv.duration) || 0
  };
}

async function requestVkEmbed(oid, videoId, hash, token) {
  const response = await fetch(
    'https://api.vk.ru/method/video.getEmbed?v=5.289&client_id=' + VK_CLIENT_ID,
    {
      method: 'POST',
      headers: {
        'user-agent': HLS_UA,
        'accept-language': 'ru-RU,ru;q=0.9',
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://vk.ru',
        referer: 'https://vk.ru/'
      },
      body: new URLSearchParams({
        owner_id: oid,
        video_id: videoId,
        hash: hash || '',
        partner_name: '',
        ref_url: 'https://vk.ru/',
        access_token: token
      }),
      signal: AbortSignal.timeout(9000)
    }
  );
  if (!response.ok) throw new Error('VK API ответил ' + response.status + '.');
  return response.json().catch(() => null);
}

async function resolveVkByEmbedApi(oid, videoId, hash) {
  let token = await getVkAnonToken();
  let data = await requestVkEmbed(oid, videoId, hash, token);
  if (data && data.error && [5, 6, 14].includes(Number(data.error.error_code))) {
    token = await getVkAnonToken(true);
    data = await requestVkEmbed(oid, videoId, hash, token);
  }
  if (data && data.error) {
    throw new Error(data.error.error_msg || 'VK не отдал это видео для встраивания.');
  }
  const video = data && data.response && data.response.video;
  if (video && Number(video.error_code)) {
    throw new Error(video.error_message || 'VK не отдал это видео для встраивания.');
  }
  const url = pickVkHlsUrl(video && video.files);
  if (!url) throw new Error('VK не отдал прямой поток для этого видео.');
  return {
    url,
    title: typeof video.title === 'string' ? video.title : '',
    duration: Number(video.duration) || 0
  };
}

async function resolveVkStream(oid, videoId, hash) {
  const cacheKey = `${oid}_${videoId}|${hash || ''}`;
  const cached = vkStreamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const resolved = await firstFulfilled([
    resolveVkByAlVideo(oid, videoId),
    resolveVkByEmbedApi(oid, videoId, hash)
  ]);
  if (!resolved || !pickVkHlsUrl({ hls: resolved.url })) {
    throw new Error('Неожиданный адрес потока VK.');
  }
  if (!isAllowedHlsUrl(resolved.url)) throw new Error('Неожиданный адрес потока VK.');
  const result = {
    url: resolved.url,
    title: resolved.title || '',
    duration: resolved.duration || 0,
    expiresAt: Date.now() + 10 * 60 * 1000
  };
  if (vkStreamCache.size > 120) vkStreamCache.clear();
  vkStreamCache.set(cacheKey, result);
  return result;
}

async function serveVkStream(res, oid, videoId, hash) {
  let resolved;
  try {
    resolved = await resolveVkStream(oid, videoId, hash);
  } catch (err) {
    sendJson(res, 404, { error: err.message || 'Поток VK недоступен.' });
    return;
  }
  await serveHlsMaster(res, resolved.url, 'https://vk.ru/', 'VK');
}

async function serveHlsProxy(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Метод не поддерживается.');
    return;
  }
  const target = decodeHlsTarget(url.searchParams.get('u') || '');
  if (!target || !isAllowedHlsUrl(target)) {
    sendText(res, 400, 'Некорректная ссылка потока.');
    return;
  }
  let referer = 'https://rutube.ru/';
  try {
    const targetHost = new URL(target).hostname.toLowerCase();
    if (targetHost.endsWith('okcdn.ru') || targetHost.endsWith('vk-cdn.net') ||
        targetHost.endsWith('vk-cdn.ru') || targetHost.endsWith('vk.com') ||
        targetHost.endsWith('vk.ru') || targetHost.endsWith('vkvideo.ru')) {
      referer = 'https://vk.ru/';
    }
  } catch {}
  let upstream;
  try {
    upstream = await fetch(target, {
      headers: {
        'user-agent': HLS_UA,
        'accept-language': 'ru-RU,ru;q=0.9',
        accept: '*/*',
        referer
      },
      redirect: 'follow'
    });
  } catch {
    sendText(res, 502, 'Поток недоступен.');
    return;
  }
  if (!upstream.ok) {
    sendText(res, upstream.status === 404 ? 404 : 502, 'Поток недоступен.');
    return;
  }
  const type = upstream.headers.get('content-type') || '';
  let isPlaylist = /mpegurl/i.test(type);
  if (!isPlaylist) {
    try { isPlaylist = new URL(upstream.url).pathname.endsWith('.m3u8'); } catch {}
  }
  if (isPlaylist) {
    const text = await upstream.text();
    const body = Buffer.from(rewriteHlsPlaylist(text, upstream.url || target), 'utf8');
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }
  if (!upstream.body) {
    sendText(res, 502, 'Поток недоступен.');
    return;
  }
  res.writeHead(200, {
    'Access-Control-Allow-Origin': '*',
    'Content-Type': type || 'application/octet-stream',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.method === 'HEAD') {
    res.end();
    try { upstream.body.cancel(); } catch {}
    return;
  }
  const stream = Readable.fromWeb(upstream.body);
  stream.on('error', () => { try { res.destroy(); } catch {} });
  res.on('close', () => { try { stream.destroy(); } catch {} });
  stream.pipe(res);
}


const rooms = new Map();
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newRoomCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
    if (!rooms.has(code)) return code;
  }
  throw new Error('Не удалось создать код зала.');
}

function createRoom(name, creator) {
  const code = newRoomCode();
  const cleanName = cleanTitle(name).slice(0, 48) || `Сеанс ${creator.nickname}`;
  const room = {
    code,
    name: cleanName,
    createdAt: Date.now(),
    createdBy: creator.id,
    hostAccountId: creator.id,
    hostSocketId: null,
    hostGraceTimer: null,
    emptyTimer: null,
    users: new Map(),
    video: null,
    state: { playing: false, time: 0, updatedAt: Date.now(), seq: 0 },
    chat: [],
    watchedByUser: new Map(),
    countedFilms: new Set(),
    visitedUsers: new Set(),
    lastActivityAt: Date.now()
  };
  rooms.set(code, room);
  return room;
}

function roomState(room) {
  const now = Date.now();
  const elapsed = room.state.playing ? Math.max(0, now - room.state.updatedAt) / 1000 : 0;
  return {
    playing: room.state.playing,
    time: Math.max(0, Number((room.state.time + elapsed).toFixed(2))),
    at: now,
    seq: room.state.seq
  };
}

function roomUsers(room) {
  const grouped = new Map();
  for (const client of room.users.values()) {
    const existing = grouped.get(client.account.id);
    if (!existing || client.joinedAt < existing.joinedAt) {
      grouped.set(client.account.id, {
        id: client.account.id,
        nickname: client.account.nickname,
        joinedAt: client.joinedAt,
        host: client.account.id === room.hostAccountId
      });
    }
  }
  return [...grouped.values()].sort((a, b) => {
    if (a.host !== b.host) return a.host ? -1 : 1;
    return a.joinedAt - b.joinedAt;
  });
}

function getRoomFor(client) {
  return client.roomCode ? rooms.get(client.roomCode) : null;
}

function isHost(client, room) {
  return Boolean(room && room.hostSocketId === client.id);
}

function systemMessage(text) {
  return {
    id: crypto.randomUUID(),
    system: true,
    text: String(text || '').slice(0, 240),
    at: new Date().toISOString()
  };
}

function pushSystem(room, text) {
  const message = systemMessage(text);
  room.chat.push(message);
  if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
  broadcast(room, { type: 'chat', message });
  return message;
}

function resetRoomPlayback(room) {
  room.state = { playing: false, time: 0, updatedAt: Date.now(), seq: room.state.seq + 1 };
}

function setVideo(room, video, client) {
  room.video = video;
  resetRoomPlayback(room);
  room.watchedByUser.clear();
  room.countedFilms.clear();
  room.lastActivityAt = Date.now();
  broadcast(room, { type: 'video', video: room.video, state: roomState(room) });
  pushSystem(room, `Хост включил «${video.title}».`);
}

function broadcast(room, message, exceptClientId) {
  if (!room) return;
  const data = Buffer.from(JSON.stringify(message));
  for (const client of room.users.values()) {
    if (client.id === exceptClientId) continue;
    sendFrame(client, 0x1, data);
  }
}

function broadcastPresence(room) {
  if (!room) return;
  broadcast(room, {
    type: 'presence',
    users: roomUsers(room),
    hostSocketId: room.hostSocketId,
    hostAccountId: room.hostAccountId
  });
}

function broadcastHost(room) {
  if (!room) return;
  broadcast(room, {
    type: 'host',
    users: roomUsers(room),
    hostSocketId: room.hostSocketId,
    hostAccountId: room.hostAccountId
  });
}

function assignHost(room, client) {
  if (!room || !client) return;
  clearTimeout(room.hostGraceTimer);
  room.hostGraceTimer = null;
  room.hostAccountId = client.account.id;
  room.hostSocketId = client.id;
}

function scheduleHostPromotion(room) {
  clearTimeout(room.hostGraceTimer);
  room.hostGraceTimer = setTimeout(() => {
    room.hostGraceTimer = null;
    if (room.hostSocketId) return;
    const next = [...room.users.values()].sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (!next) return;
    assignHost(room, next);
    broadcastHost(room);
    pushSystem(room, `${next.account.nickname} теперь ведёт показ.`);
  }, 6000);
  room.hostGraceTimer.unref?.();
}

function joinRoom(client, rawCode) {
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (client.roomCode) leaveRoom(client);
  const room = rooms.get(code);
  if (!room) {
    sendJsonWs(client, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Зал не найден. Проверьте код.' });
    return;
  }
  clearTimeout(room.emptyTimer);
  room.emptyTimer = null;
  room.lastActivityAt = Date.now();

  client.roomCode = code;
  client.joinedAt = Date.now();
  room.users.set(client.id, client);

  if (!room.hostSocketId && room.hostAccountId === client.account.id) {
    assignHost(room, client);
  } else if (!room.hostAccountId && !room.hostSocketId) {
    assignHost(room, client);
  }

  if (!room.visitedUsers.has(client.account.id)) {
    room.visitedUsers.add(client.account.id);
    if (client.account.id !== room.createdBy) {
      client.account.stats.lobbiesJoined += 1;
      client.account.stats.lastSeenAt = new Date().toISOString();
      try { saveAccount(client.account); } catch (err) { console.error('Не удалось сохранить статистику:', err.message); }
    }
  }

  sendJsonWs(client, {
    type: 'joined',
    selfId: client.id,
    youAreHost: room.hostSocketId === client.id,
    room: {
      code: room.code,
      name: room.name,
      createdAt: room.createdAt,
      hostSocketId: room.hostSocketId,
      hostAccountId: room.hostAccountId,
      users: roomUsers(room),
      video: room.video,
      state: roomState(room),
      chat: room.chat.slice(-80)
    }
  });
  broadcastPresence(room);
}

function leaveRoom(client) {
  const room = getRoomFor(client);
  if (!room) return;
  const wasHost = room.hostSocketId === client.id;
  room.users.delete(client.id);
  client.roomCode = null;
  room.lastActivityAt = Date.now();

  if (wasHost) {
    room.hostSocketId = null;
    const sameAccount = [...room.users.values()]
      .filter((item) => item.account.id === room.hostAccountId)
      .sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (sameAccount) {
      assignHost(room, sameAccount);
      broadcastHost(room);
    } else {
      scheduleHostPromotion(room);
    }
  }

  broadcastPresence(room);

  if (room.users.size === 0) {
    clearTimeout(room.emptyTimer);
    room.emptyTimer = setTimeout(() => {
      if (room.users.size !== 0) return;
      room.hostAccountId = null;
      room.hostSocketId = null;
      room.emptyTimer = null;
    }, 30000);
    room.emptyTimer.unref?.();
  }
}


const clients = new Map();
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_MESSAGE = 1024 * 1024;

function sendFrame(client, opcode, payload) {
  const socket = client.socket;
  if (!socket || socket.destroyed) return;
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || '');
  let header;
  if (body.length < 126) {
    header = Buffer.from([0x80 | opcode, body.length]);
  } else if (body.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(body.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(body.length), 2);
  }
  try {
    socket.write(header);
    if (body.length) socket.write(body);
  } catch {
    cleanupClient(client);
  }
}

function sendJsonWs(client, payload) {
  sendFrame(client, 0x1, Buffer.from(JSON.stringify(payload)));
}

function wsError(client, message, context) {
  sendJsonWs(client, { type: 'error', message, context: context || null });
}

function closeWs(client, code = 1000, reason = '') {
  if (!client.closed) {
    const reasonBuf = Buffer.from(reason);
    const payload = Buffer.alloc(2 + Math.min(reasonBuf.length, 120));
    payload.writeUInt16BE(code, 0);
    reasonBuf.copy(payload, 2, 0, Math.min(reasonBuf.length, 120));
    sendFrame(client, 0x8, payload);
  }
  client.socket.end();
}

function parseFrames(client, chunk) {
  if (client.closed) return;
  client.buffer = Buffer.concat([client.buffer, chunk]);
  if (client.buffer.length > MAX_WS_MESSAGE + 64) {
    closeWs(client, 1009, 'Слишком большое сообщение');
    return;
  }
  while (true) {
    const buffer = client.buffer;
    if (buffer.length < 2) return;
    const fin = Boolean(buffer[0] & 0x80);
    const opcode = buffer[0] & 0x0f;
    const masked = Boolean(buffer[1] & 0x80);
    let length = buffer[1] & 0x7f;
    let offset = 2;
    if (length === 126) {
      if (buffer.length < 4) return;
      length = buffer.readUInt16BE(2);
      offset = 4;
    } else if (length === 127) {
      if (buffer.length < 10) return;
      const big = buffer.readBigUInt64BE(2);
      if (big > BigInt(MAX_WS_MESSAGE)) {
        closeWs(client, 1009, 'Слишком большое сообщение');
        return;
      }
      length = Number(big);
      offset = 10;
    }
    if (!masked) {
      closeWs(client, 1002, 'Ожидался masked frame');
      return;
    }
    if (buffer.length < offset + 4) return;
    const mask = buffer.subarray(offset, offset + 4);
    offset += 4;
    if (buffer.length < offset + length) return;
    const payload = Buffer.alloc(length);
    for (let i = 0; i < length; i++) payload[i] = buffer[offset + i] ^ mask[i & 3];
    client.buffer = buffer.subarray(offset + length);

    if (opcode === 0x8) {
      closeWs(client, 1000, '');
      return;
    }
    if (opcode === 0x9) {
      sendFrame(client, 0xA, payload);
      continue;
    }
    if (opcode === 0xA) {
      client.alive = true;
      continue;
    }
    if (opcode === 0x0) {
      if (!client.fragment) {
        closeWs(client, 1002, 'Ошибка фрагментации');
        return;
      }
      client.fragment.push(payload);
      client.fragmentSize += payload.length;
      if (client.fragmentSize > MAX_WS_MESSAGE) {
        closeWs(client, 1009, 'Слишком большое сообщение');
        return;
      }
      if (fin) {
        const full = Buffer.concat(client.fragment);
        client.fragment = null;
        client.fragmentSize = 0;
        handleWsText(client, full);
      }
      continue;
    }
    if (opcode === 0x1) {
      if (fin) {
        handleWsText(client, payload);
      } else {
        client.fragment = [payload];
        client.fragmentSize = payload.length;
      }
      continue;
    }
    if (opcode === 0x2) {
      closeWs(client, 1003, 'Бинарные сообщения не поддерживаются');
      return;
    }
    closeWs(client, 1002, 'Неизвестный opcode');
    return;
  }
}

async function handleWsText(client, payload) {
  if (payload.length > 32 * 1024) {
    wsError(client, 'Слишком длинное сообщение.');
    return;
  }
  let message;
  try {
    message = JSON.parse(payload.toString('utf8'));
  } catch {
    wsError(client, 'Некорректное сообщение.');
    return;
  }
  if (!message || typeof message.type !== 'string') return;
  const room = getRoomFor(client);

  switch (message.type) {
    case 'join':
      joinRoom(client, message.code);
      return;

    case 'leave':
      leaveRoom(client);
      return;

    case 'chat': {
      if (!room) return wsError(client, 'Сначала войдите в зал.');
      const now = Date.now();
      if (now - client.lastChatAt < 700) return;
      client.lastChatAt = now;
      const text = String(message.text || '')
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300);
      if (!text) return;
      const entry = {
        id: crypto.randomUUID(),
        system: false,
        userId: client.account.id,
        nick: client.account.nickname,
        text,
        at: new Date().toISOString()
      };
      room.chat.push(entry);
      if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
      room.lastActivityAt = Date.now();
      broadcast(room, { type: 'chat', message: entry });
      return;
    }

    case 'setVideo': {
      if (!room) return wsError(client, 'Сначала войдите в зал.');
      if (!isHost(client, room)) return wsError(client, 'Выбирать видео может только хост.');
      try {
        const video = await parseVideoInput(message.url, message.title);
        setVideo(room, video, client);
      } catch (err) {
        wsError(client, err.message, 'video');
      }
      return;
    }

    case 'clearVideo': {
      if (!room) return;
      if (!isHost(client, room)) return wsError(client, 'Менять видео может только хост.');
      room.video = null;
      resetRoomPlayback(room);
      broadcast(room, { type: 'video', video: null, state: roomState(room) });
      pushSystem(room, 'Хост остановил показ.');
      return;
    }

    case 'sync': {
      if (!room) return;
      if (!isHost(client, room)) return;
      if (!room.video) return;
      const action = String(message.action || '');
      if (!['play', 'pause', 'seek', 'tick'].includes(action)) return;
      let time = Number(message.time);
      if (!Number.isFinite(time) || time < 0) time = 0;
      time = Math.min(time, 24 * 60 * 60);
      const playing = action === 'play' ? true : action === 'pause' ? false : Boolean(message.playing);
      room.state.time = time;
      room.state.playing = playing;
      room.state.updatedAt = Date.now();
      room.state.seq += 1;
      room.lastActivityAt = Date.now();
      broadcast(room, {
        type: 'sync',
        action,
        state: roomState(room),
        from: client.account.nickname
      }, client.id);
      return;
    }

    default:
      return;
  }
}

function cleanupClient(client) {
  if (client.closed) return;
  client.closed = true;
  leaveRoom(client);
  clients.delete(client.id);
  try { client.socket.destroy(); } catch {}
}

function createWsClient(socket, account, head) {
  const client = {
    id: crypto.randomUUID(),
    socket,
    account,
    buffer: Buffer.alloc(0),
    fragment: null,
    fragmentSize: 0,
    alive: true,
    closed: false,
    roomCode: null,
    joinedAt: 0,
    lastChatAt: 0
  };
  clients.set(client.id, client);
  socket.setNoDelay(true);
  socket.setKeepAlive(true, 30000);
  socket.on('data', (chunk) => parseFrames(client, chunk));
  socket.on('close', () => cleanupClient(client));
  socket.on('end', () => cleanupClient(client));
  socket.on('error', () => cleanupClient(client));
  if (head && head.length) parseFrames(client, head);
  sendJsonWs(client, { type: 'hello', selfId: client.id, nickname: account.nickname });
}

setInterval(() => {
  for (const client of clients.values()) {
    if (!client.alive) {
      cleanupClient(client);
      continue;
    }
    client.alive = false;
    sendFrame(client, 0x9, Buffer.alloc(0));
  }
}, 30000).unref();

setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    if (room.users.size === 0 && room.lastActivityAt < cutoff) {
      clearTimeout(room.hostGraceTimer);
      clearTimeout(room.emptyTimer);
      rooms.delete(code);
    }
  }
}, 60 * 60 * 1000).unref();


async function updateHeartbeat(account, body) {
  let online = Math.floor(Number(body.online) || 0);
  let watch = Math.floor(Number(body.watch) || 0);
  online = Math.max(0, Math.min(online, 180));
  watch = Math.max(0, Math.min(watch, online, 180));

  account.stats.onlineSeconds += online;
  account.stats.watchSeconds += watch;
  account.stats.lastSeenAt = new Date().toISOString();

  const code = String(body.roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const room = rooms.get(code);
  if (room && room.video && watch > 0) {
    const inRoom = [...room.users.values()].some((client) => client.account.id === account.id);
    if (inRoom) {
      const video = room.video;
      let record = room.watchedByUser.get(account.id);
      if (!record || record.key !== video.key) {
        record = { key: video.key, seconds: 0 };
        room.watchedByUser.set(account.id, record);
      }
      record.seconds += watch;

      let historyEntry = account.stats.history.find((item) =>
        item.roomCode === room.code && item.key === video.key
      );
      const at = new Date().toISOString();
      if (historyEntry) {
        historyEntry.watchedSeconds += watch;
        historyEntry.at = at;
        historyEntry.title = video.title;
        const index = account.stats.history.indexOf(historyEntry);
        if (index > 0) {
          account.stats.history.splice(index, 1);
          account.stats.history.unshift(historyEntry);
        }
      } else {
        historyEntry = {
          key: video.key,
          title: video.title,
          provider: video.provider,
          roomCode: room.code,
          watchedSeconds: watch,
          at
        };
        account.stats.history.unshift(historyEntry);
      }
      account.stats.history = account.stats.history.slice(0, 15);

      const countedKey = `${account.id}:${video.key}`;
      if (record.seconds >= 60 && !room.countedFilms.has(countedKey)) {
        room.countedFilms.add(countedKey);
        account.stats.filmsWatched += 1;
      }
    }
  }

  saveAccount(account);
  return publicProfile(account);
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method;
  const ip = req.socket.remoteAddress || 'local';

  const rutubeStream = pathname.match(/^\/api\/rutube\/([A-Za-z0-9_-]{8,80})\/stream\.m3u8$/);
  if (method === 'GET' && rutubeStream) {
    await serveRutubeStream(res, rutubeStream[1], url.searchParams.get('p'));
    return;
  }

  const vkStream = pathname.match(/^\/api\/vk\/(-?\d+)\/(\d+)\/stream\.m3u8$/);
  if (method === 'GET' && vkStream) {
    await serveVkStream(res, vkStream[1], vkStream[2], url.searchParams.get('hash'));
    return;
  }

  if (method === 'POST' && pathname === '/api/register') {
    if (!hitRateLimit('register:' + ip, 20, 10 * 60 * 1000)) {
      sendJson(res, 429, { error: 'Слишком много попыток регистрации. Подождите немного.' });
      return;
    }
    const body = await readJson(req);
    let account;
    try {
      account = createAccount(body.nickname, body.password);
    } catch (err) {
      sendJson(res, 400, { error: err.message });
      return;
    }
    const token = createSession(account);
    sendJson(res, 200, { user: publicProfile(account) }, { 'Set-Cookie': sessionCookie(token) });
    return;
  }

  if (method === 'POST' && pathname === '/api/login') {
    if (!hitRateLimit('login:' + ip, 25, 5 * 60 * 1000)) {
      sendJson(res, 429, { error: 'Слишком много попыток входа. Подождите пару минут.' });
      return;
    }
    const body = await readJson(req);
    const login = String(body.login ?? body.nickname ?? '').trim();
    const account = accountsByNick.get(login.toLowerCase());
    if (!account || !safePasswordMatch(String(body.password || ''), account)) {
      sendJson(res, 401, { error: 'Неверный ник или пароль.' });
      return;
    }
    account.stats.sessions += 1;
    account.stats.lastSeenAt = new Date().toISOString();
    saveAccount(account);
    const token = createSession(account);
    sendJson(res, 200, { user: publicProfile(account) }, { 'Set-Cookie': sessionCookie(token) });
    return;
  }

  if (method === 'POST' && pathname === '/api/logout') {
    sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
    return;
  }

  const account = authFromRequest(req);

  if (method === 'GET' && pathname === '/api/me') {
    if (!account) {
      sendJson(res, 401, { error: 'Требуется вход.' });
      return;
    }
    sendJson(res, 200, { user: publicProfile(account) });
    return;
  }

  if (!account) {
    sendJson(res, 401, { error: 'Требуется вход.' });
    return;
  }

  if (method === 'POST' && pathname === '/api/rooms') {
    const body = await readJson(req);
    const room = createRoom(body.name, account);
    account.stats.lobbiesCreated += 1;
    account.stats.lastSeenAt = new Date().toISOString();
    saveAccount(account);
    sendJson(res, 200, { room: { code: room.code, name: room.name } });
    return;
  }

  const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{1,10})$/);
  if (method === 'GET' && roomMatch) {
    const room = rooms.get(roomMatch[1].toUpperCase());
    if (!room) {
      sendJson(res, 404, { error: 'Зал не найден.' });
      return;
    }
    sendJson(res, 200, {
      room: {
        code: room.code,
        name: room.name,
        users: roomUsers(room).length,
        hasVideo: Boolean(room.video),
        playing: room.state.playing
      }
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/heartbeat') {
    const body = await readJson(req);
    const profile = await updateHeartbeat(account, body);
    sendJson(res, 200, { ok: true, user: profile });
    return;
  }

  sendJson(res, 404, { error: 'Неизвестный запрос.' });
}

function serveStatic(req, res, url) {
  const method = req.method;
  if (method !== 'GET' && method !== 'HEAD') {
    sendText(res, 405, 'Метод не поддерживается.');
    return;
  }
  const pathname = url.pathname;
  if (pathname === '/' || /^\/room\/[A-Za-z0-9]{1,12}\/?$/.test(pathname)) {
    sendFile(res, path.join(PUBLIC_DIR, 'index.html'));
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendText(res, 400, 'Некорректный путь.');
    return;
  }
  if (decoded.includes('\0')) {
    sendText(res, 400, 'Некорректный путь.');
    return;
  }
  const relative = decoded.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    sendText(res, 403, 'Запрещено.');
    return;
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    sendText(res, 404, 'Не найдено.');
    return;
  }
  if (!stat.isFile()) {
    sendText(res, 404, 'Не найдено.');
    return;
  }
  sendFile(res, filePath);
}


loadAccounts();

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    sendText(res, 400, 'Некорректный адрес.');
    return;
  }
  if (url.pathname === '/hls') {
    serveHlsProxy(req, res, url).catch(() => {
      if (!res.headersSent) sendText(res, 502, 'Поток недоступен.');
      else { try { res.destroy(); } catch {} }
    });
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((err) => {
      console.error('API error:', err);
      if (!res.headersSent) {
        sendJson(res, 400, { error: err.message || 'Ошибка запроса.' });
      } else {
        try { res.end(); } catch {}
      }
    });
    return;
  }
  serveStatic(req, res, url);
});

server.on('upgrade', (req, socket, head) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    socket.destroy();
    return;
  }
  if (url.pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) throw new Error('origin');
    } catch {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
  }
  const account = authFromRequest(req);
  if (!account) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key || req.headers['sec-websocket-version'] !== '13') {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n` +
    '\r\n'
  );
  createWsClient(socket, account, head);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nПорт ${PORT} уже занят. Закройте другой сервер или запустите: set PORT=3001 && node server.js\n`);
  } else {
    console.error('Ошибка сервера:', err);
  }
  process.exit(1);
});

server.listen(PORT, BIND_HOST, () => {
  const info = networkInfo();
  const local = info.addresses.filter((item) => item.kind === 'local');
  const radmin = info.addresses.filter((item) => item.kind === 'radmin');
  const other = info.addresses.filter((item) => item.kind === 'other');

  console.log('');
  console.log('  СЕАНС  ·  сервер совместного просмотра');
  console.log('  ────────────────────────────────────────────────');
  console.log(`  Этот компьютер   http://localhost:${PORT}`);
  if (local.length) {
    for (const item of local) {
      console.log(`  Локальная сеть   ${item.url}  (${item.name})`);
    }
  } else {
    console.log('  Локальная сеть   не обнаружена');
  }
  if (radmin.length) {
    for (const item of radmin) {
      console.log(`  Radmin VPN       ${item.url}  (${item.name})`);
    }
  } else {
    console.log('  Radmin VPN       не обнаружен');
  }
  for (const item of other) {
    console.log(`  Другая сеть      ${item.url}  (${item.name})`);
  }
  console.log('  ────────────────────────────────────────────────');
  console.log(`  Аккаунты         ${ACCOUNTS_DIR}`);
  console.log('  Если друзья не подключаются — разрешите Node.js');
  console.log('  в брандмауэре Windows для частных сетей.');
  console.log('');
});

process.on('SIGINT', () => {
  console.log('\nСервер остановлен. Комнаты закрыты, аккаунты сохранены.');
  for (const client of clients.values()) {
    try { client.socket.destroy(); } catch {}
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 800).unref();
});

