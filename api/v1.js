// Nexo agents API (v1). Routed from /v1/* by vercel.json. All answers are JSON.
const crypto = require('crypto');
const store = require('./_lib/store');
const { SCOPES, ROLES, AGENTS, sha, newKey, identify } = require('./_lib/auth');

const STATUS = ['Por hacer', 'En curso', 'En espera', 'Hecho'];
const PRIORITY = ['Alta', 'Media', 'Baja'];
const AREA = ['Redes', 'Negocio', 'Personal'];
const ASSIGNEE = ['barret', 'claude', 'muse', 'charm'];
const MSG_STATUS = ['nuevo', 'leido', 'hecho'];
const APPROVAL_TYPES = ['enviar_mensaje', 'gastar', 'publicar', 'prometer_precio', 'otro'];
const RECIPIENTS = [...ASSIGNEE, 'todos'];

class E extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const now = () => new Date().toISOString();
const id = (p) => p + '_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
const need = (who, s) => { if (!who.scopes.includes(s)) throw new E(403, `Tu clave (${who.agent}) no tiene permiso «${s}».`); };
const str = (v, name, max, req) => {
  if (v == null || v === '') { if (req) throw new E(400, `Falta «${name}».`); return undefined; }
  if (typeof v !== 'string') throw new E(400, `«${name}» debe ser texto.`);
  v = v.trim(); if (v.length > max) throw new E(400, `«${name}» admite como máximo ${max} caracteres.`);
  return v;
};
const oneOf = (v, name, list, req) => {
  if (v == null || v === '') { if (req) throw new E(400, `Falta «${name}».`); return undefined; }
  const hit = list.find((x) => x.toLowerCase() === String(v).toLowerCase());
  if (!hit) throw new E(400, `«${name}» debe ser uno de: ${list.join(', ')}.`); return hit;
};
const date = (v, name) => { if (v == null || v === '') return v === '' ? null : undefined; if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new E(400, `«${name}» usa AAAA-MM-DD.`); return v; };
const num = (v, name) => { if (v == null || v === '') return undefined; const n = Number(v); if (!isFinite(n) || n < 0 || n > 10000) throw new E(400, `«${name}» debe ser un número.`); return n; };

async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch { throw new E(400, 'El cuerpo debe ser JSON.'); } }
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 32768) throw new E(413, 'Cuerpo demasiado grande.'); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new E(400, 'El cuerpo debe ser JSON.'); }
}

async function act(who, action, target, summary) {
  await store.log({ at: now(), by: who.agent, action, target, summary: String(summary || '').slice(0, 200) });
}

function taskFields(b, creating) {
  const t = {
    title: str(b.title, 'title', 200, creating),
    status: oneOf(b.status, 'status', STATUS),
    priority: oneOf(b.priority, 'priority', PRIORITY),
    area: oneOf(b.area, 'area', AREA),
    project: str(b.project, 'project', 80),
    due: date(b.due, 'due'),
    assignee: oneOf(b.assignee, 'assignee', ASSIGNEE),
    est: num(b.est, 'est'),
    spent: num(b.spent, 'spent'),
  };
  Object.keys(t).forEach((k) => t[k] === undefined && delete t[k]);
  return t;
}

async function getTask(tid) { const t = await store.get('tasks', tid); if (!t) throw new E(404, 'No existe la tarea ' + tid + '.'); return t; }

async function addNote(who, t, text) {
  t.notes = t.notes || [];
  t.notes.push({ at: now(), by: who.agent, text });
  if (t.notes.length > 100) t.notes = t.notes.slice(-100);
}

async function createMessage(who, b, from) {
  const m = {
    id: id('m'), at: now(), from: from || who.agent,
    to: oneOf(b.to, 'to', RECIPIENTS, true),
    text: str(b.text, 'text', 500, true),
    task: str(b.task, 'task', 40),
    kind: oneOf(b.kind, 'kind', ['info', 'revisar', 'pregunta', 'bloqueo', 'hecho']) || 'info',
    status: 'nuevo',
  };
  if (m.task) await getTask(m.task);
  Object.keys(m).forEach((k) => m[k] === undefined && delete m[k]);
  await store.put('messages', m);
  return m;
}

const sortTasks = (a, b) => (a.status === 'Hecho') - (b.status === 'Hecho') || String(a.due || '9999').localeCompare(String(b.due || '9999')) || PRIORITY.indexOf(a.priority) - PRIORITY.indexOf(b.priority);
const byAtDesc = (a, b) => String(b.at || b.updatedAt).localeCompare(String(a.at || a.updatedAt));

async function route(req, url, who) {
  const m = req.method;
  const p = (url.searchParams.get('r') ?? url.pathname.replace(/^\/(api\/)?v1\/?/, '')).replace(/^\/+|\/+$/g, '');
  const seg = p.split('/').filter(Boolean);
  const q = (k) => url.searchParams.get(k);
  const [a, b, c] = seg;

  if (!a) return { name: 'Nexo API', version: 1, docs: '/v1/docs', you: who.agent };
  if (a === 'me') return { agent: who.agent, scopes: who.scopes, key: who.prefix };

  // ---- 1. Structured read
  if (a === 'data.json' && m === 'GET') {
    need(who, 'read');
    const [tasks, messages, approvals, activity] = await Promise.all([store.all('tasks'), store.all('messages'), store.all('approvals'), store.activity(50)]);
    tasks.sort(sortTasks);
    const today = new Date().toISOString().slice(0, 10);
    const open = tasks.filter((t) => t.status !== 'Hecho');
    const projects = {};
    for (const t of tasks) { const k = t.project || 'Sin proyecto'; const pr = projects[k] || (projects[k] = { name: k, open: 0, done: 0, lastUpdate: null }); t.status === 'Hecho' ? pr.done++ : pr.open++; if (!pr.lastUpdate || t.updatedAt > pr.lastUpdate) pr.lastUpdate = t.updatedAt; }
    const last = [tasks.map((t) => t.updatedAt), messages.map((x) => x.at), approvals.map((x) => x.decidedAt || x.at), activity.map((x) => x.at)].flat().filter(Boolean).sort().pop() || null;
    return {
      updated: last, generatedAt: now(), timezone: 'Europe/Copenhagen',
      legend: { status: STATUS, priority: PRIORITY, area: AREA, assignee: ASSIGNEE },
      counts: { open: open.length, overdue: open.filter((t) => t.due && t.due < today).length, done: tasks.length - open.length, messagesNew: messages.filter((x) => x.status === 'nuevo').length, approvalsPending: approvals.filter((x) => x.status === 'pendiente').length },
      projects: Object.values(projects),
      tasks,
      messages: messages.sort(byAtDesc).slice(0, 100),
      approvals: approvals.sort(byAtDesc).slice(0, 100),
      activity,
    };
  }

  // ---- 2. Tasks
  if (a === 'tasks') {
    if (!b && m === 'GET') {
      need(who, 'read');
      let t = await store.all('tasks');
      if (q('status')) t = t.filter((x) => x.status.toLowerCase() === q('status').toLowerCase());
      if (q('assignee')) t = t.filter((x) => x.assignee === q('assignee').toLowerCase());
      if (q('project')) t = t.filter((x) => (x.project || '').toLowerCase() === q('project').toLowerCase());
      if (q('open') === '1') t = t.filter((x) => x.status !== 'Hecho');
      return { tasks: t.sort(sortTasks) };
    }
    if (!b && m === 'POST') {
      need(who, 'tasks:write');
      const f = taskFields(await body(req), true);
      const t = { id: id('t'), status: 'Por hacer', priority: 'Media', ...f, createdAt: now(), createdBy: who.agent, updatedAt: now(), updatedBy: who.agent, notes: [] };
      if (t.status === 'Hecho') t.doneAt = now().slice(0, 10);
      await store.put('tasks', t); await act(who, 'tarea.crear', t.id, t.title);
      return [201, { task: t }];
    }
    if (b && !c && m === 'GET') { need(who, 'read'); return { task: await getTask(b) }; }
    if (b && !c && m === 'PATCH') {
      need(who, 'tasks:write');
      const bd = await body(req); const t = await getTask(b); const f = taskFields(bd, false);
      if (bd.due === null || bd.due === '') f.due = null;
      const changed = Object.keys(f).filter((k) => t[k] !== f[k]);
      Object.assign(t, f); if (t.due === null) delete t.due;
      if (f.status === 'Hecho' && !t.doneAt) t.doneAt = now().slice(0, 10);
      if (f.status && f.status !== 'Hecho') delete t.doneAt;
      const note = str(bd.note, 'note', 1000); if (note) await addNote(who, t, note);
      t.updatedAt = now(); t.updatedBy = who.agent;
      await store.put('tasks', t); await act(who, 'tarea.cambiar', t.id, `${t.title}: ${changed.map((k) => k + '=' + t[k]).join(', ') || 'nota'}`);
      return { task: t };
    }
    if (b && c === 'notes' && m === 'POST') {
      need(who, 'tasks:write');
      const t = await getTask(b); const text = str((await body(req)).text, 'text', 1000, true);
      await addNote(who, t, text); t.updatedAt = now(); t.updatedBy = who.agent;
      await store.put('tasks', t); await act(who, 'tarea.nota', t.id, text);
      return [201, { task: t }];
    }
    if (b && c === 'close' && m === 'POST') {
      need(who, 'tasks:write');
      const t = await getTask(b); const bd = await body(req);
      t.status = 'Hecho'; t.doneAt = now().slice(0, 10);
      const spent = num(bd.spent, 'spent'); if (spent !== undefined) t.spent = spent;
      const note = str(bd.note, 'note', 1000); if (note) await addNote(who, t, note);
      t.updatedAt = now(); t.updatedBy = who.agent;
      await store.put('tasks', t); await act(who, 'tarea.cerrar', t.id, t.title);
      return { task: t };
    }
  }

  // ---- 3. Mailbox between agents
  if (a === 'messages') {
    if (!b && m === 'GET') {
      need(who, 'read');
      let x = await store.all('messages');
      if (q('to')) x = x.filter((y) => y.to === q('to').toLowerCase() || (q('to') !== 'todos' && y.to === 'todos'));
      if (q('from')) x = x.filter((y) => y.from === q('from').toLowerCase());
      if (q('status')) x = x.filter((y) => y.status === q('status').toLowerCase());
      if (q('task')) x = x.filter((y) => y.task === q('task'));
      return { messages: x.sort(byAtDesc).slice(0, +q('limit') || 100) };
    }
    if (!b && m === 'POST') {
      need(who, 'messages:write');
      const msg = await createMessage(who, await body(req));
      await act(who, 'mensaje.dejar', msg.id, `→ ${msg.to}: ${msg.text}`);
      return [201, { message: msg }];
    }
    if (b && !c && m === 'PATCH') {
      need(who, 'messages:write');
      const msg = await store.get('messages', b); if (!msg) throw new E(404, 'No existe el mensaje.');
      msg.status = oneOf((await body(req)).status, 'status', MSG_STATUS, true); msg.statusBy = who.agent; msg.statusAt = now();
      await store.put('messages', msg); await act(who, 'mensaje.estado', msg.id, msg.status);
      return { message: msg };
    }
  }

  // ---- 4. Approvals queue
  if (a === 'approvals') {
    if (!b && m === 'GET') {
      need(who, 'read');
      let x = await store.all('approvals');
      if (q('status')) x = x.filter((y) => y.status === q('status').toLowerCase());
      return { approvals: x.sort(byAtDesc).slice(0, +q('limit') || 100) };
    }
    if (!b && m === 'POST') {
      need(who, 'approvals:request');
      const bd = await body(req);
      const ap = {
        id: id('a'), at: now(), by: who.agent,
        type: oneOf(bd.type, 'type', APPROVAL_TYPES, true),
        text: str(bd.text, 'text', 2000, true),
        why: str(bd.why, 'why', 500),
        amount: num(bd.amount, 'amount'), currency: str(bd.currency, 'currency', 8),
        task: str(bd.task, 'task', 40), status: 'pendiente',
      };
      if (ap.task) await getTask(ap.task);
      Object.keys(ap).forEach((k) => ap[k] === undefined && delete ap[k]);
      await store.put('approvals', ap); await act(who, 'aprobacion.pedir', ap.id, `${ap.type}: ${ap.text}`);
      return [201, { approval: ap }];
    }
    if (b && !c && m === 'GET') { need(who, 'read'); const ap = await store.get('approvals', b); if (!ap) throw new E(404, 'No existe.'); return { approval: ap }; }
    if (b && c === 'decide' && m === 'POST') {
      need(who, 'approvals:decide');
      const ap = await store.get('approvals', b); if (!ap) throw new E(404, 'No existe la aprobación.');
      if (ap.status !== 'pendiente') throw new E(409, 'Ya está decidida: ' + ap.status + '.');
      const bd = await body(req);
      const d = oneOf(bd.decision, 'decision', ['si', 'no', 'sí'], true);
      ap.status = d === 'no' ? 'rechazada' : 'aprobada'; ap.decidedAt = now(); ap.decidedBy = who.agent;
      const cm = str(bd.comment, 'comment', 500); if (cm) ap.comment = cm;
      await store.put('approvals', ap); await act(who, 'aprobacion.' + (d === 'no' ? 'no' : 'si'), ap.id, ap.text);
      const msg = await createMessage(who, { to: ap.by === who.agent ? 'todos' : ap.by, text: (`${ap.status === 'aprobada' ? 'Aprobado' : 'Rechazado'}${cm ? ' (' + cm + ')' : ''}: ${ap.text}`).slice(0, 500), task: ap.task, kind: 'info' });
      return { approval: ap, message: msg };
    }
  }

  // ---- 5. Charm channel: it only knows "in" and "out"
  if (a === 'charm') {
    if (b === 'in' && m === 'POST') {
      need(who, 'charm');
      const bd = await body(req);
      const as = oneOf(bd.as, 'as', ['tarea', 'mensaje']) || 'mensaje';
      const text = str(bd.text, 'text', 500, true);
      if (as === 'tarea') {
        const t = { id: id('t'), title: text.slice(0, 200), status: 'Por hacer', priority: oneOf(bd.priority, 'priority', PRIORITY) || 'Media', area: oneOf(bd.area, 'area', AREA), due: date(bd.due, 'due'), source: 'charm', createdAt: now(), createdBy: who.agent, updatedAt: now(), updatedBy: who.agent, notes: text.length > 200 ? [{ at: now(), by: who.agent, text }] : [] };
        Object.keys(t).forEach((k) => t[k] === undefined && delete t[k]);
        await store.put('tasks', t); await act(who, 'charm.tarea', t.id, t.title);
        return [201, { task: t }];
      }
      const msg = await createMessage(who, { to: oneOf(bd.to, 'to', RECIPIENTS) || 'todos', text, task: bd.task, kind: bd.kind }, 'charm');
      await act(who, 'charm.entra', msg.id, text);
      return [201, { message: msg }];
    }
    if (b === 'in' && m === 'GET') { need(who, 'read'); return { messages: (await store.all('messages')).filter((x) => x.from === 'charm').sort(byAtDesc).slice(0, 100) }; }
    if (b === 'out' && !c && m === 'GET') {
      need(who, 'charm');
      let x = (await store.all('messages')).filter((y) => y.to === 'charm');
      if (q('all') !== '1') x = x.filter((y) => y.status === 'nuevo');
      return { messages: x.sort(byAtDesc).map(({ id, at, from, text, task, status }) => ({ id, at, from, text, task, status })) };
    }
    if (b === 'out' && !c && m === 'POST') {
      need(who, 'messages:write');
      const bd = await body(req);
      const msg = await createMessage(who, { to: 'charm', text: bd.text, task: bd.task, kind: bd.kind });
      await act(who, 'charm.sale', msg.id, msg.text);
      return [201, { message: msg }];
    }
    if (b === 'out' && c && seg[3] === 'ack' && m === 'POST') {
      need(who, 'charm');
      const msg = await store.get('messages', c); if (!msg || msg.to !== 'charm') throw new E(404, 'No existe.');
      msg.status = 'leido'; msg.statusBy = who.agent; msg.statusAt = now();
      await store.put('messages', msg); await act(who, 'charm.entregado', msg.id, '');
      return { message: msg };
    }
  }

  // ---- 6. Activity log
  if (a === 'activity' && m === 'GET') {
    need(who, 'read');
    let x = await store.activity(Math.min(+q('limit') || 100, 2000));
    if (q('by')) x = x.filter((y) => y.by === q('by').toLowerCase());
    return { activity: x };
  }

  // ---- 7. Keys per agent (owner only)
  if (a === 'keys') {
    need(who, 'admin');
    if (!b && m === 'GET') {
      const seed = require('./_keys.json');
      const rows = [...seed.map((s) => ({ ...s, source: 'repo' })), ...(await store.all('keys')).map((s) => ({ ...s, source: 'api' }))];
      const out = [];
      for (const r of rows) out.push({ key: r.hash.slice(0, 8), agent: r.agent, scopes: r.scopes || ROLES[r.agent], label: r.label, createdAt: r.createdAt, source: r.source, revoked: await store.revoked(r.hash) });
      return { keys: out, scopes: SCOPES };
    }
    if (!b && m === 'POST') {
      const bd = await body(req);
      const agent = oneOf(bd.agent, 'agent', AGENTS, true);
      let scopes = ROLES[agent];
      if (Array.isArray(bd.scopes)) { scopes = bd.scopes.filter((s) => ROLES[agent].includes(s)); if (!scopes.length) throw new E(400, 'Ningún permiso válido para ese agente.'); }
      const label = str(bd.label, 'label', 60);
      const revoked = [];
      if (bd.rotate) {
        const seed = require('./_keys.json');
        for (const r of [...seed, ...(await store.all('keys'))]) if (r.agent === agent && !(await store.revoked(r.hash)) && r.hash !== who.hash) { await store.revoke(r.hash); revoked.push(r.hash.slice(0, 8)); }
      }
      const key = newKey(agent); const hash = sha(key);
      await store.put('keys', { id: hash, hash, agent, scopes, label, createdAt: now() });
      await act(who, bd.rotate ? 'clave.rotar' : 'clave.crear', hash.slice(0, 8), `${agent} (${scopes.join(' ')})`);
      return [201, { key, agent, scopes, note: 'Guárdala ahora: no se vuelve a mostrar.', revoked }];
    }
    if (b && m === 'DELETE') {
      const seed = require('./_keys.json');
      const all = [...seed, ...(await store.all('keys'))].filter((r) => r.hash.startsWith(b));
      if (all.length !== 1) throw new E(404, 'Clave no encontrada (usa los 8 primeros caracteres).');
      await store.revoke(all[0].hash); await act(who, 'clave.revocar', b, all[0].agent);
      return { revoked: b };
    }
  }

  throw new E(404, `No existe ${m} /v1/${p}. Mira /v1/docs.`);
}

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-Nexo-Key, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  const send = (s, o) => { res.statusCode = s; res.end(JSON.stringify(o, null, 1)); };
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  const r = url.searchParams.get('r') ?? url.pathname.replace(/^\/(api\/)?v1\/?/, '');
  if (r.replace(/\/+$/, '') === 'docs') { res.setHeader('Content-Type', 'text/markdown; charset=utf-8'); res.statusCode = 200; return res.end(require('./_docs.js')); }
  try {
    const who = await identify(req, url);
    if (!who) return send(401, { error: 'Falta una clave válida en la cabecera Authorization: Bearer <clave>.' });
    if (who.error) return send(401, { error: who.error });
    if (store.ready() && req.method !== 'GET' && (await store.hit(who.prefix, 60)) > 120) return send(429, { error: 'Demasiadas escrituras; espera un minuto.' });
    const out = await route(req, url, who);
    return Array.isArray(out) ? send(out[0], out[1]) : send(200, out);
  } catch (e) {
    return send(e.status || 500, { error: e.status ? e.message : 'Error interno.' });
  }
};
