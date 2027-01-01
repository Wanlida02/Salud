// Cálculos del panel, sin tocar la página (se prueban en tests/).
const pad = (n) => String(n).padStart(2, '0');
export const clave = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const sumar = (dia, n) => { const [y, m, d] = dia.split('-').map(Number); return clave(new Date(y, m - 1, d + n)); };
export const indiceSemana = (dia) => { const [y, m, d] = dia.split('-').map(Number); return (new Date(y, m - 1, d).getDay() + 6) % 7; };
export const lunes = (dia) => sumar(dia, -indiceSemana(dia));

const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Duración media del sueño en las últimas 14 noches. Pide al menos 3 para no dar una media engañosa. */
export function mediaSueno(salud, hoy) {
  const xs = Array.from({ length: 14 }, (_, i) => salud?.[sumar(hoy, -i)]?.sueno).filter((x) => x > 0);
  return xs.length < 3 ? null : Math.round(media(xs));
}

/** Resumen de la semana que empieza en `ini`. Agua y pasos no cuentan hoy, que está a medias. */
export function semana(d, ini, hoy) {
  const dias = Array.from({ length: 7 }, (_, i) => sumar(ini, i)).filter((x) => x <= hoy);
  const cerrados = dias.filter((x) => x < hoy);
  const val = (xs) => xs.filter((x) => x > 0);
  return {
    agua: d.agua ? media(val(cerrados.map((x) => d.agua[x]))) : null,
    pasos: d.salud ? media(val(cerrados.map((x) => d.salud[x]?.pasos))) : null,
    sueno: d.salud ? media(val(dias.map((x) => d.salud[x]?.sueno))) : null,
    entrenos: d.entrenos ? new Set(d.entrenos.map((e) => e.dia).filter((x) => dias.includes(x))).size : null,
  };
}
