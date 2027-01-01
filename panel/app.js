import { clave, sumar, lunes, indiceSemana, regularidad, semana } from './calc.js';

const $ = (id) => document.getElementById(id);
const guardar = (k, v) => { try { localStorage.setItem('panel.' + k, JSON.stringify(v)); } catch {} };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem('panel.' + k)) ?? d; } catch { return d; } };

const VASO = 125;
let cfg = { url: '', token: '', entrenoUrl: '', agua: 2000, pasos: 7000, entrenos: 3, ...leer('cfg', {}) };
let datos = leer('datos', null);      // última respuesta, para verla sin conexión
let cola = leer('cola', []);          // agua apuntada que aún no ha llegado a la hoja
let recibido = leer('recibido', null);
let error = '';
let ocupado = false;

const num = (n) => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const durar = (min) => `${Math.floor(Math.round(min) / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`;
const hora = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const fechaHora = (iso) => (clave(new Date(iso)) === clave(new Date()) ? hora(iso)
  : new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ', ' + hora(iso));
const barra = (id, v, meta) => { $(id).style.width = Math.min(100, (100 * (v || 0)) / meta) + '%'; };
const seguro = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

function pintar() {
  const hoy = clave(new Date());
  const d = datos || {};
  $('fecha').textContent = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

  const lineas = [];
  if (!cfg.url || !cfg.token) lineas.push('Falta conectar el panel: abre Ajustes y pega la dirección y la clave.');
  else if (error) lineas.push(`No se ha podido actualizar: ${error}.` + (recibido ? ` Ves los datos de ${fechaHora(recibido)}.` : ''));
  const nombres = { agua: 'agua', entrenos: 'entrenos', plan: 'plan de entreno', salud: 'pasos y sueño' };
  for (const k of Object.keys(d.errores || {})) lineas.push(`No se ha podido leer: ${nombres[k] || k}.`);
  if (cola.length) lineas.push(`${cola.length * VASO} ml pendientes de guardar en la hoja.`);
  $('aviso').textContent = lineas.join(' ');
  $('aviso').hidden = !lineas.length;

  // Agua
  const pend = cola.filter((x) => clave(new Date(x.ts)) === hoy).reduce((a, x) => a + x.ml, 0);
  const agua = d.agua ? (d.agua[hoy] || 0) + pend : (pend || null);
  $('agua').textContent = agua === null ? '–' : num(agua) + ' ml';
  $('aguaMeta').textContent = agua >= cfg.agua ? 'Objetivo cumplido' : `de ${num(cfg.agua)} ml`;
  barra('aguaBarra', agua, cfg.agua);
  $('beber').disabled = !cfg.url || !cfg.token;

  // Pasos y sueño
  const s = d.salud?.[hoy];
  const pasosHoy = s?.pasos || null;
  $('pasos').textContent = pasosHoy ? num(pasosHoy) : '–';
  $('pasosSub').textContent = pasosHoy ? `de ${num(cfg.pasos)}, leído ${fechaHora(d.leido)}`
    : d.leido ? `Última lectura: ${fechaHora(d.leido)}` : 'Falta el atajo del iPhone';
  barra('pasosBarra', pasosHoy, cfg.pasos);

  const r = regularidad(d.salud, hoy);
  $('sueno').textContent = s?.sueno ? durar(s.sueno) : '–';
  $('suenoSub').textContent = (s?.acostado ? `Te dormiste a las ${s.acostado}. ` : d.leido ? 'Sin datos de anoche. ' : 'Falta el atajo del iPhone')
    + (r.media ? `Media ${r.media}, ±${r.variacion} min` : '');

  // Entrenos
  const ini = lunes(hoy);
  const hechos = new Set((d.entrenos || []).map((e) => e.dia));
  const sem = semana(d, ini, hoy);
  $('entrenos').textContent = sem.entrenos === null ? '–' : `${sem.entrenos} de ${cfg.entrenos}`;
  const letras = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const largos = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  $('dias').replaceChildren(...letras.map((l, i) => {
    const dia = sumar(ini, i), li = document.createElement('li'), c = document.createElement('span');
    const hecho = hechos.has(dia), previsto = !hecho && d.plan?.[i] && dia >= hoy;
    li.className = [hecho && 'hecho', previsto && 'previsto', dia === hoy && 'hoy'].filter(Boolean).join(' ');
    c.textContent = hecho ? '✓' : '';
    li.setAttribute('aria-label', `${largos[i]}: ${hecho ? 'hecho' : previsto ? 'previsto, ' + d.plan[i] : 'sin entreno'}`);
    li.append(c, l);
    return li;
  }));
  $('plan').textContent = !d.plan ? '' : d.plan.every((x) => !x) ? 'Tu plan no tiene ningún entreno puesto. Añádelos en la app Entreno.'
    : hechos.has(hoy) ? 'Entreno de hoy hecho.' : d.plan[indiceSemana(hoy)] ? `Hoy toca: ${d.plan[indiceSemana(hoy)]}` : 'Hoy, descanso.';
  $('irEntreno').hidden = !seguro(cfg.entrenoUrl);
  if (seguro(cfg.entrenoUrl)) $('irEntreno').href = cfg.entrenoUrl;

  // Semana
  const ant = semana(d, sumar(ini, -7), hoy);
  const filas = [['Entrenos', 'entrenos', num], ['Pasos al día', 'pasos', num], ['Agua al día', 'agua', (x) => num(x) + ' ml'], ['Sueño', 'sueno', durar]];
  $('tabla').replaceChildren(...filas.map(([nombre, k, f]) => {
    const tr = document.createElement('tr'), th = document.createElement('th');
    th.scope = 'row'; th.textContent = nombre; tr.append(th);
    for (const w of [sem, ant]) { const td = document.createElement('td'); td.textContent = w[k] === null ? '–' : f(w[k]); tr.append(td); }
    return tr;
  }));

  $('actualizar').textContent = ocupado ? 'Actualizando…' : recibido ? `Actualizado ${fechaHora(recibido)}. Tocar para actualizar` : 'Actualizar';
}

async function pedir(body) {
  const sep = cfg.url.includes('?') ? '&' : '?';
  const op = { signal: AbortSignal.timeout(25000) };
  // text/plain evita la comprobación previa de CORS, que Apps Script no admite.
  const res = body
    ? await fetch(cfg.url, { ...op, method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: cfg.token, ...body }) })
    : await fetch(`${cfg.url}${sep}token=${encodeURIComponent(cfg.token)}`, op);
  let j;
  try { j = JSON.parse(await res.text()); } catch { throw new Error('el script no ha respondido bien; revisa la dirección y que el acceso sea «Cualquier usuario»'); }
  if (!j.ok) throw new Error(j.error || 'respuesta no válida');
  return j;
}

async function sincronizar() {
  if (ocupado || !cfg.url || !cfg.token) return pintar();
  ocupado = true; pintar();
  try {
    let j = null;
    while (cola.length) {
      const x = cola[0];
      j = await pedir({ action: 'beber', ...x }); // el id evita duplicados si se reintenta
      cola = cola.filter((y) => y.id !== x.id);
      datos = j; guardar('cola', cola); guardar('datos', datos);
    }
    datos = j || await pedir();
    recibido = new Date().toISOString(); error = '';
    guardar('datos', datos); guardar('recibido', recibido);
  } catch (e) {
    error = e.name === 'TimeoutError' ? 'tarda demasiado' : e instanceof TypeError ? 'sin conexión' : e.message;
  }
  ocupado = false; pintar();
}

$('beber').onclick = () => {
  cola.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ts: new Date().toISOString(), ml: VASO });
  guardar('cola', cola); pintar(); sincronizar();
};
$('actualizar').onclick = sincronizar;
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
addEventListener('online', sincronizar);

/* Ajustes */
const form = $('form');
$('abrirAjustes').onclick = () => {
  for (const k of Object.keys(cfg)) if (form.elements[k]) form.elements[k].value = cfg[k];
  $('ajustes').showModal();
};
$('cerrar').onclick = () => $('ajustes').close();
form.onsubmit = () => {
  const v = Object.fromEntries(new FormData(form));
  cfg = { url: v.url.trim(), token: v.token.trim(), entrenoUrl: v.entrenoUrl.trim(), agua: +v.agua, pasos: +v.pasos, entrenos: +v.entrenos };
  guardar('cfg', cfg); error = ''; sincronizar();
};
$('copiar').onclick = async () => {
  const url = form.elements.url.value.trim(), token = form.elements.token.value.trim();
  if (!url || !token) { $('copiado').textContent = 'Rellena primero la dirección y la clave.'; return; }
  try {
    await navigator.clipboard.writeText(`${url}?action=salud&token=${encodeURIComponent(token)}`);
    $('copiado').textContent = 'Copiado. Lleva tu clave: no lo compartas.';
  } catch { $('copiado').textContent = 'No se ha podido copiar.'; }
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
pintar();
sincronizar();
