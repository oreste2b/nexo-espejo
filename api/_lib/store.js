// Storage for the agents API: Upstash Redis over REST (Vercel Marketplace), no dependencies.
// Falls back to an in-memory store when NEXO_MEMORY_STORE=1 (local tests only).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const mem = { h: new Map(), l: new Map(), s: new Map() };
function memCmd([op, k, ...a]) {
  const H = () => (mem.h.get(k) || mem.h.set(k, new Map()).get(k));
  const L = () => (mem.l.get(k) || mem.l.set(k, []).get(k));
  const S = () => (mem.s.get(k) || mem.s.set(k, new Set()).get(k));
  switch (op) {
    case 'HSET': H().set(a[0], a[1]); return 1;
    case 'HGET': return H().get(a[0]) ?? null;
    case 'HDEL': return H().delete(a[0]) ? 1 : 0;
    case 'HVALS': return [...H().values()];
    case 'LPUSH': L().unshift(a[0]); return L().length;
    case 'LTRIM': mem.l.set(k, L().slice(+a[0], +a[1] + 1)); return 'OK';
    case 'LRANGE': return L().slice(+a[0], +a[1] + 1);
    case 'SADD': S().add(a[0]); return 1;
    case 'SISMEMBER': return S().has(a[0]) ? 1 : 0;
    case 'INCR': { const v = (+(H().get('_') || 0)) + 1; H().set('_', String(v)); return v; }
    case 'EXPIRE': return 1;
    default: throw new Error('op ' + op);
  }
}

const ready = () => !!(URL_ && TOKEN) || process.env.NEXO_MEMORY_STORE === '1';

async function cmd(...args) {
  if (!URL_ || !TOKEN) {
    if (process.env.NEXO_MEMORY_STORE === '1') return memCmd(args);
    const e = new Error('Almacén no configurado: conecta Upstash Redis al proyecto en Vercel.'); e.status = 503; throw e;
  }
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json();
  if (j.error) throw new Error('Redis: ' + j.error);
  return j.result;
}

const K = (n) => 'nexo:' + n;
const parse = (v) => (v == null ? null : JSON.parse(v));
module.exports = {
  ready,
  cmd,
  async get(col, id) { return parse(await cmd('HGET', K(col), id)); },
  async put(col, obj) { await cmd('HSET', K(col), obj.id, JSON.stringify(obj)); return obj; },
  async del(col, id) { return cmd('HDEL', K(col), id); },
  async all(col) { return ((await cmd('HVALS', K(col))) || []).map(parse); },
  async log(entry) { await cmd('LPUSH', K('activity'), JSON.stringify(entry)); await cmd('LTRIM', K('activity'), 0, 1999); },
  async activity(n) { return ((await cmd('LRANGE', K('activity'), 0, n - 1)) || []).map(parse); },
  async revoked(hash) { return (await cmd('SISMEMBER', K('revoked'), hash)) === 1; },
  async revoke(hash) { return cmd('SADD', K('revoked'), hash); },
  async hit(key, windowSec) { const k = K('rl:' + key); const n = await cmd('INCR', k); if (n === 1) await cmd('EXPIRE', k, windowSec); return n; },
};
