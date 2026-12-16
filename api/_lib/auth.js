// Per-agent keys. Only SHA-256 hashes are stored (repo file for the first keys, Redis for rotated ones).
const crypto = require('crypto');
const store = require('./store');
const seed = require('../_keys.json');

const SCOPES = {
  read: 'Leer tareas, mensajes, aprobaciones y actividad',
  'tasks:write': 'Crear y cambiar tareas, añadir notas, cerrar tareas',
  'messages:write': 'Dejar mensajes en el buzón y marcarlos',
  'approvals:request': 'Pedir aprobación a Barret',
  'approvals:decide': 'Aprobar o rechazar (solo Barret)',
  charm: 'Usar el canal del Charm',
  admin: 'Crear, rotar y revocar claves',
};
const ROLES = {
  barret: Object.keys(SCOPES),
  claude: ['read', 'tasks:write', 'messages:write', 'approvals:request', 'charm'],
  muse: ['read', 'messages:write', 'approvals:request'],
  charm: ['charm'],
};
const AGENTS = Object.keys(ROLES);

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newKey = (agent) => 'nx_' + agent + '_' + crypto.randomBytes(24).toString('base64url');

async function identify(req, url) {
  let key = '';
  const h = req.headers['authorization'] || '';
  if (/^Bearer\s+/i.test(h)) key = h.replace(/^Bearer\s+/i, '').trim();
  else if (req.headers['x-nexo-key']) key = String(req.headers['x-nexo-key']).trim();
  let viaQuery = false;
  if (!key && url.searchParams.get('key')) { key = url.searchParams.get('key').trim(); viaQuery = true; }
  if (!key || key.length > 200) return null;
  const hash = sha(key);
  let rec = seed.find((s) => s.hash === hash);
  if (!rec && store.ready()) rec = await store.get('keys', hash);
  if (!rec) return null;
  if (store.ready() && (await store.revoked(hash))) return null;
  const scopes = rec.scopes || ROLES[rec.agent] || [];
  // A key in the URL leaks into histories and screenshots: allow it only for read-only GETs.
  if (viaQuery && (req.method !== 'GET' || scopes.some((s) => s !== 'read'))) return { error: 'Esta clave solo se acepta en la cabecera Authorization.' };
  return { agent: rec.agent, scopes, hash, prefix: hash.slice(0, 8), viaQuery };
}

module.exports = { SCOPES, ROLES, AGENTS, sha, newKey, identify };
