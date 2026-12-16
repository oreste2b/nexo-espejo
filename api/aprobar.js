// Mobile approvals page (Pastel Bento). The owner key is typed once and kept only in this browser.
const PAGE = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#FAF7F2">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Aprobar">
<title>Nexo · Aprobar</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&family=Outfit:wght@600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#FAF7F2;--panel:#F2ECE4;--ink:#111;--mute:#6E6D7A;--rose:#F5C6C2;--mint:#D9F5D8;--lav:#EBD9FC;--sun:#FDF2D6;--sky:#D6E8FB}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 "Plus Jakarta Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:560px;margin:0 auto;padding:max(18px,env(safe-area-inset-top)) 16px 40px}
header{display:flex;align-items:center;justify-content:space-between;margin:6px 0 18px}
h1{font:700 34px/1 Outfit,sans-serif;letter-spacing:-.03em;margin:0}
.pill{border:0;border-radius:999px;padding:10px 16px;font:700 14px "Plus Jakarta Sans",sans-serif;background:var(--ink);color:#fff;cursor:pointer;transition:transform .15s}
.pill:active{transform:scale(.96)}.pill.ghost{background:var(--panel);color:var(--ink)}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}
.stat{border-radius:28px;padding:16px 18px;font-weight:600}.stat b{display:block;font:700 36px/1 Outfit,sans-serif}
.stat:first-child{transform:rotate(-2deg)}
h2{font:700 20px Outfit,sans-serif;margin:22px 0 10px}
.card{border-radius:28px;padding:18px;margin-bottom:12px;animation:in .35s cubic-bezier(.2,.8,.2,1) both}
@keyframes in{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
.card.out{animation:out .3s ease forwards}@keyframes out{to{opacity:0;transform:translateX(40px) scale(.95)}}
.tag{display:inline-block;background:rgba(17,17,17,.08);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em}
.meta{color:#3D3C46;font-size:13px;margin:8px 0}
blockquote{margin:10px 0;background:rgba(255,255,255,.65);border-radius:20px;padding:14px;font-size:16px;white-space:pre-wrap;word-break:break-word}
.row{display:flex;gap:8px;margin-top:12px}.row .pill{flex:1;padding:14px}
.yes{background:var(--ink)}.no{background:#fff;color:var(--ink)}
input,textarea{width:100%;border:0;border-radius:18px;background:#fff;padding:12px 14px;font:16px "Plus Jakarta Sans",sans-serif;outline:0}
textarea{min-height:44px;margin-top:8px;resize:vertical}
.empty{background:var(--panel);border-radius:28px;padding:24px;text-align:center;color:var(--mute)}
.msg{background:var(--panel);border-radius:24px;padding:12px 16px;margin-bottom:8px;font-size:14px}.msg b{text-transform:capitalize}
.lock{background:var(--panel);border-radius:32px;padding:26px;margin-top:20vh}.lock p{color:var(--mute)}
.err{color:#B23A0B;font-weight:700}
</style></head><body><main id="app"></main>
<script>
const C={enviar_mensaje:'var(--sky)',gastar:'var(--rose)',publicar:'var(--lav)',prometer_precio:'var(--sun)',otro:'var(--mint)'};
const L={enviar_mensaje:'Enviar mensaje',gastar:'Gastar',publicar:'Publicar',prometer_precio:'Prometer precio',otro:'Otro'};
const app=document.getElementById('app');let KEY=localStorage.getItem('nexoKey')||'';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const when=s=>s?new Date(s).toLocaleString('es-ES',{timeZone:'Europe/Copenhagen',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
async function api(p,o={}){const r=await fetch('/v1/'+p,{...o,headers:{Authorization:'Bearer '+KEY,'Content-Type':'application/json'}});const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error),{status:r.status});return j}
function lock(msg){app.innerHTML='<div class="lock"><h1>Aprobar 🔒</h1><p>Pega tu clave de Barret una sola vez. Se guarda solo en este iPhone.</p><form id="f"><input id="k" autocomplete="off" placeholder="nx_barret_…"><div class="row"><button class="pill">Entrar</button></div></form>'+(msg?'<p class="err">'+esc(msg)+'</p>':'')+'</div>';
document.getElementById('f').onsubmit=e=>{e.preventDefault();KEY=document.getElementById('k').value.trim();localStorage.setItem('nexoKey',KEY);load()}}
async function load(){if(!KEY)return lock();
try{const me=await api('me');if(!me.scopes.includes('approvals:decide'))return lock('Esa clave no puede aprobar.');
const [a,m]=await Promise.all([api('approvals?status=pendiente'),api('messages?to=barret&status=nuevo')]);render(a.approvals,m.messages)}
catch(e){if(e.status===401){localStorage.removeItem('nexoKey');KEY='';return lock(e.message)}app.innerHTML='<p class="err">'+esc(e.message)+'</p>'}}
function render(A,M){app.innerHTML='<header><h1>Aprobar</h1><button class="pill ghost" id="r">Actualizar</button></header>'+
'<div class="stats"><div class="stat" style="background:var(--rose)"><b>'+A.length+'</b>pendientes</div><div class="stat" style="background:var(--mint)"><b>'+M.length+'</b>mensajes nuevos</div></div>'+
(A.length?A.map(x=>'<div class="card" id="'+x.id+'" style="background:'+(C[x.type]||'var(--mint)')+'"><span class="tag">'+L[x.type]+'</span>'+
'<div class="meta">Pide <b>'+esc(x.by)+'</b> · '+when(x.at)+(x.amount!=null?' · '+esc(x.amount)+' '+esc(x.currency||''):'')+'</div>'+
'<blockquote>'+esc(x.text)+'</blockquote>'+(x.why?'<div class="meta">'+esc(x.why)+'</div>':'')+
'<textarea rows="1" placeholder="Comentario (opcional)"></textarea><div class="row"><button class="pill no" data-d="no">No</button><button class="pill yes" data-d="si">Sí, aprobar</button></div></div>').join('')
:'<div class="empty">Nada que aprobar ahora mismo ✨</div>')+
(M.length?'<h2>Para ti</h2>'+M.map(x=>'<div class="msg"><b>'+esc(x.from)+'</b> · '+when(x.at)+'<br>'+esc(x.text)+'</div>').join(''):'');
document.getElementById('r').onclick=load;
app.querySelectorAll('.card button').forEach(b=>b.onclick=async()=>{const card=b.closest('.card');card.querySelectorAll('button').forEach(x=>x.disabled=true);
try{await api('approvals/'+card.id+'/decide',{method:'POST',body:JSON.stringify({decision:b.dataset.d,comment:card.querySelector('textarea').value})});card.classList.add('out');setTimeout(load,320)}
catch(e){alert(e.message);card.querySelectorAll('button').forEach(x=>x.disabled=false)}})}
load();
</script></body></html>`;
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'");
  res.end(PAGE);
};
