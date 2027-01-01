// Widget «Panel» para Scriptable (iPhone). Instalación: panel/README.md, apartado 4.
// Página entera (4×6) con iOS 27 o posterior; también vale en tamaño grande.

const FONDO = 'cielo'; // 'cielo', o 'transparente' para ver tu fondo de pantalla (iOS 27.2 o posterior)
const META = { agua: 2000, pasos: 7000, entrenos: 3 };
const VASO = 125;
const PANEL = 'https://wanlida02.github.io/Salud/panel/';
const PLANIFICADOR = 'https://wanlida02.github.io/mi-planificador/';
const CLAVE = 'panel.conexion';

const ACENTO = '#ff9a70', TINTE = '#061626', BLANCO = '#ffffff';
const col = (hex, a = 1) => new Color(hex, a);

/* ================= Fechas y cálculos ================= */
const pad = (n) => String(n).padStart(2, '0');
const clave = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const sumar = (dia, n) => { const [y, m, d] = dia.split('-').map(Number); return clave(new Date(y, m - 1, d + n)); };
const indice = (dia) => { const [y, m, d] = dia.split('-').map(Number); return (new Date(y, m - 1, d).getDay() + 6) % 7; };
const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
const hora = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/* ================= Datos ================= */
const fm = FileManager.local();
const archivo = fm.joinPath(fm.documentsDirectory(), 'panel-widget.json');
const leerMemoria = () => { try { return JSON.parse(fm.readString(archivo)); } catch (e) { return {}; } };
const guardarMemoria = (m) => fm.writeString(archivo, JSON.stringify(m));

async function pedir(c, body) {
  const r = new Request(body ? c.url : `${c.url}?token=${encodeURIComponent(c.token)}`);
  r.timeoutInterval = 12;
  if (body) {
    r.method = 'POST';
    r.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    r.body = JSON.stringify({ token: c.token, ...body });
  }
  const j = JSON.parse(await r.loadString());
  if (!j.ok) throw new Error(j.error || 'Respuesta no válida');
  return j;
}

/** Atiende el botón pulsado, manda lo pendiente y devuelve lo que hay que dibujar. */
async function preparar(c, accion) {
  const m = leerMemoria();
  m.cola = m.cola || [];
  if (accion === 'beber') {
    const x = { action: 'beber', id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ts: new Date().toISOString(), ml: VASO };
    m.cola.push(x);
    m.ultimo = x;
  } else if (accion === 'deshacer' && m.ultimo) {
    m.cola.push({ ...m.ultimo, action: 'borrar' });
    m.ultimo = null;
  }
  guardarMemoria(m); // si algo falla, no se pierde: el id evita duplicados al reintentar
  let fallo = '';
  try {
    let j = null;
    while (m.cola.length) { j = await pedir(c, m.cola[0]); m.cola.shift(); m.datos = j; guardarMemoria(m); }
    m.datos = j || await pedir(c);
    m.recibido = new Date().toISOString();
  } catch (e) { fallo = m.recibido ? 'Sin conexión, datos de ' + hora(m.recibido) : 'Sin conexión'; }
  guardarMemoria(m);
  return { m, fallo };
}

function calcular({ m, fallo }) {
  const d = m.datos || {}, hoy = clave(new Date()), ini = sumar(hoy, -indice(hoy));
  const pend = m.cola.filter((x) => clave(new Date(x.ts)) === hoy).reduce((a, x) => a + (x.action === 'borrar' ? -x.ml : x.ml), 0);
  const hechos = new Set((d.entrenos || []).map((e) => e.dia));
  const siete = Array.from({ length: 7 }, (_, i) => sumar(hoy, i - 6));
  const noches = Array.from({ length: 14 }, (_, i) => ((d.salud || {})[sumar(hoy, -i)] || {}).sueno).filter((x) => x > 0);
  const media = noches.length >= 3 ? Math.round(noches.reduce((a, b) => a + b, 0) / noches.length) : null;
  return {
    fallo, hoy, ini, hechos, siete, media, plan: d.plan, leido: d.leido, salud: d.salud || {},
    agua: d.agua ? Math.max(0, (d.agua[hoy] || 0) + pend) : pend || null,
    semana: d.entrenos ? Array.from({ length: 7 }, (_, i) => sumar(ini, i)).filter((x) => x <= hoy && hechos.has(x)).length : null,
    deshacer: !!(m.ultimo && clave(new Date(m.ultimo.ts)) === hoy),
  };
}

/* ================= Dibujo ================= */
function lienzo(w, h, pinta) {
  const c = new DrawContext();
  c.size = new Size(w, h); c.opaque = false; c.respectScreenScale = true;
  pinta(c);
  return c.getImage();
}
function texto(c, t, x, y, w, px, { peso = 'regular', color = BLANCO, a = 1, al = 'Left' } = {}) {
  const f = { regular: Font.systemFont, medio: Font.semiboldSystemFont, cifra: Font.boldRoundedSystemFont }[peso];
  c.setFont(f.call(Font, px)); c.setTextColor(col(color, a)); c[`setTextAligned${al}`]();
  c.drawTextInRect(t, new Rect(x, y, w, px * 1.35));
}
function caja(c, x, y, w, h, r, color, a = 1) {
  const p = new Path(); p.addRoundedRect(new Rect(x, y, w, h), r, r);
  c.addPath(p); c.setFillColor(col(color, a)); c.fillPath();
}
function poligono(c, pts, color, a = 1) {
  const p = new Path(); p.move(new Point(...pts[0]));
  pts.slice(1).forEach((q) => p.addLine(new Point(...q)));
  p.closeSubpath(); c.addPath(p); c.setFillColor(col(color, a)); c.fillPath();
}
function linea(c, pts, ancho, color, a = 1) {
  const p = new Path(); p.move(new Point(...pts[0]));
  pts.slice(1).forEach((q) => p.addLine(new Point(...q)));
  c.addPath(p); c.setStrokeColor(col(color, a)); c.setLineWidth(ancho); c.strokePath();
}
const mezcla = (a, b, k) => '#' + [1, 3, 5].map((i) => {
  const p = parseInt(a.slice(i, i + 2), 16), q = parseInt(b.slice(i, i + 2), 16);
  return Math.round(p + (q - p) * k).toString(16).padStart(2, '0');
}).join('');

const CIELOS = [[7, '#060c1e', '#1b2c55'], [9, '#2b4674', '#9a5a72'], [18, '#155a9c', '#3a88c4'], [21, '#2b2960', '#b2564f'], [24, '#060c1e', '#1b2c55']];
function cielo(w, h) {
  const d = new Date(), t = d.getHours() + d.getMinutes() / 60, [, alto, bajo] = CIELOS.find((c) => t < c[0]);
  const noche = t < 7 || t >= 21, k = noche ? ((t + 3) % 24) / 10 : (t - 7) / 14;
  return lienzo(w, h, (c) => {
    c.opaque = true;
    for (let y = 0; y < h; y += 2) { c.setFillColor(col(mezcla(alto, bajo, Math.min(1, y / h / 0.75)))); c.fillRect(new Rect(0, y, w, 3)); }
    const punto = (x, y, r, color, a) => { c.setFillColor(col(color, a)); c.fillEllipse(new Rect(x - r, y - r, 2 * r, 2 * r)); };
    if (noche) for (let i = 0; i < 40; i++) punto((i * 97) % w, (i * 61) % (h * 0.6), i % 4 ? 0.8 : 1.4, BLANCO, 0.4 + (i % 3) * 0.25);
    const x = 30 + k * (w - 60), y = h * 0.3 - Math.sin(Math.PI * k) * h * 0.22;
    for (let r = 64; r > 24; r -= 4) punto(x, y, r, noche ? '#aebfe8' : '#ffd27a', 0.035);
    punto(x, y, 22, noche ? '#f2f5ff' : '#ffe9b0', 1);
    [[0.76, 0.05, 1.3, 0, '#0b2a44', 0.45], [0.83, 0.03, 1.7, 2, '#092238', 0.7], [0.9, 0.025, 1.2, 4, '#061827', 1]].forEach(([base, amp, f, fase, color, a]) => {
      const pts = Array.from({ length: 41 }, (_, i) => [(w * i) / 40, h * (base + amp * Math.sin((i / 40) * Math.PI * 2 * f + fase))]);
      poligono(c, [...pts, [w, h], [0, h]], color, a);
    });
  });
}

function vaso(c, x0, y0, w, h, ml) {
  const e = Math.min(w / 178, h / 222), ox = x0 + (w - 178 * e) / 2 - 22 * e, oy = y0 + (h - 222 * e) / 2 - 10 * e;
  const X = (x) => ox + x * e, Y = (y) => oy + y * e, semi = (y) => 72 - ((y - 24) * 20) / 196;
  const elipse = (cx, cy, rx, ry, color, a) => { c.setFillColor(col(color, a)); c.fillEllipse(new Rect(X(cx - rx), Y(cy - ry), 2 * rx * e, 2 * ry * e)); };
  const fondo = (y, q) => y + 8 * Math.sqrt(Math.max(0, 1 - q * q)); // base curva
  elipse(108, 224, 70, 9, '#000000', 0.25);
  poligono(c, [[28, 24], [48, 216], ...[-0.6, -0.2, 0.2, 0.6].map((q) => [100 + 52 * q, fondo(216, q)]), [152, 216], [172, 24]].map(([a, b]) => [X(a), Y(b)]), BLANCO, 0.12);
  if (ml > 0) {
    const y = 212 - (172 * Math.min(ml, META.agua)) / META.agua, arriba = semi(y) - 5, abajo = semi(214) - 6, N = 26;
    const tono = (k) => (k < 0.3 ? mezcla('#0b5fae', '#4db4ff', k / 0.3) : k < 0.65 ? mezcla('#4db4ff', '#1f86dd', (k - 0.3) / 0.35) : mezcla('#1f86dd', '#0a4f95', (k - 0.65) / 0.35));
    for (let i = 0; i < N; i++) { // tiras verticales: imitan el degradado del cristal
      const a = (i / N) * 2 - 1, b = Math.min(1, ((i + 1.15) / N) * 2 - 1);
      poligono(c, [[100 + arriba * a, y], [100 + abajo * a, fondo(212, a)], [100 + abajo * b, fondo(212, b)], [100 + arriba * b, y]].map(([p, q]) => [X(p), Y(q)]), tono(i / N));
    }
    elipse(100, y, arriba, arriba * 0.15, '#9bdcff', 1);
    elipse(92, y - 1, arriba * 0.6, arriba * 0.07, '#d8f2ff', 0.7);
  }
  linea(c, [[44, 44], [58, 196]].map(([a, b]) => [X(a), Y(b)]), 5 * e, BLANCO, 0.45);
  linea(c, [[28, 24], [48, 216], ...[-0.8, -0.4, 0, 0.4, 0.8].map((q) => [100 + 52 * q, fondo(216, q)]), [152, 216], [172, 24]].map(([a, b]) => [X(a), Y(b)]), 2 * e, BLANCO, 0.65);
  c.setStrokeColor(col(BLANCO, 0.9)); c.setLineWidth(2.5 * e); c.strokeEllipse(new Rect(X(28), Y(13), 144 * e, 22 * e));
  [0.25, 0.5, 0.75, 1].forEach((q) => {
    const y = 212 - 172 * q, l = 100 + semi(y);
    linea(c, [[X(l - 16), Y(y)], [X(l - 6), Y(y)]], 1.5 * e, BLANCO);
    if (q === 0.5 || q === 1) texto(c, `${String(Math.round(META.agua * q / 100) / 10).replace('.', ',')} L`, X(l + 6), Y(y) - 9, 34, 12);
  });
}

/** Anillo con los entrenos hechos sobre el objetivo de la semana. */
function aro(c, d, cx, cy, r) {
  const k = Math.min(1, (d.semana || 0) / META.entrenos);
  const arco = (a) => Array.from({ length: 61 }, (_, i) => { const t = -Math.PI / 2 + (2 * Math.PI * a * i) / 60; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  linea(c, arco(1), 9, BLANCO, 0.2);
  if (k) linea(c, arco(k), 9, ACENTO);
  texto(c, d.semana === null ? '–' : `${d.semana}/${META.entrenos}`, cx - r, cy - 15, 2 * r, 22, { peso: 'cifra', al: 'Center' });
}

const durar = (m) => `${Math.floor(m / 60)} h ${pad(m % 60)}`;
const PINTAR = {
  entrenos: (d) => (c, w, h) => {
    aro(c, d, h / 2 + 2, h / 2, h / 2 - 17);
    const x0 = h + 6, g = 4, l = (w - x0 - 12 - 6 * g) / 7, y = 33, alto = h - y - 29, f = META.entrenos - d.semana;
    texto(c, 'Entrenos', x0, 9, 90, 14, { peso: 'medio' });
    texto(c, d.semana === null ? '' : f > 0 ? `${f === 1 ? 'Falta' : 'Faltan'} ${f}` : 'Cumplida', w - 92, 10, 80, 12, { al: 'Right' });
    LETRAS.forEach((letra, i) => {
      const dia = sumar(d.ini, i), x = x0 + i * (l + g), ok = d.hechos.has(dia);
      if (dia === d.hoy) { caja(c, x - 2, y - 2, l + 4, alto + 4, 9, BLANCO); caja(c, x, y, l, alto, 7, TINTE); }
      caja(c, x, y, l, alto, 7, ok ? ACENTO : BLANCO, ok ? 1 : dia > d.hoy ? 0.08 : 0.18);
      texto(c, letra, x, y + alto / 2 - 9, l, 13, { peso: 'medio', al: 'Center', color: ok ? '#1b1310' : BLANCO });
    });
    const toca = d.plan && d.plan[indice(d.hoy)];
    texto(c, !d.plan ? '' : d.hechos.has(d.hoy) ? 'Entreno de hoy hecho' : toca ? 'Hoy: ' + toca : d.plan.every((x) => !x) ? 'Tu plan está vacío' : 'Hoy, descanso', x0, h - 24, w - x0 - 8, 12);
  },
  anillo: (d) => (c, w, h) => {
    texto(c, 'Semana', 0, 9, w, 14, { peso: 'medio', al: 'Center' });
    aro(c, d, w / 2, h / 2 + 2, Math.min(w - 30, h - 74) / 2);
    const f = META.entrenos - d.semana;
    texto(c, d.semana === null ? '' : f > 0 ? `${f === 1 ? 'Falta' : 'Faltan'} ${f}` : 'Cumplida', 0, h - 25, w, 12, { al: 'Center' });
  },
  pasos: (d) => (c, w, h) => {
    const s = d.salud[d.hoy], p = s && s.pasos;
    texto(c, 'Pasos', 12, 9, w, 14, { peso: 'medio' });
    texto(c, p ? num(p) : '–', 12, 25, w - 14, 24, { peso: 'cifra' });
    texto(c, p && d.leido ? `de ${num(META.pasos)}, a las ${hora(d.leido)}` : d.leido ? 'Sin lectura hoy' : 'Falta el atajo', 12, 55, w - 16, 11.5);
    const y0 = 75, alto = h - y0 - 23, paso = (w - 24) / 7, v = d.siete.map((x) => (d.salud[x] && d.salud[x].pasos) || 0), tope = Math.max(META.pasos, ...v);
    v.forEach((n, i) => {
      const x = 12 + i * paso + (paso - 11) / 2, a = (alto * n) / tope;
      caja(c, x, y0, 11, alto, 5, '#000000', 0.28);
      if (n) caja(c, x, y0 + alto - Math.max(a, 8), 11, Math.max(a, 8), 5, i === 6 ? ACENTO : BLANCO);
      texto(c, LETRAS[indice(d.siete[i])], x - 6, h - 20, 23, 11, { al: 'Center' });
    });
  },
  sueno: (d) => (c, w, h) => {
    const s = d.salud[d.hoy];
    texto(c, 'Sueño', 12, 9, w, 14, { peso: 'medio' });
    texto(c, s && s.sueno ? durar(s.sueno) : '–', 12, 25, w - 14, 24, { peso: 'cifra' });
    texto(c, !d.leido ? 'Falta el atajo' : d.media ? 'Media ' + durar(d.media) : 'Sin datos de anoche', 12, 56, w - 16, 12);
  },
  agua: (d) => (c, w, h) => {
    texto(c, 'Agua', 12, 9, w, 14, { peso: 'medio' });
    texto(c, d.agua === null ? '–' : num(d.agua) + ' ml', 12, 25, w - 14, 24, { peso: 'cifra' });
    texto(c, d.agua >= META.agua ? 'Objetivo cumplido' : `de ${num(META.agua)} ml`, 12, 55, w - 16, 11.5);
    vaso(c, 8, 76, w - 16, h - 84, d.agua || 0);
  },
};

/* ================= Widget ================= */
// Ancho y altos (mediano, grande) por ancho de pantalla. El de página entera mide 2 × grande − mediano.
const TAMANOS = { 375: [329, 155, 345], 390: [338, 158, 354], 393: [338, 158, 354], 402: [342, 162, 358], 414: [360, 169, 379], 428: [364, 170, 382], 430: [364, 170, 382], 440: [364, 170, 382] };
function medidas(entera) {
  const s = Device.screenSize(), a = Math.min(s.width, s.height);
  const k = Object.keys(TAMANOS).map(Number).reduce((m, x) => (Math.abs(x - a) < Math.abs(m - a) ? x : m));
  const [w, medio, grande] = Math.max(s.width, s.height) < 700 ? [321, 148, 324] : TAMANOS[k];
  return [w, entera ? 2 * grande - medio : grande];
}

function crear(d, entera, entrenoUrl) {
  const [W, H] = medidas(entera), g = 8, M = 12, w = W - 2 * M, h = H - 2 * M;
  const wd = new ListWidget();
  wd.setPadding(M, M, M, M);
  if (FONDO === 'transparente') wd.backgroundStyle = 'transparent'; else wd.backgroundImage = cielo(W, H);
  wd.refreshAfterDate = new Date(Date.now() + 20 * 60 * 1000);
  const col1 = wd.addStack(); col1.layoutVertically(); col1.spacing = g;
  const fila = (p) => { const f = p.addStack(); f.layoutHorizontally(); f.spacing = g; return f; };
  const columna = (p) => { const f = p.addStack(); f.layoutVertically(); f.spacing = g; return f; };
  const tarjeta = (p, tw, th, pinta, { url, accion, titulo, fondo = TINTE, a = 0.55, r = 20 } = {}) => {
    const s = p.addStack();
    s.size = new Size(tw, th); s.cornerRadius = r; s.backgroundColor = col(fondo, a);
    s.borderColor = col(BLANCO, 0.15); s.borderWidth = 1;
    const im = s.addImage(lienzo(tw, th, (c) => pinta(c, tw, th)));
    im.imageSize = new Size(tw, th);
    if (accion) s.setAction(titulo, { id: accion }); else if (url) s.url = url;
  };
  const rotulo = (t, color = BLANCO) => (c, tw, th) => texto(c, t, 0, (th - 19) / 2, tw, tw < 78 ? 12 : 14, { peso: 'medio', al: 'Center', color });
  const beber = { accion: 'beber', titulo: 'Apuntar 125 ml de agua' };

  const teclas = (p, alto) => {
    const t = [['Planificador', { url: PLANIFICADOR, a: 0.85, r: 16 }]];
    if (entrenoUrl) t.push(['Entreno', { url: entrenoUrl, a: 0.85, r: 16 }]);
    if (d.deshacer) t.push(['Deshacer', { accion: 'deshacer', titulo: 'Deshacer el último vaso', a: 0.85, r: 16 }]);
    t.push(['+125 ml', { ...beber, fondo: ACENTO, a: 1, r: 16 }]);
    const f = fila(p), tw = (w - (t.length - 1) * g) / t.length;
    t.forEach(([n, o]) => tarjeta(f, tw, alto, rotulo(n, o.fondo ? '#1b1310' : BLANCO), o));
  };

  if (d.fallo) {
    const s = col1.addStack(); s.size = new Size(w, 14);
    const t = s.addText(d.fallo); t.font = Font.systemFont(11); t.textColor = col(BLANCO); t.lineLimit = 1;
  }
  const util = h - (d.fallo ? 14 + g : 0), mitad = (w - g) / 2, tecla = 42;
  const a1 = entera ? 106 : 0;
  if (entera) tarjeta(col1, w, a1, PINTAR.entrenos(d), { url: PANEL });
  teclas(col1, tecla);
  const resto = util - tecla - g - (entera ? a1 + g : 0), f = fila(col1), izq = columna(f), bajo = entera ? 82 : (resto - g) / 2;
  tarjeta(izq, mitad, resto - g - bajo, PINTAR.pasos(d), { url: PANEL });
  tarjeta(izq, mitad, bajo, entera ? PINTAR.sueno(d) : PINTAR.anillo(d), { url: PANEL });
  tarjeta(f, mitad, resto, PINTAR.agua(d), beber);
  return wd;
}

function aviso(t) {
  const wd = new ListWidget(); wd.backgroundColor = col('#155a9c');
  const x = wd.addText(t); x.font = Font.systemFont(15); x.textColor = col(BLANCO);
  return wd;
}

/* ================= Conexión ================= */
const conexion = () => (Keychain.contains(CLAVE) ? JSON.parse(Keychain.get(CLAVE)) : null);
/** Acepta el enlace que da «Copiar enlace para Atajos» en los Ajustes del panel. */
function interpretar(t) {
  const m = /^(https:\/\/script\.google\.com\/\S+?\/exec)\?\S*token=([^&\s]+)/.exec((t || '').trim());
  return m ? { url: m[1], token: decodeURIComponent(m[2]) } : null;
}
async function configurar(c) {
  const a = new Alert();
  a.title = 'Conectar el widget';
  a.message = 'Pega el enlace que copia el botón «Copiar enlace para Atajos» de los Ajustes del panel. La dirección de la app Entreno es opcional.';
  a.addTextField('Enlace del panel', c ? '' : (interpretar(Pasteboard.pasteString()) ? Pasteboard.pasteString() : ''));
  a.addTextField('Dirección de Entreno', (c && c.entreno) || '');
  a.addAction('Guardar'); a.addCancelAction('Cancelar');
  if (await a.presentAlert() === -1) return c;
  const n = interpretar(a.textFieldValue(0)) || c, entreno = a.textFieldValue(1).trim();
  if (!n) { const e = new Alert(); e.title = 'Ese enlace no sirve'; e.message = 'Debe empezar por https://script.google.com y llevar la clave.'; e.addAction('Entendido'); await e.presentAlert(); return null; }
  const nuevo = { url: n.url, token: n.token, entreno: /^https:\/\//.test(entreno) ? entreno : '' };
  Keychain.set(CLAVE, JSON.stringify(nuevo));
  return nuevo;
}

async function principal() {
  let con = conexion();
  if (!config.runsInWidget) {
    let editar = !con;
    if (con) {
      const a = new Alert(); a.title = 'Panel'; a.addAction('Ver el widget'); a.addAction('Cambiar la conexión'); a.addCancelAction('Cerrar');
      const r = await a.presentAlert();
      if (r === -1) return;
      editar = r === 1;
    }
    if (editar) con = await configurar(con);
  }
  let w;
  if (!con) w = aviso('Abre Scriptable y ejecuta «Panel» para conectarlo.');
  else if (config.runsInWidget && !['large', 'extraLargePortrait'].includes(config.widgetFamily)) w = aviso('Elige el tamaño grande o el de página entera.');
  else {
    const entera = config.runsInWidget ? config.widgetFamily === 'extraLargePortrait' : parseFloat(Device.systemVersion()) >= 27;
    w = crear(calcular(await preparar(con, args.widgetAction && args.widgetAction.id)), entera, con.entreno);
    if (!config.runsInWidget) await (entera ? w.presentExtraLargePortrait() : w.presentLarge());
  }
  Script.setWidget(w);
}

await principal();
Script.complete();
