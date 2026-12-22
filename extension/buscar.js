// Búsqueda tolerante a errores de tipeo. Se usa en la página y en las pruebas.
const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’´`]/g, '').toLowerCase()
  .replace(/\bn\s*[°º.]?\s*(?=\d)/g, 'n'); // "N°5", "N 5" y "N5" son lo mismo

// Cantidad de letras cambiadas, agregadas, quitadas o cruzadas entre dos palabras.
function distancia(a, b) {
  let previa2 = [], previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      const igual = a[i - 1] === b[j - 1] ? 0 : 1;
      fila[j] = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + igual);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) fila[j] = Math.min(fila[j], previa2[j - 2] + 1);
    }
    previa2 = previa; previa = fila;
  }
  return previa[b.length];
}

function crearBuscador(textos) {
  const entradas = textos.map(t => { const p = plano(t); return { p, junto: p.replace(/[^a-z0-9]/g, '') }; });
  const vocabulario = new Map();
  for (const { p } of entradas) for (const w of new Set(p.split(/[^a-z0-9]+/))) if (w.length > 2) vocabulario.set(w, (vocabulario.get(w) || 0) + 1);
  // "goodgirl" también encuentra "good girl"; con palabras cortas daría falsos aciertos.
  const tiene = (e, w) => e.p.includes(w) || w.length > 4 && e.junto.includes(w);

  function corregir(w) {
    if (w.length < 4 || /\d/.test(w)) return null;
    const cuantos = entradas.filter(e => tiene(e, w)).length;
    if (cuantos > 2) return null;
    let mejor = null, menor = w.length > 5 ? 2 : 1, usos = cuantos;
    for (const [v, n] of vocabulario) {
      if (Math.abs(v.length - w.length) > menor) continue;
      const d = distancia(w, v);
      if (d && (d < menor || d === menor && n > usos)) { mejor = v; menor = d; usos = n; }
    }
    return mejor;
  }

  return consulta => {
    const correcciones = [];
    const palabras = plano(consulta).split(/\s+/).filter(Boolean).map(w => {
      const c = corregir(w);
      if (c) correcciones.push([w, c]);
      return c ? [w, c] : [w];
    });
    return { correcciones, coincide: i => palabras.every(ops => ops.some(w => tiene(entradas[i], w))) };
  };
}
if (typeof module !== 'undefined') module.exports = { crearBuscador, distancia };
