// historial: { "tienda|sku": [[día, precio], ...] }. Solo guarda los días en que el precio cambió.
export function anotar(historial, dia, ofertas) {
  for (const o of ofertas) {
    const h = historial[o.tienda + '|' + o.sku] ??= [];
    if (h.at(-1)?.[0] === dia) h.pop();
    if (h.at(-1)?.[1] !== o.precio) h.push([dia, o.precio]);
    o.hist = h;
  }
}

// Solo cuenta si la tienda que hoy tiene el mejor precio lo bajó en los últimos 7 días
// y quedó por debajo de lo que costaba antes en la tienda más barata.
export function bajaReciente(ofertas, hoy) {
  const h = ofertas[0].hist, [dia, precio] = h.at(-1);
  if (h.length < 2 || Date.parse(hoy) - Date.parse(dia) > 7 * 864e5) return undefined;
  const antes = Math.min(...ofertas.map(o => o.hist.findLast(x => x[0] < dia)?.[1] ?? Infinity));
  return precio < antes ? { antes, dia, pct: Math.round((1 - precio / antes) * 100) } : undefined;
}
