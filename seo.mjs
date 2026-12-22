// Deja contenido que Google pueda leer sin datos.js: solo procesa los primeros 2 MB de cada archivo y ese pesa más.
// Completa index.html, crea una página por marca y el sitemap. Uso: node seo.mjs [carpeta] (modifica la carpeta; por defecto web)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ofertas from './web/ofertas.js';

const SITIO = 'https://frasquito.pages.dev/', MINIMO = 10, TOPE = 60;
const carpeta = process.argv[2] ?? 'web';
const { perfumes, fecha } = JSON.parse(readFileSync(`${carpeta}/datos.js`, 'utf8').slice('window.DATOS='.length));
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const pesos = n => '$\u00a0' + n.toLocaleString('es-AR');
const dia = new Date(fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f'’´`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const tarjeta = (p, raiz) => `<article><a class="tarjeta" href="${raiz}#p=${encodeURIComponent(p.id)}">
  <img src="${esc(p.img)}" alt="${esc(p.marca + ' ' + p.nombre)}" loading="lazy">
  <span class="marca">${esc(p.marca)}</span><span class="nombre">${esc(p.nombre)}</span>
  <span class="lista">${p.desc ? pesos(p.lista) : ''}</span>
  <span class="precio">${pesos(p.ofertas[0].precio)}${p.desc ? ` <b>${p.desc}% menos</b>` : ''}</span>
  <span class="donde">en ${esc(p.ofertas[0].tienda)}</span>
  <span class="pie">${p.ofertas.length > 1 ? `${p.ofertas.length} tiendas, hasta ${pesos(p.ofertas.at(-1).precio)}` : 'Solo en esta tienda'}</span></a></article>`;

const porMarca = Map.groupBy(perfumes, p => p.marca);
const marcas = [...porMarca].filter(([, ps]) => ps.length >= MINIMO).map(([marca, ps]) => ({ marca, ps, slug: slug(marca) }))
  .sort((a, b) => a.marca.localeCompare(b.marca, 'es'));
if (new Set(marcas.map(m => m.slug)).size !== marcas.length) throw new Error('Dos marcas quedaron con la misma dirección');
const enlaces = raiz => marcas.map(m => `<a href="${raiz}marca/${m.slug}">${esc(m.marca)}</a>`).join(' ');

let inicio = readFileSync(`${carpeta}/index.html`, 'utf8');
const completar = (hueco, contenido) => {
  if (inicio.split(hueco).length !== 2) throw new Error(`index.html: no está una sola vez ${hueco}`);
  inicio = inicio.replace(hueco, () => hueco.replace('><', () => `>${contenido}<`));
};
const logo = inicio.match(/<a class="logo" href="\.\/">(.*?)<\/a>/)[1];
const tiendas = new Set(perfumes.flatMap(p => p.ofertas.map(o => o.tienda)));
completar('<p id="resumen"></p>', `Comparamos ${perfumes.length.toLocaleString('es-AR')} productos de ${tiendas.size} tiendas argentinas. Precios del ${dia}.`);
completar('<div id="ofertas" class="grilla"></div>', ofertas.ofertasDelDia(perfumes, fecha).map(p => tarjeta(p, './')).join(''));
completar('<p id="por-marca"></p>', enlaces(''));

mkdirSync(`${carpeta}/marca`, { recursive: true });
for (const { marca, ps, slug: s } of marcas) {
  const orden = ps.toSorted((a, b) => b.ofertas.length - a.ofertas.length || b.desc - a.desc);
  const enTiendas = [...new Set(ps.flatMap(p => p.ofertas.map(o => o.tienda)))];
  const desde = Math.min(...ps.map(p => p.ofertas[0].precio)), url = `${SITIO}marca/${s}`;
  const titulo = `Perfumes ${marca}: precios y ofertas en Argentina | Frasquito`;
  const resumen = `Compará precios de ${ps.length} productos ${marca} en ${enTiendas.length === 1 ? enTiendas[0] : enTiendas.length + ' tiendas argentinas'}, desde ${pesos(desde)}. Actualizado el ${dia}.`;
  writeFileSync(`${carpeta}/marca/${s}.html`, `<!DOCTYPE html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(resumen)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="../logo.svg" type="image/svg+xml">
<meta name="theme-color" content="#0e4a45">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(resumen)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITIO}compartir.png">
<link rel="stylesheet" href="../estilo.css">
</head>
<body>
<header class="simple"><div class="ancho barra"><a class="logo" href="../">${logo}</a><a href="../">Buscar en todas las marcas</a></div></header>
<main class="ancho">
<h1>Perfumes ${esc(marca)}: precios en Argentina</h1>
<p id="resumen">${esc(resumen)}${ps.length > TOPE ? ` Acá están los ${TOPE} que se consiguen en más tiendas; <a href="../">el resto, en el buscador</a>.` : ''}</p>
<div class="grilla">${orden.slice(0, TOPE).map(p => tarjeta(p, '../')).join('\n')}</div>
</main>
<footer class="ancho"><p>Tiendas: ${esc(enTiendas.sort().join(', '))}. No incluye promociones bancarias ni envío. Confirmá el precio final en la tienda.</p>
<details><summary>Perfumes por marca</summary><p id="por-marca">${enlaces('../')}</p></details></footer>
</body>
</html>
`);
}
const paginas = [SITIO, ...marcas.map(m => `${SITIO}marca/${m.slug}`)];
writeFileSync(`${carpeta}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paginas.map(u => `<url><loc>${u}</loc><lastmod>${fecha.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`);
writeFileSync(`${carpeta}/index.html`, inicio);
// Versión chica de los datos para la extensión.
writeFileSync(`${carpeta}/extension.json`, JSON.stringify({ fecha, productos: perfumes.map(p => [p.id, p.marca, p.nombre, p.ofertas.map(o => [o.tienda, o.precio, o.url])]) }));
console.log(`${marcas.length} páginas de marca y sitemap con ${paginas.length} direcciones`);
