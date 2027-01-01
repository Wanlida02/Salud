import { clave, sumar, lunes, indiceSemana, mediaSueno, semana, leerEnlace, leerInstalacion } from './calc.js';
import { cielo, vaso } from './dibujo.js';

const $ = (id) => document.getElementById(id);
const guardar = (k, v) => { try { localStorage.setItem('panel.' + k, JSON.stringify(v)); } catch {} };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem('panel.' + k)) ?? d; } catch { return d; } };

const VASO = 125;
let cfg = { url: '', token: '', entrenoUrl: '', agua: 2000, pasos: 7000, entrenos: 3, transparencia: 60, relieve: 40, ...leer('cfg', {}) };
// Un enlace de instalación nunca pisa una conexión que ya existe.
const instalar = leerInstalacion(location.hash);
if (instalar && !cfg.url) { cfg = { ...cfg, ...instalar }; guardar('cfg', cfg); }
let datos = leer('datos', null);      // última respuesta, para verla sin conexión
let cola = leer('cola', []);          // cambios de agua que aún no han llegado a la hoja
let apuntados = leer('apuntados', []); // lo añadido hoy desde aquí, para poder deshacerlo
let recibido = leer('recibido', null);
let error = '';
let ocupado = false;

const num = (n) => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const durar = (min) => `${Math.floor(Math.round(min) / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`;
const hora = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const fechaHora = (iso) => (clave(new Date(iso)) === clave(new Date()) ? hora(iso)
  : new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ', ' + hora(iso));
const seguro = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
const mayus = (t) => t[0].toUpperCase() + t.slice(1);
const nombreDia = (dia, hoy) => (dia === hoy ? 'hoy' : dia === sumar(hoy, -1) ? 'ayer'
  : new Date(dia + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }));
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const marcar = (caja, b) => [...caja.children].forEach((x) => x.classList.toggle('elegido', x === b));

/* ---------- aspecto ---------- */
function aspecto(t = cfg.transparencia, r = cfg.relieve) {
  document.body.style.setProperty('--a', 1 - (t / 100) * 0.75); // siempre queda fondo para leer el texto
  document.body.style.setProperty('--r', r / 100);
  const color = cielo($('cielo'), new Date());
  document.querySelector('meta[name=theme-color]').content = color;
  document.documentElement.style.background = color; // lo que asoma al estirar la página
}

let nivel = 0, cuadro = 0;
function moverAgua(ml) {
  cancelAnimationFrame(cuadro);
  const desde = nivel, t0 = performance.now();
  if (desde === ml || matchMedia('(prefers-reduced-motion: reduce)').matches) { nivel = ml; vaso($('vaso'), ml, cfg.agua, 0); return; }
  const paso = (t) => {
    const k = Math.min(1, Math.max(0, t - t0) / 1100);
    nivel = desde + (ml - desde) * (1 - (1 - k) ** 3);
    vaso($('vaso'), nivel, cfg.agua, Math.sin(k * 16) * (1 - k));
    if (k < 1) cuadro = requestAnimationFrame(paso);
  };
  paso(t0);
}

/* ---------- pantalla ---------- */
function pintar() {
  const hoy = clave(new Date());
  const d = datos || {};
  const ini = lunes(hoy);
  const sem = semana(d, ini, hoy), ant = semana(d, sumar(ini, -7), hoy);
  $('fecha').textContent = mayus(new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));

  const lineas = [];
  if (!cfg.url || !cfg.token) lineas.push('Falta conectar el panel: abre Ajustes y pega la dirección y la clave.');
  else if (error) {
    lineas.push(`No se ha podido actualizar: ${error}.` + (recibido ? ` Ves los datos de ${fechaHora(recibido)}.` : ''));
    if (cola.length) lineas.push('Hay cambios de agua pendientes de guardar en la hoja.');
  }
  const nombres = { agua: 'agua', entrenos: 'entrenos', plan: 'plan de entreno', salud: 'pasos y sueño' };
  for (const k of Object.keys(d.errores || {})) lineas.push(`No se ha podido leer: ${nombres[k] || k}.`);
  $('aviso').textContent = lineas.join(' ');
  $('aviso').hidden = !lineas.length;

  // Entrenos: solo la semana actual
  const hechos = {};
  for (const e of d.entrenos || []) (hechos[e.dia] ??= []).push(e.rutina || e.tipo || 'entreno');
  $('mapa').replaceChildren(...LETRAS.map((letra, i) => {
    const dia = sumar(ini, i), h = hechos[dia], prev = dia >= hoy && !h && d.plan?.[i];
    const b = crear('button', [h && 'hecho', dia > hoy && 'futuro', prev && 'previsto', dia === hoy && 'hoy'].filter(Boolean).join(' '), letra);
    const que = h ? h.join(' y ') : prev ? `toca ${prev}` : dia >= hoy ? 'nada previsto' : 'sin entreno';
    b.type = 'button';
    b.setAttribute('aria-label', `${mayus(nombreDia(dia, hoy))}: ${que}`);
    b.onclick = () => { marcar($('mapa'), b); $('detalle').textContent = b.getAttribute('aria-label'); };
    return b;
  }));
  const toca = d.plan?.[indiceSemana(hoy)];
  $('detalle').textContent = !d.plan ? '' : hechos[hoy] ? 'Entreno de hoy hecho' : toca ? `Hoy toca ${toca}`
    : d.plan.every((x) => !x) ? 'Tu plan está vacío. Rellénalo en Entreno' : 'Hoy, descanso';
  $('entrenos').textContent = sem.entrenos === null ? '–' : `${sem.entrenos}/${cfg.entrenos}`;
  $('arco').style.strokeDasharray = `${Math.min(100, (100 * (sem.entrenos || 0)) / cfg.entrenos)} 200`;
  $('arco').style.opacity = sem.entrenos ? 1 : 0;
  const faltan = cfg.entrenos - sem.entrenos;
  $('faltan').textContent = sem.entrenos === null ? '' : faltan > 0 ? `${faltan === 1 ? 'Falta' : 'Faltan'} ${faltan}` : 'Cumplida';
  $('irEntreno').hidden = !seguro(cfg.entrenoUrl);
  if (seguro(cfg.entrenoUrl)) $('irEntreno').href = cfg.entrenoUrl;

  // Agua
  const pend = cola.filter((x) => clave(new Date(x.ts)) === hoy).reduce((a, x) => a + (x.action === 'borrar' ? -x.ml : x.ml), 0);
  const agua = d.agua ? Math.max(0, (d.agua[hoy] || 0) + pend) : (pend || null);
  $('agua').textContent = agua === null ? '–' : num(agua) + ' ml';
  $('aguaMeta').textContent = agua >= cfg.agua ? 'Objetivo cumplido' : `de ${num(cfg.agua)} ml`;
  const conectado = !!(cfg.url && cfg.token);
  $('beber').disabled = $('vaso').disabled = !conectado;
  apuntados = apuntados.filter((x) => clave(new Date(x.ts)) === hoy);
  $('deshacer').disabled = !apuntados.length;
  moverAgua(agua || 0);

  // Pasos de los últimos 7 días
  const ver = (dia) => {
    const p = d.salud?.[dia]?.pasos;
    $('pasos').textContent = p ? num(p) : '–';
    $('pasosSub').textContent = !d.leido ? 'Falta el atajo del iPhone'
      : dia !== hoy ? mayus(nombreDia(dia, hoy)) : p ? `de ${num(cfg.pasos)}, a las ${hora(d.leido)}` : `Última lectura: ${fechaHora(d.leido)}`;
  };
  const siete = Array.from({ length: 7 }, (_, i) => sumar(hoy, i - 6));
  const tope = Math.max(cfg.pasos, ...siete.map((x) => d.salud?.[x]?.pasos || 0));
  $('columnas').replaceChildren(...siete.map((dia) => {
    const p = d.salud?.[dia]?.pasos || 0, b = crear('button', dia === hoy ? 'elegido' : ''), via = crear('i'), lleno = crear('b');
    b.type = 'button';
    lleno.style.height = (100 * p) / tope + '%';
    via.append(lleno); b.append(via, LETRAS[indiceSemana(dia)]);
    b.setAttribute('aria-label', `${mayus(nombreDia(dia, hoy))}: ${p ? num(p) + ' pasos' : 'sin datos'}`);
    b.onclick = () => { marcar($('columnas'), b); ver(dia); };
    return b;
  }));
  ver(hoy);

  // Sueño
  const s = d.salud?.[hoy], media = mediaSueno(d.salud, hoy);
  $('sueno').textContent = s?.sueno ? durar(s.sueno) : '–';
  $('suenoSub').textContent = !d.leido ? 'Falta el atajo del iPhone' : media ? `Media ${durar(media)}` : 'Sin datos de anoche';

  // Resumen
  const filas = [['Entrenos', 'entrenos', num], ['Pasos al día', 'pasos', num], ['Agua al día', 'agua', (x) => num(x) + ' ml'], ['Sueño', 'sueno', durar]];
  $('tabla').replaceChildren(...filas.map(([nombre, k, f]) => {
    const tr = crear('tr'), th = crear('th', '', nombre);
    th.scope = 'row';
    tr.append(th, ...[sem, ant].map((w) => crear('td', '', w[k] === null ? '–' : f(w[k]))));
    return tr;
  }));
  estado();
}
function estado() {
  $('actualizar').textContent = ocupado ? 'Actualizando…' : recibido ? `Actualizado ${fechaHora(recibido)}. Toca para actualizar` : 'Actualizar';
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
  ocupado = true; estado();
  try {
    let j = null;
    while (cola.length) {
      const x = cola[0];
      j = await pedir(x); // el id evita duplicados si se reintenta
      cola = cola.filter((y) => y !== x);
      datos = j; guardar('cola', cola); guardar('datos', datos);
    }
    datos = j || await pedir();
    recibido = new Date().toISOString(); error = '';
    guardar('datos', datos); guardar('recibido', recibido);
  } catch (e) {
    error = e.name === 'TimeoutError' ? 'tarda demasiado' : e instanceof TypeError ? 'sin conexión' : e.message;
  }
  ocupado = false; pintar();
  if (!error && cola.length) sincronizar(); // apuntado mientras se leía
}

const encolar = (x) => { cola.push(x); guardar('cola', cola); guardar('apuntados', apuntados); pintar(); sincronizar(); };
$('beber').onclick = $('vaso').onclick = () => {
  const x = { action: 'beber', id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ts: new Date().toISOString(), ml: VASO };
  apuntados.push(x);
  encolar(x);
};
$('deshacer').onclick = () => {
  const x = apuntados.pop();
  if (x) encolar({ ...x, action: 'borrar' });
};
$('actualizar').onclick = sincronizar;
document.addEventListener('visibilitychange', () => { if (!document.hidden) { aspecto(); sincronizar(); } });
addEventListener('online', sincronizar);

/* Ajustes */
const form = $('form');
$('abrirAjustes').onclick = () => {
  for (const k of Object.keys(cfg)) if (form.elements[k]) form.elements[k].value = cfg[k];
  $('ajustes').showModal();
};
$('cerrar').onclick = () => $('ajustes').close();
$('ajustes').onclose = () => aspecto(); // al cancelar, vuelve lo guardado
form.elements.transparencia.oninput = form.elements.relieve.oninput = () => aspecto(+form.elements.transparencia.value, +form.elements.relieve.value);
form.onsubmit = () => {
  const v = Object.fromEntries(new FormData(form));
  const enlace = leerEnlace(v.url); // también vale pegar el enlace completo
  cfg = { url: enlace?.url ?? v.url.trim(), token: enlace?.token ?? v.token.trim(), entrenoUrl: v.entrenoUrl.trim(), agua: +v.agua, pasos: +v.pasos, entrenos: +v.entrenos,
    transparencia: +v.transparencia, relieve: +v.relieve };
  guardar('cfg', cfg); error = ''; pintar(); sincronizar();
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
// La tarjeta se inclina hacia donde tocas
for (const c of document.querySelectorAll('section.tarjeta')) {
  const soltar = () => { c.style.transform = ''; };
  c.addEventListener('pointerdown', (e) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = c.getBoundingClientRect(), k = (cfg.relieve / 100) * 12;
    c.style.transform = `perspective(700px) rotateY(${((e.clientX - b.left) / b.width - 0.5) * k}deg) rotateX(${(0.5 - (e.clientY - b.top) / b.height) * k}deg)`;
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) c.addEventListener(t, soltar);
}

aspecto();
setInterval(() => { if (!document.hidden) aspecto(); }, 6e5);
pintar();
sincronizar();
