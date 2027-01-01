/**
 * Backend del panel personal.
 *  · Lee el agua y los entrenos de sus hojas de Google (no cambia su formato).
 *  · Recibe pasos y sueño desde la app Atajos del iPhone y los guarda en la hoja «Panel».
 * Instalación paso a paso: panel/README.md
 */

// IDs de las hojas: lo que va entre /d/ y /edit en su dirección.
const ID_AGUA = 'PEGA_AQUI_EL_ID_DE_HIDRATACION';
const ID_ENTRENO = 'PEGA_AQUI_EL_ID_DE_SEGUIMIENTO_ENTRENAMIENTO';

const TZ = 'Europe/Madrid';
const DIAS = 35;              // historial que se envía al panel
const HUECO_NOCHE_MIN = 120;  // un hueco mayor separa dos sueños distintos
const MIN_NOCHE = 120;        // menos de esto se considera siesta

/* ================= Configuración ================= */
/** Ejecútala una vez: crea la hoja «Panel» y muestra la clave. */
function configurar() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', Utilities.getUuid().replace(/-/g, ''));
  const sh = hojaSalud_();
  SpreadsheetApp.openById(ID_AGUA).getSheetByName('Registro').getLastRow();
  SpreadsheetApp.openById(ID_ENTRENO).getSheetByName('Registro').getLastRow();
  Logger.log('Todo correcto. Hoja de pasos y sueño: ' + sh.getParent().getUrl());
  Logger.log('CLAVE (cópiala en Ajustes del panel): ' + props.getProperty('TOKEN'));
}

/* ================= API web ================= */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!tokenOk_(p.token)) return json_({ ok: false, error: 'Clave incorrecta' });
  return json_(resumen_());
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'JSON inválido' }); }
  if (!tokenOk_(body.token || p.token)) return json_({ ok: false, error: 'Clave incorrecta' });
  const action = body.action || p.action;
  if (action === 'beber') { beber_(body); return json_(resumen_()); }
  if (action === 'borrar') { borrar_(body); return json_(resumen_()); }
  if (action === 'salud') return texto_(guardarSalud_(String(body.datos || '')));
  return json_({ ok: false, error: 'Acción desconocida' });
}

function resumen_() {
  const desde = dia_(new Date(Date.now() - DIAS * 864e5));
  const out = { ok: true, errores: {}, leido: PropertiesService.getScriptProperties().getProperty('LEIDO') || null };
  // Cada fuente por separado: si una falla, las demás se siguen viendo.
  const leer = (k, fn) => { try { out[k] = fn(desde); } catch (err) { out[k] = null; out.errores[k] = String(err.message || err); } };
  leer('agua', leerAgua_);
  leer('entrenos', leerEntrenos_);
  leer('plan', leerPlan_);
  leer('salud', leerSalud_);
  return out;
}

/* ================= Agua ================= */
function leerAgua_(desde) {
  const dias = {};
  filas_(SpreadsheetApp.openById(ID_AGUA).getSheetByName('Registro'), 5).forEach((r) => {
    const dia = diaDeTexto_(r[2]);
    if (!dia || dia < desde || r[4]) return; // r[4] = borrado
    dias[dia] = (dias[dia] || 0) + (Number(r[3]) || 0);
  });
  return dias;
}

/** Añade un registro con el mismo formato que la app de Hidratación. Repetir el mismo id no duplica. */
function beber_(b) {
  const ml = Number(b.ml), id = String(b.id || '');
  const ts = new Date(b.ts);
  if (!(ml > 0 && ml <= 2000) || !/^[\w-]{6,40}$/.test(id) || isNaN(ts)) throw new Error('Registro de agua no válido');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = SpreadsheetApp.openById(ID_AGUA).getSheetByName('Registro');
    if (filas_(sh, 1).some((r) => r[0] === id)) return;
    sh.appendRow([id, ts.toISOString(), dia_(ts), ml, '']);
  } finally { lock.releaseLock(); }
}

/** Deshace un registro hecho desde el panel: lo marca como borrado, igual que la app de Hidratación. */
function borrar_(b) {
  const id = String(b.id || '');
  if (!/^p[\w-]{5,40}$/.test(id)) throw new Error('Solo se pueden deshacer registros del panel');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = SpreadsheetApp.openById(ID_AGUA).getSheetByName('Registro');
    const i = filas_(sh, 1).findIndex((r) => r[0] === id);
    if (i >= 0) sh.getRange(i + 2, 5, 1, 1).setValues([['sí']]);
  } finally { lock.releaseLock(); }
}

/* ================= Entrenos ================= */
function leerEntrenos_(desde) {
  return filas_(SpreadsheetApp.openById(ID_ENTRENO).getSheetByName('Registro'), 7)
    .filter((r) => r[0] && /^(true|verdadero|sí|si)$/i.test(r[6]))
    .map((r) => ({ dia: diaDeTexto_(r[0]), tipo: r[2], rutina: r[3] }))
    .filter((x) => x.dia && x.dia >= desde);
}

/** Lo previsto de lunes a domingo; '' si es descanso. */
function leerPlan_() {
  const orden = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
  const plan = ['', '', '', '', '', '', ''];
  filas_(SpreadsheetApp.openById(ID_ENTRENO).getSheetByName('Plan'), 2).forEach((r) => {
    const i = orden.indexOf(r[0].trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    if (i >= 0 && !/^descanso$/i.test(r[1].trim())) plan[i] = r[1].trim();
  });
  return plan;
}

/* ================= Pasos y sueño ================= */
/**
 * Texto que manda el atajo, una muestra por línea (fechas en ISO 8601):
 *   P|inicio|pasos            (agrupado por día)
 *   S|inicio|fin|fase
 */
function guardarSalud_(txt) {
  const d = interpretarSalud_(txt);
  const dias = Object.keys(d);
  if (!dias.length) return 'Sin datos de Salud. El iPhone estaba bloqueado o falta dar permiso a Atajos.';
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = hojaSalud_();
    const filas = filas_(sh, 6);
    const ahora = new Date().toISOString();
    dias.forEach((dia) => {
      const i = filas.findIndex((r) => r[0] === dia);
      const v = i >= 0 ? filas[i].slice() : [dia, '', '', '', '', ''];
      const n = d[dia];
      // Una lectura parcial nunca pisa otra más completa del mismo día.
      if (n.pasos > (Number(v[1]) || 0)) v[1] = n.pasos;
      if (n.sueno && n.sueno.min > (Number(v[2]) || 0)) { v[2] = n.sueno.min; v[3] = n.sueno.ini; v[4] = n.sueno.fin; }
      v[5] = ahora;
      if (i >= 0) sh.getRange(i + 2, 1, 1, 6).setValues([v]); else sh.appendRow(v);
    });
    PropertiesService.getScriptProperties().setProperty('LEIDO', ahora);
  } finally { lock.releaseLock(); }
  const u = d[dias.sort().pop()];
  return 'Panel al día' + (u.pasos ? ' · ' + u.pasos + ' pasos' : '') +
    (u.sueno ? ' · ' + Math.floor(u.sueno.min / 60) + ' h ' + (u.sueno.min % 60) + ' min de sueño' : '');
}

function interpretarSalud_(txt) {
  const out = {}, tramos = [];
  const de = (dia) => (out[dia] = out[dia] || { pasos: 0, sueno: null });
  txt.split(/\r?\n/).forEach((l) => {
    const c = l.split('|').map((x) => x.trim());
    const ini = new Date(c[1]);
    if (!c[1] || isNaN(ini)) return;
    if (c[0] === 'P') {
      const n = numero_(c[2]);
      if (n > 0) de(dia_(ini)).pasos += n;
    } else if (c[0] === 'S') {
      const fin = new Date(c[2]);
      // «En la cama» y «Despierto» no son sueño.
      if (!c[2] || isNaN(fin) || fin <= ini || /cama|in ?bed|despiert|awake/i.test(c[3] || '')) return;
      tramos.push([ini.getTime(), fin.getTime()]);
    }
  });
  Object.keys(out).forEach((k) => { out[k].pasos = Math.round(out[k].pasos); });

  // Une tramos solapados (reloj + iPhone) para no contar dos veces y separa las noches.
  tramos.sort((a, b) => a[0] - b[0]);
  const noches = [];
  tramos.forEach(([a, b]) => {
    const n = noches[noches.length - 1];
    if (!n || a - n.fin > HUECO_NOCHE_MIN * 6e4) noches.push({ ini: a, fin: b, ms: b - a });
    else if (b > n.fin) { n.ms += b - Math.max(a, n.fin); n.fin = b; }
  });
  noches.forEach((n) => {
    const min = Math.round(n.ms / 6e4);
    if (min < MIN_NOCHE) return;
    const d = de(dia_(new Date(n.fin))); // la noche cuenta en el día en que te despiertas
    if (!d.sueno || min > d.sueno.min) d.sueno = { min: min, ini: hora_(new Date(n.ini)), fin: hora_(new Date(n.fin)) };
  });
  return out;
}

function leerSalud_(desde) {
  const dias = {};
  filas_(hojaSalud_(), 6).forEach((r) => {
    if (r[0] >= desde) dias[r[0]] = { pasos: Number(r[1]) || null, sueno: Number(r[2]) || null, acostado: r[3] || null, despertado: r[4] || null };
  });
  return dias;
}

function hojaSalud_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('HOJA_PANEL');
  if (id) return SpreadsheetApp.openById(id).getSheetByName('Salud');
  const ss = SpreadsheetApp.create('Panel');
  const sh = ss.getSheets()[0].setName('Salud');
  sh.getRange('A:F').setNumberFormat('@'); // texto: evita que Sheets convierta fechas y horas
  sh.appendRow(['dia', 'pasos', 'sueno_min', 'acostado', 'despertado', 'actualizado']);
  sh.setFrozenRows(1);
  props.setProperty('HOJA_PANEL', ss.getId());
  return sh;
}

/* ================= Utilidades ================= */
function filas_(sh, cols) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, cols).getDisplayValues() : [];
}
function dia_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function hora_(d) { return Utilities.formatDate(d, TZ, 'HH:mm'); }
/** Acepta 2026-12-29 y 29/12/2026. */
function diaDeTexto_(s) {
  let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : null;
}
/** «5240», «5240,7», «5.240» → número. */
function numero_(s) {
  const t = String(s || '').replace(/[^\d.,]/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) {
    const miles = Number(t.replace(/[.,]/g, ''));
    if (miles <= 100000) return miles;
  }
  return parseFloat(t.replace(',', '.')) || 0;
}
function tokenOk_(t) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  return !!token && t === token;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function texto_(s) { return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT); }
