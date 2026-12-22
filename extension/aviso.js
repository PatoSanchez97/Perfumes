// Muestra el aviso en las páginas de producto. Va en un shadow DOM para no mezclarse con los estilos de la tienda.
const SITIO = 'https://frasquito.pages.dev/', cerrados = new Set();
const pesos = n => '$\u00a0' + n.toLocaleString('es-AR');
let caja, anterior;

const crear = (etiqueta, clase, texto) => {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};
const enlace = (texto, url, clase) => Object.assign(crear('a', clase, texto), { href: url, target: '_blank', rel: 'noopener' });

function mostrar({ fecha, productos }, clave) {
  caja = crear('div');
  // Con !important porque los estilos de la tienda le ganan a :host; algunas ocultan los div vacíos.
  caja.style.cssText = 'all: initial; display: block; position: fixed; left: 16px; bottom: 16px; z-index: 2147483647'.replace(/;|$/g, ' !important;');
  const raiz = caja.attachShadow({ mode: 'closed' });
  raiz.append(Object.assign(crear('style'), { textContent: `
    section { width: 300px; max-width: calc(100vw - 32px); max-height: 60vh; overflow: auto; box-sizing: border-box; background: #fff; color: #14201f; border-radius: 12px; box-shadow: 0 6px 28px #0005; font: 14px/1.4 "Segoe UI", system-ui, sans-serif; }
    header { display: flex; justify-content: space-between; align-items: center; background: #0e4a45; color: #fff; font-weight: 700; padding: 6px 6px 6px 14px; }
    button { all: unset; cursor: pointer; padding: 2px 9px; font-size: 20px; line-height: 1.2; border-radius: 6px; }
    :focus-visible { outline: 3px solid #1d7fe0; }
    button:focus-visible { outline-color: #ffcf3f; }
    article { padding: 10px 14px; border-top: 1px solid #d3dcda; }
    p { margin: 0 0 4px; } .nombre, small { color: #586866; font-size: 12px; }
    .mejor { font-size: 16px; font-weight: 700; } .ahorro { color: #0a7a46; font-weight: 600; }
    a { color: #0e4a45; font-weight: 600; margin-right: 12px; } small { display: block; padding: 0 14px 10px; }
    a.ir { display: inline-block; background: #ffcf3f; color: #14201f; text-decoration: none; padding: 6px 12px; border-radius: 6px; }` }));
  const seccion = crear('section'), cabeza = crear('header', '', 'Frasquito'), cerrar = crear('button', '', '×');
  seccion.setAttribute('aria-label', 'Comparación de precios de Frasquito');
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.onclick = () => { cerrados.add(clave); caja.remove(); };
  cabeza.append(cerrar);
  seccion.append(cabeza);
  for (const p of productos) {
    const a = crear('article'), hay = p.mejor.precio < p.precio;
    a.append(crear('p', 'nombre', p.nombre), crear('p', 'mejor', hay ? `Más barato en ${p.mejor.tienda}: ${pesos(p.mejor.precio)}` : 'Este es el mejor precio que encontramos'));
    if (hay) a.append(crear('p', 'ahorro', `Ahorrás ${pesos(p.precio - p.mejor.precio)}`), enlace('Ir a la oferta', p.mejor.url, 'ir'));
    a.append(enlace(`Ver las ${p.tiendas} tiendas`, `${SITIO}#p=${encodeURIComponent(p.id)}`));
    seccion.append(a);
  }
  seccion.append(crear('small', '', `Precios del ${new Date(fecha).toLocaleDateString('es-AR')}, sin envío ni descuentos por banco o transferencia. Pueden haber cambiado.`));
  raiz.append(seccion);
  document.documentElement.append(caja);
}

// Varias tiendas cambian de producto sin recargar la página, por eso se mira la dirección cada tanto.
async function revisar() {
  const url = location.href.split('#')[0];
  if (url === anterior) return;
  anterior = url;
  caja?.remove();
  let r;
  try { r = await chrome.runtime.sendMessage(url); } catch {
    if (chrome.runtime?.id) anterior = null; // Todavía estaba arrancando: se reintenta.
    else clearInterval(reloj); // La extensión se actualizó o se quitó.
    return;
  }
  if (url === anterior && r?.productos.length && !cerrados.has(location.pathname)) mostrar(r, location.pathname);
}
const reloj = setInterval(revisar, 1000);
revisar();
