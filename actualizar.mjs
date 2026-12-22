// Lee los precios de todas las tiendas, los suma a historial.json y escribe web/datos.js. Uso: node actualizar.mjs
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { TIENDAS } from './tiendas.mjs';
import { agrupar, genero, mililitros, tipo } from './agrupar.mjs';
import { anotar, bajaReciente } from './historial.mjs';

const POR_PAGINA = 50, TOPE_VTEX = 2500;

async function pedir(url) {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return { total: +(r.headers.get('x-wp-total') ?? (r.headers.get('resources') ?? '').split('/')[1]) || 0, productos: await r.json() };
    } catch (e) {
      if (intento === 5) throw e;
      await new Promise(ok => setTimeout(ok, 2000 * intento));
    }
  }
}

// VTEX a veces repite el nombre del producto en la variante y a veces solo pone "100 ml".
function nombreLimpio(p, i) {
  const n = i.name.toLowerCase().includes(p.productName.toLowerCase()) ? i.name : p.productName + ' ' + i.name;
  return n.replace(/\bKIT[G\d]\b/g, '').replace(/\s+/g, ' ').trim().replace(/\b(\d+ ?ml|set) \1$/i, '$1');
}

// Mayor cantidad de cuotas sin interés, y con qué tarjetas. Se controla el total porque la tasa puede venir mal cargada.
function cuotasSinInteres({ Price, Installments = [] }) {
  const sin = Installments.filter(c => c.InterestRate === 0 && c.NumberOfInstallments > 1 && c.Value * c.NumberOfInstallments <= Price * 1.01);
  const n = Math.max(0, ...sin.map(c => c.NumberOfInstallments));
  if (!n) return undefined;
  const planes = sin.filter(c => c.NumberOfInstallments === n);
  return { n, valor: Math.round(planes[0].Value), tarjetas: [...new Set(planes.map(c => c.PaymentSystemName))] };
}

function* ofertasDe(t, p) {
  for (const i of p.items) {
    const venta = i.sellers
      .filter(s => s.commertialOffer.AvailableQuantity > 0 && s.commertialOffer.Price > 0)
      .sort((a, b) => a.commertialOffer.Price - b.commertialOffer.Price)[0];
    if (!venta) continue;
    const nombre = nombreLimpio(p, i), clase = tipo(nombre), categoria = p.categories[0] ?? '';
    if (!clase || /velas|home|desodorante/i.test(categoria)) continue;
    const precio = Math.round(venta.commertialOffer.Price);
    yield {
      tienda: t.nombre, sku: i.itemId, ean: i.ean, marca: p.brand.trim(), nombre, ml: mililitros(nombre),
      tipo: clase, genero: genero(categoria + ' ' + nombre), precio,
      lista: Math.max(precio, Math.round(venta.commertialOffer.ListPrice)),
      vendedor: t.propio && !t.propio.test(venta.sellerName) ? venta.sellerName : undefined,
      cuotas: cuotasSinInteres(venta.commertialOffer),
      img: (i.images[0]?.imageUrl ?? '').replace(/(\/arquivos\/ids\/\d+)[^/]*/, '$1-300-300'),
      url: `https://${t.host}/${encodeURIComponent(p.linkText)}/p?skuId=${encodeURIComponent(i.itemId)}`,
    };
  }
}

const texto = html => html.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&amp;/g, '&').replace(/&quot;/g, '"');

async function recorrerWoo(t) {
  const ofertas = [];
  for (let pagina = 1, total = 1; (pagina - 1) * 100 < total; pagina++) {
    const r = await pedir(`https://${t.host}/wp-json/wc/store/v1/products?category=${t.categoria}&stock_status=instock&per_page=100&page=${pagina}`);
    total = r.total;
    for (const p of r.productos) {
      const nombre = texto(p.name).split('|').map(s => s.trim()).filter(Boolean).join(' '), clase = tipo(nombre), url = new URL(p.permalink);
      const pesos = v => Math.round(v / 10 ** p.prices.currency_minor_unit), precio = pesos(p.prices.price);
      const terminos = a => p.attributes.find(x => x.name === a)?.terms.map(x => texto(x.name)) ?? [];
      if (!clase || !precio || url.host !== t.host) continue;
      ofertas.push({
        tienda: t.nombre, sku: String(p.id), ean: '', marca: terminos('Marca')[0] ?? 'Sin marca', nombre, ml: mililitros(nombre),
        tipo: clase, genero: genero(terminos('Género de Preferencia').join(' ')), precio, lista: Math.max(precio, pesos(p.prices.regular_price)),
        img: p.images[0]?.thumbnail ?? '', url: url.href,
      });
    }
  }
  console.log(`${t.nombre}: ${ofertas.length} ofertas`);
  return ofertas;
}

async function recorrer(t) {
  if (t.woo) return recorrerWoo(t);
  const ofertas = [];
  const pagina = async desde => {
    const r = await pedir(`https://${t.host}/api/catalog_system/pub/products/search?fq=C:${t.categoria}&fq=isAvailablePerSalesChannel_1:1&_from=${desde}&_to=${desde + POR_PAGINA - 1}`);
    if (desde === 0 && r.total > TOPE_VTEX) console.warn(`${t.nombre}: hay ${r.total} productos y VTEX solo entrega ${TOPE_VTEX}; dividir la categoría en tiendas.mjs`);
    for (const p of r.productos) ofertas.push(...ofertasDe(t, p));
    return Math.min(r.total, TOPE_VTEX);
  };
  const total = await pagina(0);
  // De a dos páginas por tienda: más rápido sin sobrecargarla.
  for (let d = POR_PAGINA; d < total; d += 2 * POR_PAGINA) {
    await Promise.all([pagina(d), d + POR_PAGINA < total && pagina(d + POR_PAGINA)]);
  }
  console.log(`${t.nombre}: ${ofertas.length} ofertas`);
  return ofertas;
}

// La página pide la cotización al abrirse; esta queda de respaldo por si ese pedido falla.
async function dolarBlue() {
  try {
    const { compra, venta, fechaActualizacion } = await (await fetch('https://dolarapi.com/v1/dolares/blue', { signal: AbortSignal.timeout(10000) })).json();
    return compra > 0 && venta > 0 ? { compra, venta, fechaActualizacion } : undefined;
  } catch (e) {
    console.warn('Sin cotización del dólar: ' + e.message);
  }
}

const [res, dolar] = await Promise.all([Promise.allSettled(TIENDAS.map(recorrer)), dolarBlue()]);
const fallas = TIENDAS.filter((t, i) => {
  if (res[i].status === 'rejected') console.error(`FALLÓ ${t.nombre}: ${res[i].reason.message}`);
  return res[i].status === 'rejected' || !res[i].value.length;
}).map(t => t.nombre);
if (fallas.length > TIENDAS.length / 2) {
  console.error('Fallaron demasiadas tiendas: se conservan los precios anteriores.');
  process.exit(1);
}
// Una tienda puede listar el mismo producto en dos categorías.
const ofertas = [...new Map(res.flatMap(r => r.value ?? []).map(o => [o.tienda + '|' + o.sku, o])).values()];
const archivoHistorial = new URL('historial.json', import.meta.url);
const historial = existsSync(archivoHistorial) ? JSON.parse(readFileSync(archivoHistorial, 'utf8')) : {};
const hoy = new Date().toLocaleDateString('sv', { timeZone: 'America/Argentina/Buenos_Aires' });
anotar(historial, hoy, ofertas);
const perfumes = agrupar(ofertas);
for (const p of perfumes) p.baja = bajaReciente(p.ofertas, hoy);
const datos = { fecha: new Date().toISOString(), fallas: [...new Set(fallas)], dolar, perfumes };
// Se escribe aparte y se renombra, para no dejar un archivo a medias si se corta.
function guardar(archivo, contenido) {
  const tmp = new URL(archivo.href + '.tmp');
  writeFileSync(tmp, contenido);
  renameSync(tmp, archivo);
}
guardar(archivoHistorial, JSON.stringify(historial));
guardar(new URL('web/datos.js', import.meta.url), 'window.DATOS=' + JSON.stringify(datos));
console.log(`Listo: ${perfumes.length} productos, ${perfumes.filter(p => p.ofertas.length > 1).length} en 2 o más tiendas, ${perfumes.filter(p => p.baja).length} bajaron en la última semana.`);
