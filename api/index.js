// Nexo mirror: serves the sealed data only to whoever gives the access code.
const crypto = require('crypto');
const sealed = require('./_data.json');
const cache = new Map();
function open(code) {
  code = String(code || '').trim().toUpperCase();
  if (!code || code.length > 64) return null;
  if (cache.has(code)) return cache.get(code);
  try {
    const key = crypto.pbkdf2Sync(code, Buffer.from(sealed.salt, 'base64'), sealed.iter, 32, 'sha256');
    const ct = Buffer.from(sealed.ct, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(sealed.iv, 'base64'));
    d.setAuthTag(ct.subarray(ct.length - 16));
    const out = JSON.parse(Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]).toString('utf8'));
    cache.clear(); cache.set(code, out);
    return out;
  } catch { return null; }
}
const LOCK = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Nexo · acceso restringido</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#CDEFDF;font:15px/1.5 system-ui,sans-serif;color:#141414}main{background:#FAF7F2;border-radius:32px;padding:32px;max-width:380px;width:calc(100% - 32px)}h1{margin:0 0 6px;font-size:30px;letter-spacing:-.02em}p{color:#6E6D7A;margin:0 0 18px}form{display:flex;gap:8px;background:#fff;border-radius:999px;padding:5px}input{flex:1;border:0;outline:0;padding:0 14px;font-size:16px;min-height:42px;background:none;text-transform:uppercase}button{border:0;border-radius:999px;background:#111;color:#fff;font-weight:700;padding:0 18px}</style></head><body><main><h1>Nexo 🔒</h1><p>Espejo privado. Escribe el código de acceso.</p><form method="get" action="/"><input name="k" autocomplete="off" aria-label="Código de acceso" placeholder="XXXXX-XXXXX-…"><button>Entrar</button></form></main></body></html>`;
module.exports = (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = (url.searchParams.get('p') || url.pathname).replace(/^\/+/, '');
  // With an agent key in the header, /data.json is the live structured data from the agents API.
  if (/^data\.json$/.test(p) && (req.headers['authorization'] || req.headers['x-nexo-key'] || url.searchParams.get('key'))) { req.url = '/api/v1?r=data.json' + (url.searchParams.get('key') ? '&key=' + encodeURIComponent(url.searchParams.get('key')) : ''); return require('./v1')(req, res); }
  let code = url.searchParams.get('k') || url.searchParams.get('code') || req.headers['x-nexo-code'];
  const parts = p.split('/').filter(Boolean);
  if (!code && parts[0] && /^[A-Z0-9]{5}(-[A-Z0-9]{5}){3}$/i.test(parts[0])) code = parts.shift();
  const file = parts[0] || 'index.html';
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'private, no-store');
  const data = open(code);
  if (!data) { res.statusCode = code ? 403 : 401; res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(LOCK); }
  const body = data[file] ?? data['index.html'];
  const type = file === 'data.json' ? 'application/json' : file === 'llms.txt' ? 'text/plain' : 'text/html';
  res.setHeader('Content-Type', type + '; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(file === 'data.json' || file === 'llms.txt' ? body : body.split('href="/data.json"').join('href="/data.json?k=' + encodeURIComponent(String(code).trim().toUpperCase()) + '"'));
};
