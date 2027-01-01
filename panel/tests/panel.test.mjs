// node --test panel/tests/panel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { semana, mediaSueno, leerEnlace, leerInstalacion, lunes } from '../calc.js';

const HOY = new Date();
const diaMadrid = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d);
const esp = (k) => k.split('-').reverse().join('/');

function backend() {
  const hoja = (filas) => ({
    filas, getLastRow: () => filas.length, appendRow: (r) => filas.push(r.map(String)), setName() { return this; }, setFrozenRows() {},
    getParent: () => ({ getUrl: () => 'x' }),
    getRange: (f, c, n, m) => (typeof f === 'string' ? { setNumberFormat() {} } : {
      getDisplayValues: () => filas.slice(f - 1, f - 1 + n).map((r) => Array.from({ length: m }, (_, i) => String(r[c - 1 + i] ?? ''))),
      setValues: (v) => v.forEach((r, i) => r.forEach((x, j) => { filas[f - 1 + i][c - 1 + j] = String(x); })),
    }),
  });
  const hoy = diaMadrid(HOY);
  const agua = hoja([['id', 'fecha_hora', 'dia', 'ml', 'borrado'], ['a', '', hoy, '125', ''], ['b', '', hoy, '125', 'sí'], ['c', '', hoy, '500', '']]);
  const reg = hoja([['Fecha'], [esp(hoy), '', 'Fuerza', 'Full body A', '30', '', 'TRUE'], [esp(hoy), '', 'Fuerza', 'X', '6', '', 'FALSE'], ['', '', '', '', '', '', 'FALSE']]);
  const plan = hoja([['Día', 'Sesión'], ['Miércoles', 'Full body'], ['Sábado', 'Descanso']]);
  const panel = hoja([]);
  const libro = (m) => ({ getSheetByName: (n) => m[n], getSheets: () => [panel], getId: () => 'PANEL' });
  const libros = { PEGA_AQUI_EL_ID_DE_HIDRATACION: libro({ Registro: agua }), PEGA_AQUI_EL_ID_DE_SEGUIMIENTO_ENTRENAMIENTO: libro({ Registro: reg, Plan: plan }), PANEL: libro({ Salud: panel }) };
  const props = {};
  const ctx = vm.createContext({
    SpreadsheetApp: { openById: (id) => libros[id], create: () => libros.PANEL },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
    Utilities: {
      getUuid: () => 'aaaa-bbbb',
      formatDate: (d, tz, f) => (f === 'HH:mm' ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d) : diaMadrid(d)),
    },
    Logger: { log() {} },
  });
  vm.runInContext(fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), ctx);
  ctx.configurar();
  const post = (b) => ctx.doPost({ parameter: {}, postData: { contents: JSON.stringify({ token: 'aaaabbbb', ...b }) } }).t;
  const get = (token = 'aaaabbbb') => JSON.parse(ctx.doGet({ parameter: { token } }).t);
  return { ctx, agua, panel, post, get, hoy, libros };
}

test('lee agua (sin borrados), entrenos completados y plan', () => {
  const b = backend(), r = b.get();
  assert.equal(r.agua[b.hoy], 625);
  assert.deepEqual(r.entrenos, [{ dia: b.hoy, tipo: 'Fuerza', rutina: 'Full body A' }]);
  assert.deepEqual(r.plan, ['', '', 'Full body', '', '', '', '']);
  assert.deepEqual(r.errores, {});
});

test('rechaza una clave incorrecta', () => {
  const b = backend();
  assert.equal(b.get('mal').ok, false);
  assert.equal(JSON.parse(b.post({ token: 'mal', action: 'salud', datos: 'P|2027-01-01T00:00:00+01:00|5' })).ok, false);
  assert.equal(b.panel.filas.length, 1);
});

test('si falla una fuente, el resto sigue', () => {
  const b = backend(); delete b.libros.PEGA_AQUI_EL_ID_DE_HIDRATACION;
  const r = b.get();
  assert.equal(r.agua, null); assert.ok(r.errores.agua); assert.equal(r.entrenos.length, 1);
});

test('beber no duplica al reintentar', () => {
  const b = backend(), x = { action: 'beber', id: 'pabc1234', ts: HOY.toISOString(), ml: 125 };
  b.post(x);
  assert.equal(JSON.parse(b.post(x)).agua[b.hoy], 750);
  assert.equal(b.agua.filas.at(-1).length, 5);
});

test('deshacer resta lo apuntado desde el panel y nada más', () => {
  const b = backend();
  b.post({ action: 'beber', id: 'pabc1234', ts: HOY.toISOString(), ml: 125 });
  assert.equal(JSON.parse(b.post({ action: 'borrar', id: 'pabc1234' })).agua[b.hoy], 625);
  assert.throws(() => b.post({ action: 'borrar', id: 'a' }));
});

test('sueño: une fuentes solapadas, ignora cama y despierto, y cuenta al despertar', () => {
  const b = backend();
  const d = b.ctx.interpretarSalud_([
    'S|2026-12-30T22:30:00+01:00|2026-12-31T07:30:00+01:00|En la cama',
    'S|2026-12-30T23:00:00+01:00|2026-12-31T03:00:00+01:00|Principal',
    'S|2026-12-30T23:30:00+01:00|2026-12-31T03:00:00+01:00|Dormido',
    'S|2026-12-31T03:00:00+01:00|2026-12-31T03:20:00+01:00|Despierto',
    'S|2026-12-31T03:20:00+01:00|2026-12-31T06:20:00+01:00|REM',
    'S|2026-12-31T16:00:00+01:00|2026-12-31T16:40:00+01:00|Dormido',
  ].join('\n'));
  assert.deepEqual(JSON.parse(JSON.stringify(d)), { '2026-12-31': { pasos: 0, sueno: { min: 420, ini: '23:00', fin: '06:20' } } });
});

test('pasos: admite formatos y una lectura parcial no pisa a otra mayor', () => {
  const b = backend(), { numero_ } = b.ctx;
  assert.deepEqual(['5240', '5240,7', '5.240', '12,345', '812.345', ''].map(numero_), [5240, 5240.7, 5240, 12345, 812.345, 0]);
  const t = (n) => b.post({ action: 'salud', datos: `P|${b.hoy}T00:00:00+01:00|${n}` });
  t(5000); t(3000);
  assert.equal(b.get().salud[b.hoy].pasos, 5000);
  assert.match(t(''), /Sin datos/);
});

test('semana: excluye hoy en pasos y agua, y cuenta días de entreno', () => {
  const d = {
    agua: { '2026-12-28': 1000, '2026-12-29': 2000, '2026-12-31': 125 },
    entrenos: [{ dia: '2026-12-29' }, { dia: '2026-12-29' }, { dia: '2026-12-31' }],
    salud: { '2026-12-28': { pasos: 6000, sueno: 400 }, '2026-12-31': { pasos: 10, sueno: 440 } },
  };
  assert.deepEqual(semana(d, lunes('2026-12-31'), '2026-12-31'), { agua: 1500, pasos: 6000, sueno: 420, entrenos: 2 });
});

test('media de sueño: últimas 14 noches y al menos 3', () => {
  const s = { '2026-12-31': { sueno: 400 }, '2026-12-30': { sueno: 420 }, '2026-12-01': { sueno: 90 } };
  assert.equal(mediaSueno(s, '2026-12-31'), null);
  s['2026-12-29'] = { sueno: 440 };
  assert.equal(mediaSueno(s, '2026-12-31'), 420);
});

test('enlaces de conexión: solo Apps Script y con clave', () => {
  const url = 'https://script.google.com/macros/s/AB_c-1/exec';
  assert.deepEqual(leerEnlace(`${url}?action=salud&token=k1`), { url, token: 'k1' });
  assert.equal(leerEnlace('https://malo.example/macros/s/AB/exec?token=k1'), null);
  const c = (d) => '#c=' + Buffer.from(JSON.stringify(d)).toString('base64url');
  assert.deepEqual(leerInstalacion(c({ url, token: 'k1', entrenoUrl: url })), { url, token: 'k1', entrenoUrl: url });
  assert.equal(leerInstalacion(c({ url, token: 'k1', entrenoUrl: 'javascript:1' })).entrenoUrl, '');
  assert.equal(leerInstalacion(c({ url: 'https://malo.example', token: 'k1' })), null);
  assert.equal(leerInstalacion('#otra'), null);
});
