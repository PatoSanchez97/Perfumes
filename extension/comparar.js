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
  return { clave: u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '').toLowerCase(), sku: u.searchParams.get('skuId') };
};

// Productos de la página abierta que se pueden comparar. Si la dirección no dice el tamaño elegido, devuelve todos.
function comparar(datos, url) {
  const aca = pagina(url), todos = [];
  for (const [id, marca, nombre, ofertas] of datos.productos) for (const [tienda, precio, link] of ofertas) {
    const p = pagina(link);
    if (p.clave === aca.clave) todos.push({ id, nombre: nombre.toLowerCase().includes(marca.toLowerCase()) ? nombre : `${marca} ${nombre}`, tienda, precio, sku: p.sku, tiendas: ofertas.length, mejor: { tienda: ofertas[0][0], precio: ofertas[0][1], url: ofertas[0][2] } });
  }
  const elegido = todos.filter(p => p.sku && p.sku === aca.sku);
  return (elegido.length ? elegido : todos).filter(p => p.tiendas > 1);
}
if (typeof module !== 'undefined') module.exports = { comparar };
