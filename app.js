import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, BUCKET } from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------------------------------------------------------------------------
// Catálogos
// ---------------------------------------------------------------------------
const CATEGORIES = {
  banco:     { label: 'Banco / tarjeta',        emoji: '🏦', color: '#ff4d6d' },
  paquete:   { label: 'Paquetería',             emoji: '📦', color: '#ffb703' },
  familiar:  { label: '"Hola mamá" / familiar', emoji: '👪', color: '#fb8500' },
  premio:    { label: 'Premio / sorteo',        emoji: '🎁', color: '#c77dff' },
  trabajo:   { label: 'Trabajo falso',          emoji: '💼', color: '#4cc9f0' },
  inversion: { label: 'Inversión / cripto',     emoji: '📈', color: '#06d6a0' },
  gobierno:  { label: 'Gobierno / multas',      emoji: '🏛️', color: '#4895ef' },
  romance:   { label: 'Romance',                emoji: '💔', color: '#f72585' },
  soporte:   { label: 'Soporte / cuentas',      emoji: '🛠️', color: '#90be6d' },
  otro:      { label: 'Otro',                   emoji: '❓', color: '#adb5bd' },
};
const CHANNELS = {
  sms: '💬 SMS', whatsapp: '🟢 WhatsApp', email: '✉️ Correo',
  llamada: '📞 Llamada', redes: '📱 Redes sociales', web: '🌐 Web',
};
const COUNTRIES = ['AR','BO','BR','CL','CO','CR','CU','DO','EC','SV','ES','US','GT','HN','MX','NI','PA','PY','PE','PR','UY','VE',
  'CA','GB','FR','DE','IT','PT','NL','IN','PH','ID','NG','KE','ZA','AU','JP','KR','CN','MA','TR','AE'];

const regionNames = new Intl.DisplayNames(['es'], { type: 'region' });
const countryName = (c) => { try { return regionNames.of(c); } catch { return c; } };
const validCountry = (c) => /^[A-Z]{2}$/.test(c || '');
const flag = (c) => validCountry(c)
  ? `<img class="flag" src="https://flagcdn.com/w40/${c.toLowerCase()}.png" alt="${c}" title="${esc(countryName(c))}" loading="lazy">`
  : '';

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const digits = (s) => String(s ?? '').replace(/\D/g, '');
const fmt = (n) => new Intl.NumberFormat('es').format(n);
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
function ago(t) {
  const s = (new Date(t) - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 45) return 'ahora mismo';
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}
const imgUrl = (path) => sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
const cat = (r) => CATEGORIES[r.category] || CATEGORIES.otro;
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function detectCountry() {
  for (const l of navigator.languages || [navigator.language]) {
    const m = /-([a-z]{2})$/i.exec(l || '');
    if (m && COUNTRIES.includes(m[1].toUpperCase())) return m[1].toUpperCase();
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const map = {
    Mexico: 'MX', Monterrey: 'MX', Cancun: 'MX', Tijuana: 'MX', Bogota: 'CO', Lima: 'PE', Santiago: 'CL', Caracas: 'VE',
    Guayaquil: 'EC', Madrid: 'ES', Canary: 'ES', Argentina: 'AR', Montevideo: 'UY', Asuncion: 'PY', La_Paz: 'BO',
    Costa_Rica: 'CR', Panama: 'PA', Guatemala: 'GT', El_Salvador: 'SV', Tegucigalpa: 'HN', Managua: 'NI',
    Santo_Domingo: 'DO', Havana: 'CU', Puerto_Rico: 'PR', Sao_Paulo: 'BR', Lisbon: 'PT', London: 'GB', Paris: 'FR',
    Berlin: 'DE', Rome: 'IT', Amsterdam: 'NL', New_York: 'US', Chicago: 'US', Los_Angeles: 'US', Denver: 'US',
    Toronto: 'CA', Vancouver: 'CA', Kolkata: 'IN', Manila: 'PH', Jakarta: 'ID', Lagos: 'NG', Nairobi: 'KE',
    Johannesburg: 'ZA', Sydney: 'AU', Tokyo: 'JP', Seoul: 'KR', Shanghai: 'CN', Casablanca: 'MA', Istanbul: 'TR', Dubai: 'AE',
  };
  for (const k in map) if (tz.includes(k)) return map[k];
  return 'MX';
}

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------
const state = { reports: new Map(), sort: 'recent', cat: null, country: null, q: '' };
const cards = new Map();           // id -> elemento de tarjeta (para no recrear imágenes)
const mine = new Set();            // reportes publicados desde este navegador
const voted = new Set(JSON.parse(localStorage.getItem('np_voted') || '[]'));
const flagged = new Set(JSON.parse(localStorage.getItem('np_flagged') || '[]'));
const HIDE_AT = 3; // marcas necesarias para ocultar un reporte
const myCountry = detectCountry();
const clientId = localStorage.getItem('np_id') || crypto.randomUUID();
localStorage.setItem('np_id', clientId);

// ---------------------------------------------------------------------------
// Filtros y orden
// ---------------------------------------------------------------------------
function matchesQuery(r, q) {
  if (!q) return true;
  const d = digits(q);
  if (d.length >= 6 && (digits(r.sender).includes(d) || digits(r.message).includes(d))) return true;
  const n = norm(q).trim().replace(/^https?:\/\/(www\.)?/, '');
  if (!n) return true;
  return norm(r.sender).includes(n) || norm(r.message).includes(n);
}
function visibleReports() {
  const list = [...state.reports.values()].filter((r) =>
    (!state.cat || r.category === state.cat) &&
    (!state.country || r.country === state.country) &&
    matchesQuery(r, state.q));
  if (state.sort === 'top') list.sort((a, b) => b.hits - a.hits || new Date(b.created_at) - new Date(a.created_at));
  else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return list;
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function buildCard(r) {
  const c = cat(r);
  const el = document.createElement('article');
  el.className = 'card';
  el.dataset.id = r.id;
  el.style.setProperty('--cat', c.color);
  el.innerHTML = `
    <header class="card-top">
      <span class="cat">${c.emoji} ${esc(c.label)}</span>
      <span class="meta">${flag(r.country)} <span class="ago" data-t="${esc(r.created_at)}">${ago(r.created_at)}</span></span>
    </header>
    ${r.image_path ? `<button class="shot" type="button" data-open aria-label="Ver captura"><img src="${esc(imgUrl(r.image_path))}" alt="Captura de la estafa" loading="lazy"></button>` : ''}
    ${r.message ? `<p class="bubble" data-open>${esc(r.message)}</p>` : ''}
    <div class="card-info">
      <span>${CHANNELS[r.channel] || ''}</span>
      ${r.sender ? `<code class="sender">${esc(r.sender)}</code>` : ''}
    </div>
    <footer class="card-actions">
      <button class="metoo ${voted.has(r.id) ? 'on' : ''}" type="button" data-metoo title="Marca si a ti también te llegó"><span>🙋 Me llegó</span><b class="hits">${fmt(r.hits)}</b></button>
      <button class="share" type="button" data-share title="Avisar a tu familia por WhatsApp">📲 Avisar</button>
    </footer>`;
  return el;
}

function renderFeed(flashId) {
  const feed = $('#feed');
  const list = visibleReports();
  if (!list.length) {
    const filtered = state.cat || state.country || state.q;
    feed.innerHTML = `<div class="empty">
      <h3>📡 ${filtered ? 'Nada con ese filtro… todavía' : 'El radar está limpio… por ahora'}</h3>
      <p>¿Te ha llegado algún mensaje raro? Repórtalo y protege a los demás.</p>
      <button class="btn primary" type="button" data-report>🚨 Reportar una estafa</button></div>`;
    return;
  }
  const els = list.map((r) => {
    if (!cards.has(r.id)) cards.set(r.id, buildCard(r));
    return cards.get(r.id);
  });
  feed.replaceChildren(...els);
  if (flashId && cards.has(flashId)) {
    const el = cards.get(flashId);
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
}

function renderStats() {
  const all = [...state.reports.values()];
  setStat('#st-total', all.length);
  setStat('#st-hits', all.reduce((s, r) => s + r.hits, 0));
  setStat('#st-countries', new Set(all.map((r) => r.country)).size);
}
function setStat(sel, value) {
  const el = $(sel);
  const txt = fmt(value);
  if (el.textContent !== txt) {
    el.textContent = txt;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
}

function renderSide() {
  const all = [...state.reports.values()];
  // Categorías ordenadas por cuánta gente las recibió
  const byCat = {};
  for (const r of all) byCat[r.category] = (byCat[r.category] || 0) + r.hits;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  $('#cat-bars').innerHTML = cats.length
    ? cats.map(([k, n]) => {
        const c = CATEGORIES[k] || CATEGORIES.otro;
        return `<button type="button" class="cat-bar ${state.cat === k ? 'on' : ''}" data-cat="${esc(k)}" style="--c:${c.color}">
          <i class="fill" style="width:${Math.max(8, (n / max) * 100)}%"></i>
          <span>${c.emoji} ${esc(c.label)}</span><b>${fmt(n)}</b></button>`;
      }).join('')
    : '<p class="muted">Aún no hay datos.</p>';

  const byCountry = {};
  for (const r of all) byCountry[r.country] = (byCountry[r.country] || 0) + 1;
  const countries = Object.entries(byCountry).sort((a, b) => b[1] - a[1]);
  $('#country-chips').innerHTML = countries.length
    ? countries.map(([k, n]) => `<button type="button" class="chip ${state.country === k ? 'on' : ''}" data-country="${esc(k)}">${flag(k)} ${esc(countryName(k))} <b>${n}</b></button>`).join('')
    : '<p class="muted">Aún no hay datos.</p>';

  const f = [];
  if (state.cat) f.push(`<button type="button" class="chip on" data-cat="${esc(state.cat)}">${cat({ category: state.cat }).emoji} ${esc(cat({ category: state.cat }).label)} ✕</button>`);
  if (state.country) f.push(`<button type="button" class="chip on" data-country="${esc(state.country)}">${flag(state.country)} ${esc(countryName(state.country))} ✕</button>`);
  $('#active-filter').innerHTML = f.join('');
}

function renderRadar(pingId) {
  const recent = [...state.reports.values()]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 50);
  $('#blips').innerHTML = recent.map((r) => {
    const h = hash(r.id);
    const angle = (h % 360) * (Math.PI / 180);
    const radius = 10 + ((h >>> 9) % 36); // % del radar
    const x = 50 + radius * Math.cos(angle);
    const y = 50 + radius * Math.sin(angle);
    const size = Math.min(26, 9 + Math.sqrt(r.hits) * 3);
    const c = cat(r);
    return `<button type="button" class="blip ${r.id === pingId ? 'ping' : ''}" data-id="${esc(r.id)}"
      style="left:${x}%;top:${y}%;--s:${size}px;--c:${c.color}"
      title="${esc(c.label)} · ${esc(countryName(r.country))}"></button>`;
  }).join('');
  const last = recent[0];
  $('#radar-caption').innerHTML = last
    ? `Último: <b>${cat(last).emoji} ${esc(cat(last).label)}</b> en ${flag(last.country)} <b>${esc(countryName(last.country))}</b> · <span class="ago" data-t="${esc(last.created_at)}">${ago(last.created_at)}</span>`
    : 'Escaneando el mundo… sé el primero en reportar';
}

function renderSearch() {
  const box = $('#search-result');
  const q = state.q.trim();
  if (q.length < 3) { box.className = 'search-result'; box.innerHTML = ''; return; }
  const hits = [...state.reports.values()].filter((r) => matchesQuery(r, q));
  if (hits.length) {
    const people = hits.reduce((s, r) => s + r.hits, 0);
    box.className = 'search-result bad';
    box.innerHTML = `<span>⚠️ <b>¡Cuidado!</b> Aparece en <b>${hits.length}</b> reporte${hits.length > 1 ? 's' : ''}; <b>${fmt(people)}</b> persona${people > 1 ? 's lo recibieron' : ' lo recibió'}. No respondas ni pulses enlaces.</span>`;
  } else {
    box.className = 'search-result ok';
    box.innerHTML = `<span>✅ No hay reportes con eso todavía. Si te parece sospechoso, avisa a los demás.</span>
      <button type="button" class="btn small" data-report-prefill>🚨 Reportarlo</button>`;
  }
}

function renderAll(flashId) {
  renderStats();
  renderSide();
  renderRadar(flashId);
  renderFeed(flashId);
  renderSearch();
}

function updateHits(id) {
  const r = state.reports.get(id);
  if (!r) return;
  document.querySelectorAll(`[data-id="${CSS.escape(id)}"] .hits, #detail[data-id="${CSS.escape(id)}"] .hits`)
    .forEach((el) => { el.textContent = fmt(r.hits); el.parentElement.classList.remove('pop'); void el.offsetWidth; el.parentElement.classList.add('pop'); });
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
function toast(html, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = html;
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 4200);
  setTimeout(() => t.remove(), 4800);
}

// ---------------------------------------------------------------------------
// Datos + Realtime
// ---------------------------------------------------------------------------
async function load() {
  const { data, error } = await sb.from('reports').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) {
    console.error(error);
    toast(`⚠️ No se pudo cargar el radar: ${esc(error.message)}`, 'alert');
    renderAll();
    return;
  }
  data.forEach((r) => state.reports.set(r.id, r));
  renderAll();
  openFromUrl();
}

function upsertReport(r) {
  const prev = state.reports.get(r.id);
  state.reports.set(r.id, { ...prev, ...r });
  return !prev;
}

const channel = sb.channel('radar-en-vivo', { config: { presence: { key: clientId } } });
channel
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reports' }, ({ new: r }) => {
    const isNew = upsertReport(r);
    if (!isNew) return;
    renderAll(r.id);
    if (!mine.has(r.id)) {
      toast(`🚨 Nueva estafa en ${flag(r.country)} <b>${esc(countryName(r.country))}</b>: ${cat(r).emoji} ${esc(cat(r).label)}`, 'alert');
    }
  })
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'reports' }, ({ new: r }) => {
    upsertReport(r);
    updateHits(r.id);
    renderStats();
    renderSide();
    renderRadar(r.id);
    renderSearch();
    if (state.sort === 'top') renderFeed();
  })
  // Moderación: si se borra un reporte desde el dashboard, desaparece en vivo para todos
  .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'reports' }, ({ old }) => removeReport(old?.id))
  // Moderación por la comunidad: cuando un reporte llega a 3 marcas, se oculta en vivo para todos
  .on('broadcast', { event: 'hide' }, ({ payload }) => removeReport(payload?.id))
  .on('presence', { event: 'sync' }, () => {
    const ps = channel.presenceState();
    const keys = Object.keys(ps);
    $('#online').textContent = fmt(Math.max(1, keys.length));
    const countries = [...new Set(keys.flatMap((k) => ps[k].map((m) => m.country)).filter(validCountry))].slice(0, 8);
    $('#online-flags').innerHTML = countries.map(flag).join('');
  })
  .subscribe(async (status) => {
    $('#live-pill').classList.toggle('off', status !== 'SUBSCRIBED');
    if (status === 'SUBSCRIBED') await channel.track({ country: myCountry, at: Date.now() });
  });

// ---------------------------------------------------------------------------
// Acciones: "A mí también" y compartir
// ---------------------------------------------------------------------------
async function meToo(id) {
  const r = state.reports.get(id);
  if (!r) return;
  if (voted.has(id)) { toast('👍 Ya lo marcaste. ¡Gracias por avisar!'); return; }
  voted.add(id);
  localStorage.setItem('np_voted', JSON.stringify([...voted]));
  r.hits += 1;
  document.querySelectorAll(`[data-id="${CSS.escape(id)}"] .metoo, #detail[data-id="${CSS.escape(id)}"] .metoo`).forEach((b) => b.classList.add('on'));
  updateHits(id);
  renderStats();
  const { data, error } = await sb.rpc('me_too', { report_id: id });
  if (error) {
    r.hits -= 1;
    voted.delete(id);
    localStorage.setItem('np_voted', JSON.stringify([...voted]));
    updateHits(id);
    toast(`⚠️ No se pudo registrar: ${esc(error.message)}`, 'alert');
    return;
  }
  if (typeof data === 'number') { r.hits = data; updateHits(id); }
  toast('🙋 ¡Anotado! Así sabemos qué estafa se está extendiendo.', 'ok');
}

function reportLink(r) {
  return `${location.origin}${location.pathname}?r=${r.id}`;
}
function shareText(r) {
  const c = cat(r);
  const via = (CHANNELS[r.channel] || '').replace(/^\S+\s/, '');
  return `⚠️ ¡Ojo! Está circulando una estafa de ${c.label} por ${via}` +
    (r.sender ? ` desde ${r.sender}` : '') +
    `. Ya les llegó a ${r.hits} persona${r.hits > 1 ? 's' : ''}. No respondas ni pulses enlaces. Míralo en CazaEstafas: ${reportLink(r)}`;
}
function shareWhatsApp(id) {
  const r = state.reports.get(id);
  if (!r) return;
  window.open(`https://wa.me/?text=${encodeURIComponent(shareText(r))}`, '_blank', 'noopener');
}
// Quita un reporte de la pantalla (borrado desde el dashboard u ocultado por la comunidad)
function removeReport(id) {
  if (!id || !state.reports.has(id)) return;
  state.reports.delete(id);
  cards.delete(id);
  if ($('#detail').dataset.id === id && $('#dlg-detail').open) $('#dlg-detail').close();
  renderAll();
}

async function flagReport(id, btn) {
  if (flagged.has(id)) return;
  if (!confirm('¿Marcar este reporte como "no es una estafa" o contenido inapropiado? Con 3 marcas se oculta para todos.')) return;
  btn.disabled = true;
  const { data, error } = await sb.rpc('flag_report', { report_id: id });
  if (error) {
    btn.disabled = false;
    toast(`⚠️ No se pudo marcar: ${esc(error.message)}`, 'alert');
    return;
  }
  flagged.add(id);
  localStorage.setItem('np_flagged', JSON.stringify([...flagged]));
  btn.textContent = '🚩 Ya lo marcaste para revisión';
  if (typeof data === 'number' && data >= HIDE_AT) {
    channel.send({ type: 'broadcast', event: 'hide', payload: { id } });
    removeReport(id);
    toast('🧹 Ocultado: la comunidad lo marcó como no válido.', 'ok');
  } else {
    toast('🚩 Gracias. Si más personas lo marcan, se ocultará automáticamente.', 'ok');
  }
}

async function copyLink(id) {
  const r = state.reports.get(id);
  if (!r) return;
  try { await navigator.clipboard.writeText(reportLink(r)); toast('🔗 Enlace copiado', 'ok'); }
  catch { prompt('Copia este enlace:', reportLink(r)); }
}

// ---------------------------------------------------------------------------
// Detalle
// ---------------------------------------------------------------------------
async function openDetail(id) {
  let r = state.reports.get(id);
  if (!r) {
    const { data } = await sb.from('reports').select('*').eq('id', id).maybeSingle();
    if (!data) { toast('No encontramos ese reporte'); return; }
    upsertReport(data);
    r = data;
  }
  const c = cat(r);
  const box = $('#detail');
  box.dataset.id = r.id;
  box.style.setProperty('--cat', c.color);
  box.innerHTML = `
    <header class="sheet-head">
      <h2 style="color:${c.color}">${c.emoji} ${esc(c.label)}</h2>
      <button class="x" type="button" data-close aria-label="Cerrar">✕</button>
    </header>
    <div class="detail-meta">${flag(r.country)} ${esc(countryName(r.country))} · ${CHANNELS[r.channel] || ''} · <span class="ago" data-t="${esc(r.created_at)}">${ago(r.created_at)}</span></div>
    ${r.image_path ? `<img class="detail-img" src="${esc(imgUrl(r.image_path))}" alt="Captura de la estafa">` : ''}
    ${r.message ? `<p class="bubble" style="-webkit-line-clamp:unset">${esc(r.message)}</p>` : ''}
    ${r.sender ? `<div class="card-info">Remitente: <code class="sender">${esc(r.sender)}</code></div>` : ''}
    <div class="detail-actions">
      <button class="metoo ${voted.has(r.id) ? 'on' : ''}" type="button" data-metoo><span>🙋 A mí también me llegó</span><b class="hits">${fmt(r.hits)}</b></button>
      <button class="btn wa" type="button" data-share>📲 Avisar por WhatsApp</button>
      <button class="btn" type="button" data-copy>🔗 Copiar enlace</button>
    </div>
    <button class="flag-btn" type="button" data-flag ${flagged.has(r.id) ? 'disabled' : ''}>${flagged.has(r.id) ? '🚩 Ya lo marcaste para revisión' : '🚩 No es una estafa o es inapropiado'}</button>`;
  const dlg = $('#dlg-detail');
  if (!dlg.open) dlg.showModal();
  history.replaceState(null, '', `?r=${r.id}`);
}
function openFromUrl() {
  const id = new URLSearchParams(location.search).get('r');
  if (id && /^[0-9a-f-]{36}$/i.test(id)) openDetail(id);
}
$('#dlg-detail').addEventListener('close', () => history.replaceState(null, '', location.pathname));

// ---------------------------------------------------------------------------
// Formulario de reporte (con editor para tapar datos personales)
// ---------------------------------------------------------------------------
const form = $('#form-report');
const canvas = $('#canvas');
const ctx = canvas.getContext('2d');
let baseImage = null;   // ImageBitmap reescalado
let rects = [];         // zonas tapadas
let drawing = null;

$('#pick-channel').innerHTML = Object.entries(CHANNELS)
  .map(([k, v]) => `<label><input type="radio" name="channel" value="${k}"><span>${v}</span></label>`).join('');
$('#pick-category').innerHTML = Object.entries(CATEGORIES)
  .map(([k, c]) => `<label><input type="radio" name="category" value="${k}"><span>${c.emoji} ${esc(c.label)}</span></label>`).join('');
$('#country').innerHTML = [...COUNTRIES]
  .sort((a, b) => countryName(a).localeCompare(countryName(b), 'es'))
  .map((c) => `<option value="${c}">${esc(countryName(c))}</option>`).join('');

function openReport(prefillSender = '') {
  form.reset();
  clearImage();
  $('#form-error').textContent = '';
  $('#country').value = myCountry;
  $('#sender').value = prefillSender;
  $('#dlg-report').showModal();
}

async function loadImage(file) {
  if (!file || !file.type.startsWith('image/')) { $('#form-error').textContent = 'Ese archivo no es una imagen.'; return; }
  try {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    const scale = Math.min(1, 1000 / img.naturalWidth, 2600 / img.naturalHeight);
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    baseImage = img;
    rects = [];
    redraw();
    $('#drop').hidden = true;
    $('#editor').hidden = false;
    $('#form-error').textContent = '';
  } catch (e) {
    console.error(e);
    $('#form-error').textContent = 'No pudimos leer esa imagen. Prueba con una captura en PNG o JPG.';
  }
}
function clearImage() {
  baseImage = null; rects = [];
  $('#file').value = '';
  $('#drop').hidden = false;
  $('#editor').hidden = true;
}
function redraw(temp) {
  if (!baseImage) return;
  ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (const r of temp ? [...rects, temp] : rects) ctx.fillRect(r.x, r.y, r.w, r.h);
}
function toCanvas(e) {
  const b = canvas.getBoundingClientRect();
  return { x: (e.clientX - b.left) * (canvas.width / b.width), y: (e.clientY - b.top) * (canvas.height / b.height) };
}
function rectFrom(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}
canvas.addEventListener('pointerdown', (e) => { drawing = toCanvas(e); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drawing) redraw(rectFrom(drawing, toCanvas(e))); });
canvas.addEventListener('pointerup', (e) => {
  if (!drawing) return;
  const r = rectFrom(drawing, toCanvas(e));
  drawing = null;
  if (r.w > 6 && r.h > 6) rects.push(r);
  redraw();
});
$('#btn-undo').addEventListener('click', () => { rects.pop(); redraw(); });
$('#btn-remove').addEventListener('click', clearImage);
$('#file').addEventListener('change', (e) => loadImage(e.target.files[0]));
const drop = $('#drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); loadImage(e.dataTransfer.files[0]); });
document.addEventListener('paste', (e) => {
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (!item) return;
  if (!$('#dlg-report').open) openReport();
  loadImage(item.getAsFile());
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#form-error');
  const message = $('#message').value.trim();
  const sender = $('#sender').value.trim();
  const channelV = form.querySelector('input[name="channel"]:checked')?.value;
  const category = form.querySelector('input[name="category"]:checked')?.value;
  const country = $('#country').value;
  if (!baseImage && !message) { err.textContent = 'Sube una captura o escribe qué decía el mensaje.'; return; }
  if (!channelV) { err.textContent = 'Elige por dónde te llegó.'; return; }
  if (!category) { err.textContent = 'Elige de qué tipo es la estafa.'; return; }
  err.textContent = '';

  const btn = $('#btn-submit');
  btn.disabled = true;
  btn.textContent = '📡 Publicando…';
  try {
    let image_path = null;
    if (baseImage) {
      redraw();
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.82));
      image_path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from(BUCKET).upload(image_path, blob, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
    }
    const { data, error } = await sb.from('reports')
      .insert({ image_path, message: message || null, sender: sender || null, channel: channelV, category, country })
      .select()
      .single();
    if (error) throw error;
    mine.add(data.id);
    voted.add(data.id);
    localStorage.setItem('np_voted', JSON.stringify([...voted]));
    if (upsertReport(data)) renderAll(data.id);
    $('#dlg-report').close();
    toast('✅ ¡Publicado! Ya está en el radar de todo el mundo.', 'ok');
    openDetail(data.id);
  } catch (ex) {
    console.error(ex);
    err.textContent = `No se pudo publicar: ${ex.message || ex}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '📡 Publicar en el radar';
  }
});

// ---------------------------------------------------------------------------
// Eventos globales
// ---------------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-open]');
  if (!t) return;
  const holder = t.closest('[data-id]');
  const id = holder?.dataset.id;

  if (t.matches('[data-close]')) { t.closest('dialog').close(); return; }
  if (t.id === 'btn-qr') { openQR(); return; }
  if (t.matches('[data-report]') || t.id === 'btn-report') { openReport(); return; }
  if (t.matches('[data-report-prefill]')) { openReport(state.q.trim()); return; }
  if (t.matches('.blip')) { openDetail(t.dataset.id); return; }
  if (t.matches('[data-metoo]') && id) { meToo(id); return; }
  if (t.matches('[data-share]') && id) { shareWhatsApp(id); return; }
  if (t.matches('[data-copy]') && id) { copyLink(id); return; }
  if (t.matches('[data-flag]') && id) { flagReport(id, t); return; }
  if (t.matches('[data-open]') && id) { openDetail(id); return; }
  if (t.matches('[data-cat]')) {
    state.cat = state.cat === t.dataset.cat ? null : t.dataset.cat;
    renderSide(); renderFeed(); return;
  }
  if (t.matches('[data-country]')) {
    state.country = state.country === t.dataset.country ? null : t.dataset.country;
    renderSide(); renderFeed(); return;
  }
  if (t.matches('.tab')) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === t));
    state.sort = t.dataset.sort;
    renderFeed();
  }
});

function openQR() {
  const url = `${location.origin}${location.pathname}`;
  $("#qr-img").src = `https://api.qrserver.com/v1/create-qr-code/?size=480x480&margin=8&data=${encodeURIComponent(url)}`;
  $("#qr-url").textContent = url.replace(/^https?:\/\//, "");
  $("#dlg-qr").showModal();
}

// Cerrar diálogos al hacer clic fuera
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

let qTimer;
$('#q').addEventListener('input', (e) => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => { state.q = e.target.value; renderFeed(); renderSearch(); }, 150);
});

setInterval(() => document.querySelectorAll('.ago').forEach((el) => { el.textContent = ago(el.dataset.t); }), 30000);

load();
