// Muestra la comparación debajo del precio de la tienda. Va en un shadow DOM para no mezclarse con sus estilos.
const A_LA_VISTA = 3, cerrados = new Set();
let caja, anterior, datos, dibujado, seguro, intentos, referencia, mudanzas;

const crear = (etiqueta, clase, texto) => {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

const ESTILO = `
  section { width: 100%; max-width: 400px; box-sizing: border-box; margin: 10px 0; background: #fff; color: #14201f; border: 1px solid #b9c9c6; border-radius: 10px; overflow: hidden; font: 14px/1.4 "Segoe UI", system-ui, sans-serif; text-align: left; }
  .flotante { width: 320px; max-width: calc(100vw - 32px); max-height: 60vh; overflow: auto; margin: 0; box-shadow: 0 6px 28px #0005; }
  header { display: flex; justify-content: space-between; align-items: center; background: #0e4a45; color: #fff; font-weight: 700; padding: 3px 6px 3px 12px; }
  button { all: unset; cursor: pointer; padding: 1px 9px; font-size: 19px; line-height: 1.2; border-radius: 6px; }
  :focus-visible { outline: 3px solid #1d7fe0; outline-offset: -3px; }
  button:focus-visible { outline-color: #ffcf3f; }
  article { padding: 8px 12px; } article + article { border-top: 1px solid #d3dcda; }
  p { margin: 0 0 4px; } .nombre, small { color: #586866; font-size: 12px; }
  .mejor { font-weight: 700; color: #0a7a46; }
  .fila { display: flex; justify-content: space-between; gap: 12px; padding: 5px 8px; border-radius: 6px; color: inherit; text-decoration: none; }
  a.fila { color: #0e4a45; text-decoration: underline; } a.fila:hover { background: #e9eeed; }
  .fila b { white-space: nowrap; } .aca { background: #fff5d1; }
  summary { cursor: pointer; padding: 5px 8px; color: #0e4a45; font-weight: 600; } small { display: block; padding: 0 12px 8px; }`;

const fila = (o, p) => {
  const aca = o.tienda === p.tienda, f = crear(aca ? 'div' : 'a', aca ? 'fila aca' : 'fila');
  f.append(crear('span', '', aca ? `${o.tienda} (estás acá)` : o.tienda), crear('b', '', pesos(o.precio)));
  return aca ? f : Object.assign(f, { href: o.url, target: '_blank', rel: 'noopener' });
};

function dibujar(productos, flotante) {
  caja?.remove();
  caja = crear('div');
  // Con !important porque los estilos de la tienda le ganan a :host; algunas ocultan los div vacíos.
  caja.style.cssText = ('all: initial; display: block; ' + (flotante ? 'position: fixed; left: 16px; bottom: 16px; z-index: 2147483647' : 'width: 100%; flex: 0 0 auto')).replace(/;|$/g, ' !important;');
  const seccion = crear('section', flotante && 'flotante'), cabeza = crear('header', '', 'Frasquito'), cerrar = crear('button', '', '×');
  seccion.setAttribute('aria-label', 'Comparación de precios de Frasquito');
  cerrar.setAttribute('aria-label', 'Cerrar');
  // Algunas tiendas ponen el precio dentro de zonas que reaccionan al clic.
  seccion.onclick = e => e.stopPropagation();
  cerrar.onclick = () => { cerrados.add(location.pathname); caja.remove(); };
  cabeza.append(cerrar);
  seccion.append(cabeza);
  for (const p of productos) {
    const a = crear('article'), ahorro = p.precio - p.ofertas[0].precio, filas = p.ofertas.map(o => fila(o, p));
    a.append(crear('p', 'nombre', p.nombre));
    seccion.append(a);
    if (filas.length === 1) { a.append(crear('p', '', 'Por ahora no lo encontramos en otra tienda.')); continue; }
    a.append(crear('p', 'mejor', ahorro > 0 ? `Ahorrás ${pesos(ahorro)} en ${p.ofertas[0].tienda}` : 'Este es el mejor precio que encontramos'));
    if (p.sinExtras) a.append(crear('p', 'nombre', 'En las otras tiendas es el perfume solo, sin los extras de este combo.'));
    const visibles = productos.length > 1 ? 0 : filas.length === A_LA_VISTA + 1 ? filas.length : A_LA_VISTA;
    // La tienda abierta siempre queda a la vista, aunque no esté entre las más baratas.
    const aca = p.ofertas.findIndex(o => o.tienda === p.tienda);
    if (visibles && aca >= visibles) filas.splice(visibles - 1, 0, ...filas.splice(aca, 1));
    a.append(...filas.slice(0, visibles));
    if (filas.length > visibles) {
      const d = crear('details');
      d.append(crear('summary', '', visibles ? `Ver ${filas.length - visibles} tiendas más` : `Comparar las ${filas.length} tiendas`), ...filas.slice(visibles));
      a.append(d);
    }
  }
  seccion.append(crear('small', '', `Precios del ${new Date(datos.fecha).toLocaleDateString('es-AR')}, sin envío ni descuentos por banco o transferencia. Pueden haber cambiado.`));
  caja.attachShadow({ mode: 'closed' }).append(crear('style', '', ESTILO), seccion);
}

// Parfumerie no está en nuestros datos, pero su página informa el código de barras y el precio de cada tamaño.
function leerPagina() {
  if (!location.hostname.endsWith('parfumerie.com.ar')) return undefined;
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) try {
    const d = JSON.parse(s.textContent);
    if (d['@type'] !== 'Product') continue;
    return (d.offers.offers ?? [d.offers]).map(o => ({ tienda: 'Parfumerie', nombre: o.name ?? d.name, ean: o.gtin13 ?? d.gtin13, sku: o.sku ?? d.sku, precio: Math.round(o.price) })).filter(o => o.precio > 0);
  } catch {} // Otro bloque de datos mal escrito no impide leer el del producto.
  return [];
}

// El precio principal: el que coincide con el que conocemos o, si cambió, el de letra más grande.
function buscarPrecio(conocidos) {
  const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, n => n.data.includes('$') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP);
  let mejor = null;
  while (textos.nextNode()) {
    let e = textos.currentNode.parentElement, monto;
    // Muchas tiendas separan "$", "479" y "000" en etiquetas distintas.
    for (let i = 0; e && i < 5 && !(monto = e.textContent.trim().match(/^\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/)); i++) e = e.parentElement;
    if (!monto || e.closest('a, header, nav, footer, script, style, del, s') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    let tachado = false;
    for (let t = textos.currentNode.parentElement, i = 0; t && i < 6; t = t.parentElement, i++) tachado ||= getComputedStyle(t).textDecorationLine.includes('line-through');
    const r = e.getBoundingClientRect(), valor = +monto[1].replaceAll('.', '');
    if (valor < 1000 || tachado || !r.width || r.right < 0 || r.left > innerWidth) continue;
    const letra = parseFloat(getComputedStyle(textos.currentNode.parentElement).fontSize), conocido = conocidos.some(c => Math.abs(c - valor) <= 1), puntos = letra + (conocido ? 1000 : 0);
    if (!mejor || puntos > mejor.puntos) mejor = { e, valor, conocido, puntos };
  }
  return mejor;
}

// Sube hasta el renglón completo del precio, para quedar debajo y no al costado.
function renglon(e) {
  const alto = e.getBoundingClientRect().height;
  for (let p = e.parentElement; p && p !== document.body; p = e.parentElement) {
    const estilo = getComputedStyle(p), h = p.getBoundingClientRect().height;
    const enFila = estilo.display.includes('flex') && estilo.flexDirection.startsWith('row');
    if (h > alto * (enFila ? 3 : 1.6)) break;
    e = p;
  }
  return e;
}

// La tienda pudo reacomodarse después; con un tope, por si nunca se logra dejarlo debajo.
// Alcanza con pasar la mitad del precio: algunas tiendas le dejan mucho espacio alrededor.
const pasaPrecio = () => { const r = referencia.getBoundingClientRect(); return caja.getBoundingClientRect().top >= r.top + r.height / 2; };
const debajo = () => mudanzas > 10 || referencia.isConnected && referencia.checkVisibility() && pasaPrecio();

function ubicar() {
  if (!datos?.productos.length || cerrados.has(location.pathname)) return;
  // Con un solo tamaño y el cuadro bien puesto no hay nada que revisar.
  if (caja?.isConnected && datos.productos.length === 1 && seguro && debajo()) return;
  const precio = buscarPrecio(datos.productos.map(p => p.precio));
  // Mientras no aparezca el precio que conocemos puede ser otro monto, como el del carrito: se espera un poco.
  if (!precio?.conocido && ++intentos < 6) return;
  if (!precio) {
    // Si la tienda cambió su diseño, se muestra en una esquina.
    if (intentos > 9 && !caja?.isConnected) { dibujar(datos.productos, true); dibujado = 'flotante'; document.documentElement.append(caja); }
    return;
  }
  // Si la dirección no dice el tamaño, el precio a la vista permite saber cuál está elegido.
  const elegido = datos.productos.filter(p => Math.abs(p.precio - precio.valor) <= 1), candidatos = elegido.length === 1 ? elegido : datos.productos;
  const productos = candidatos.length === 1 && !precio.conocido ? [conPrecio(candidatos[0], precio.valor)] : candidatos;
  const cual = productos.map(p => p.id + p.precio).join();
  if (caja?.isConnected && cual === dibujado && seguro === precio.conocido && debajo()) return;
  dibujar(productos, false);
  dibujado = cual;
  seguro = precio.conocido;
  referencia = precio.e;
  mudanzas++;
  let e = renglon(precio.e);
  e.after(caja);
  // Hay tiendas que muestran sus elementos en otro orden: se sube hasta que quede debajo.
  for (let i = 0; i < 5 && e.parentElement !== document.body && !pasaPrecio(); i++) {
    e = e.parentElement;
    e.after(caja);
  }
}

// Las tiendas cambian de producto y vuelven a dibujar la página sin recargarla, por eso se revisa cada tanto.
async function revisar() {
  const url = location.href.split('#')[0];
  if (url !== anterior) {
    anterior = url;
    caja?.remove();
    datos = null;
    intentos = 0;
    seguro = false;
    mudanzas = 0;
    let r;
    try { r = await chrome.runtime.sendMessage({ url, propias: leerPagina() }); } catch {
      if (chrome.runtime?.id) anterior = null; // Todavía estaba arrancando: se reintenta.
      else clearInterval(reloj); // La extensión se actualizó o se quitó.
      return;
    }
    if (url !== anterior) return;
    datos = r;
    if (!r) setTimeout(() => { if (url === anterior) anterior = null; }, 10000); // Sin conexión: se reintenta.
  }
  ubicar();
}
const reloj = setInterval(revisar, 1000);
revisar();
