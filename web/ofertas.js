// Lo usan la página y seo.mjs, para que Google lea las mismas ofertas que ven las personas.
// Contra la tienda del medio y no contra la más cara, para que un revendedor exagerado no infle la diferencia.
const brecha = p => 1 - p.ofertas[0].precio / p.ofertas[p.ofertas.length >> 1].precio;

// El descuento más cuánto más barato está que en la tienda del medio, y si bajó hoy, también esa baja.
// Pide 3 tiendas para que el descuento se pueda contrastar, y hasta 2 por marca para que haya variedad.
function ofertasDelDia(perfumes, fecha) {
  const hoy = new Date(fecha).toLocaleDateString('sv', { timeZone: 'America/Argentina/Buenos_Aires' });
  const puntaje = p => p.desc + 100 * brecha(p) + (p.baja?.dia === hoy ? p.baja.pct : 0);
  const usadas = {};
  return perfumes.filter(p => p.tipo === 'perfume' && p.desc && p.ofertas.length > 2).sort((a, b) => puntaje(b) - puntaje(a))
    .filter(p => (usadas[p.marca] = (usadas[p.marca] ?? 0) + 1) <= 2).slice(0, 8);
}
if (typeof module !== 'undefined') module.exports = { brecha, ofertasDelDia };
