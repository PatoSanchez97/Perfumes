// Prepara los datos de la extensión: junta lo que la página muestra separado y busca con qué comparar los combos.
import { claveNombre, distintoSexo, mililitros, tipo } from './agrupar.mjs';

const porPrecio = (a, b) => a.precio - b.precio;
const mismaPlata = (a, b) => Math.max(a, b) / Math.min(a, b) < 2.5;

// Filas: [ids, marca, nombre, ofertas, ml, número de fila del perfume solo si es un combo con regalo].
export function paraExtension(perfumes) {
  const grupos = [], porNombre = new Map();
  for (const p of perfumes) {
    const clave = p.ml && p.tipo !== 'set' ? claveNombre(p) : null;
    // El mismo perfume puede tener dos códigos de barras, por ejemplo si cambió el envase.
    const igual = clave && porNombre.get(clave)?.find(g => g.every(q => !distintoSexo(p, q)) && mismaPlata(g[0].ofertas[0].precio, p.ofertas[0].precio));
    if (igual) { igual.push(p); continue; }
    const g = [p];
    grupos.push(g);
    if (clave) (porNombre.get(clave) ?? porNombre.set(clave, []).get(clave)).push(g);
  }
  const numero = new Map(grupos.map((g, i) => [g, i]));
  const base = p => {
    const [solo, ...extras] = p.nombre.split('+'), ml = mililitros(solo);
    // Si lo que se suma tiene más de 15 ml ya no es un regalo, son dos perfumes.
    if (p.tipo !== 'set' || !extras.length || !ml || mililitros(extras.join('+')) > 15) return undefined;
    const hay = porNombre.get(claveNombre({ marca: p.marca, nombre: solo, tipo: tipo(solo), ml }))?.filter(g => !distintoSexo(p, g[0]));
    return hay?.length ? numero.get(hay.sort((a, b) => b.flatMap(q => q.ofertas).length - a.flatMap(q => q.ofertas).length)[0]) : undefined;
  };
  return grupos.map(g => {
    const ofertas = g.flatMap(p => p.ofertas).sort(porPrecio).map(o => [o.tienda, o.precio, o.url]);
    return [g.map(p => p.id), g[0].marca, g[0].nombre, ofertas, g[0].ml, base(g[0])];
  });
}
