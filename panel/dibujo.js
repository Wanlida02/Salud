// Dibujos del panel: cielo según la hora, vaso de agua y noches de sueño.
const CIELOS = [ // hasta qué hora, color de arriba, color del horizonte
  [7, '#060c1e', '#1b2c55'], [9, '#2b4674', '#9a5a72'], [18, '#155a9c', '#3a88c4'], [21, '#2b2960', '#b2564f'], [24, '#060c1e', '#1b2c55'],
];

/** Pinta el cielo y devuelve su color superior (para la barra de estado). */
export function cielo(el, ahora) {
  const h = ahora.getHours() + ahora.getMinutes() / 60;
  const [, alto, bajo] = CIELOS.find((c) => h < c[0]);
  const noche = h < 7 || h >= 21;
  const k = noche ? ((h + 3) % 24) / 10 : (h - 7) / 14; // recorrido del sol o la luna, de 0 a 1
  const x = 40 + k * 310, y = 250 - Math.sin(Math.PI * k) * 190;
  const estrellas = noche ? Array.from({ length: 45 }, (_, i) =>
    `<circle cx="${(i * 97) % 390}" cy="${(i * 61) % 470}" r="${i % 4 ? 0.8 : 1.5}" fill="#fff" opacity="${0.4 + (i % 3) * 0.25}"/>`).join('') : '';
  el.style.background = `linear-gradient(${alto}, ${bajo} 75%)`;
  el.innerHTML = `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMax slice"><defs><radialGradient id="astro">
    <stop offset=".25" stop-color="${noche ? '#f2f5ff' : '#ffe9b0'}"/><stop offset=".3" stop-color="${noche ? '#aebfe8' : '#ffd27a'}" stop-opacity=".4"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient></defs>${estrellas}<circle cx="${x}" cy="${y}" r="90" fill="url(#astro)"/>
    <path d="M-400 640Q-200 540 0 610T200 590T420 620T800 560V900H-400Z" fill="#0b2a44" opacity=".45"/>
    <path d="M-400 700Q-180 620 40 690T300 670T800 690V900H-400Z" fill="#092238" opacity=".7"/>
    <path d="M-400 770Q-100 700 120 760T430 740T800 770V900H-400Z" fill="#061827"/></svg>`;
  return alto;
}

const ancho = (y) => 72 - ((y - 24) * 20) / 196; // semianchura del vaso a la altura y
const altura = (ml, meta) => 212 - (172 * Math.min(ml, meta)) / meta;

/** Vaso lleno hasta `ml`; `ola` (-1 a 1) inclina la superficie. */
export function vaso(el, ml, meta, ola) {
  const y = altura(ml, meta), w = ancho(y) - 5, o = ola * 6, f = ancho(214) - 6;
  const giro = `transform="rotate(${-ola * 4.5} 100 ${y})"`;
  const marcas = [0.25, 0.5, 0.75, 1].map((q) => {
    const yy = altura(meta * q, meta), l = 100 + ancho(yy);
    const rotulo = q * 2 % 1 ? '' : (meta * q / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' L';
    return `<path d="M${l - 16} ${yy}H${l - 6}" stroke="#fff" stroke-width="1.5"/><text x="${l + 7}" y="${yy + 5}" fill="#fff" font-size="16">${rotulo}</text>`;
  }).join('');
  el.innerHTML = `<svg viewBox="22 8 178 228" aria-hidden="true"><defs>
    <linearGradient id="liquido"><stop stop-color="#0b5fae"/><stop offset=".3" stop-color="#4db4ff"/><stop offset=".65" stop-color="#1f86dd"/><stop offset="1" stop-color="#0a4f95"/></linearGradient>
    <linearGradient id="cristal"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".12" stop-color="#fff" stop-opacity=".1"/><stop offset=".85" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".4"/></linearGradient></defs>
    <ellipse cx="108" cy="224" rx="72" ry="10" opacity=".25"/><path d="M28 24L48 216Q100 234 152 216L172 24Z" fill="url(#cristal)"/>
    ${ml > 0 ? `<path d="M${100 - w} ${y + o}L${100 - f} 214Q100 228 ${100 + f} 214L${100 + w} ${y - o}Z" fill="url(#liquido)" opacity=".93"/>
    <ellipse cx="100" cy="${y}" rx="${w}" ry="${w * 0.15}" ${giro} fill="#9bdcff"/><ellipse cx="92" cy="${y - 1}" rx="${w * 0.6}" ry="${w * 0.07}" ${giro} fill="#d8f2ff" opacity=".7"/>` : ''}
    <path d="M44 44L58 196" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".5"/><path d="M56 48L62 110" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".45"/>
    <ellipse cx="100" cy="24" rx="72" ry="11" fill="none" stroke="#fff" stroke-width="2.5" opacity=".9"/><path d="M28 24L48 216Q100 234 152 216L172 24" fill="none" stroke="#fff" stroke-width="2" opacity=".65"/>${marcas}</svg>`;
}

/** Una barra por noche, desde que te duermes hasta que te despiertas: se ve si el horario es regular. */
export function noches(el, dias) {
  const min = (t) => { const [h, m] = t.split(':').map(Number); return (h * 60 + m + 720) % 1440; }; // desde mediodía
  const xs = dias.map((d) => (d?.acostado && d?.despertado ? [min(d.acostado), min(d.despertado)] : null));
  const v = xs.filter((x) => x && x[1] > x[0]);
  el.toggleAttribute('hidden', !v.length);
  if (!v.length) return;
  const a = Math.min(...v.map((x) => x[0])), b = Math.max(...v.map((x) => x[1])), esc = (m) => 2 + ((m - a) * 62) / (b - a);
  el.setAttribute('aria-label', 'Horario de sueño: ' + dias.filter((d) => d?.acostado).map((d) => `${d.acostado} a ${d.despertado}`).join(', '));
  el.innerHTML = xs.map((x, i) => (x && x[1] > x[0]
    ? `<rect x="${i * 20 + 5}" y="${esc(x[0])}" width="10" height="${esc(x[1]) - esc(x[0])}" rx="5" fill="${i === 6 ? '#ff9a70' : '#fff'}" opacity="${i === 6 ? 1 : 0.6}"/>` : '')).join('');
}
