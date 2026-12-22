// Datos y cálculos que comparten el aviso y el buscador de la extensión.
const SITIO = 'https://frasquito.pages.dev/';
const pesos = n => '$\u00a0' + n.toLocaleString('es-AR');

// Baja la lista completa y busca en la compu: así nadie se entera de qué perfumes mira cada uno.
async function traerDatos() {
  const url = SITIO + 'extension.json', cache = await caches.open('datos'), guardado = await cache.match(url);
  if (guardado && Date.now() - guardado.headers.get('guardado') < 3 * 3600e3) return guardado.json();
  try {
    const texto = await (await fetch(url)).text(), datos = JSON.parse(texto);
    await cache.put(url, new Response(texto, { headers: { guardado: String(Date.now()) } }));
    return datos;
  } catch (e) {
    if (guardado) return guardado.json();
    throw e;
  }
}

const pagina = url => {
  const u = new URL(url);
  // Parfumerie pone el tamaño elegido al final de la dirección.
  return { clave: u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '').toLowerCase(), sku: u.searchParams.get('skuId') ?? u.pathname.match(/-(rv\d+)$/i)?.[1].toUpperCase() };
};

// La oferta más barata de cada una de las otras tiendas.
const deOtras = (fila, tienda) => {
  const vistas = new Set([tienda]);
  return (fila?.[3] ?? []).filter(([t]) => !vistas.has(t) && vistas.add(t)).map(([tienda, precio, url]) => ({ tienda, precio, url }));
};

function armar(datos, fila, { tienda, precio, sku, nombre }) {
  let otras = deOtras(fila, tienda), sinExtras = false;
  if (!otras.length && fila?.[5] != null) {
    otras = deOtras(datos.productos[fila[5]], tienda);
    sinExtras = otras.length > 0;
  }
  return { id: fila?.[0].join() ?? sku, nombre, tienda, precio, sku, sinExtras, ofertas: [{ tienda, precio }, ...otras].sort((a, b) => a.precio - b.precio) };
}

const completo = (marca, nombre) => nombre.toLowerCase().includes(marca.toLowerCase()) ? nombre : `${marca} ${nombre}`;

// Productos de la página abierta, uno por tamaño. "elegido" es el que dice la dirección.
// "propias" son los que la página informa con su código de barras, para tiendas que no están en nuestros datos.
function comparar(datos, url, propias) {
  const aca = pagina(url), ruta = aca.clave.slice(aca.clave.indexOf('/') + 1), todos = [];
  if (!aca.clave.includes('/') || !ruta) return [];
  if (propias) for (const o of propias) {
    const codigo = String(o.ean ?? '').replace(/^0+/, '');
    const filas = codigo ? datos.productos.filter(f => f[0].some(id => id.split('-')[0] === codigo)) : [];
    const fila = filas.sort((a, b) => b[3].length - a[3].length)[0];
    if (fila || /\b(edp|edt|edc|parfum|perfume|colonia|cologne|elixir)\b/i.test(o.nombre)) todos.push(armar(datos, fila, o));
  } else for (const fila of datos.productos) for (const [tienda, precio, link] of fila[3]) {
    if (!link.toLowerCase().includes(ruta)) continue; // Leer cada dirección completa es lento.
    const p = pagina(link);
    if (p.clave === aca.clave) todos.push(armar(datos, fila, { tienda, precio, sku: p.sku, nombre: completo(fila[1], fila[2]) }));
  }
  for (const p of todos) p.elegido = !!p.sku && p.sku === aca.sku;
  // Parfumerie actualiza la dirección al cambiar de tamaño; en las demás puede quedar la del tamaño anterior.
  const elegidos = propias ? todos.filter(p => p.elegido) : [];
  return elegidos.length ? elegidos : todos;
}

// Qué tamaño está a la vista según el precio de la página. Ante la duda devuelve todos.
function elegir(productos, precio) {
  const distancia = p => Math.abs(p.precio - precio), iguales = productos.filter(p => distancia(p) <= 1);
  if (iguales.length) return iguales.some(p => p.elegido) ? iguales.filter(p => p.elegido) : iguales;
  const cercano = productos.reduce((a, b) => distancia(b) < distancia(a) ? b : a);
  return productos.length === 1 || cercano.elegido ? [conPrecio(cercano, precio)] : productos;
}

// Si la tienda muestra otro precio que el de la mañana, vale el que está a la vista. Una diferencia enorme sería otro monto.
function conPrecio(p, precio) {
  if (precio < p.precio * .4 || precio > p.precio * 1.6) return p;
  return { ...p, precio, ofertas: p.ofertas.map(o => o.tienda === p.tienda ? { ...o, precio } : o).sort((a, b) => a.precio - b.precio) };
}
if (typeof module !== 'undefined') module.exports = { comparar, conPrecio, deOtras, elegir };
