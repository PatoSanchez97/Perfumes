const $ = id => document.getElementById(id);
const { perfumes, fecha, fallas } = window.DATOS;
const pesos = n => '$\u00a0' + n.toLocaleString('es-AR');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const TANDA = 48;
let { dolar } = window.DATOS;
const enDolares = n => dolar ? `<span class="usd">US$\u00a0${Math.round(n / dolar.venta).toLocaleString('es-AR')}</span>` : '';

for (const p of perfumes) {
  p.min = p.ofertas[0].precio;
  p.max = p.ofertas.at(-1).precio;
  p.medio = p.ofertas[p.ofertas.length >> 1].precio;
  // En un set los ml son solo los del frasco principal, así que su precio por ml engañaría.
  p.cada100 = p.ml && p.tipo !== 'set' ? p.min / p.ml * 100 : Infinity;
}
const buscar = crearBuscador(perfumes.map(p => p.marca + ' ' + p.nombre));
perfumes.forEach((p, i) => { p.i = i; });
const porId = new Map(perfumes.map(p => [p.id, p]));
// Contra la tienda del medio y no contra la más cara, para que un revendedor exagerado no infle la diferencia.
const brecha = p => 1 - p.min / p.medio;
const ORDEN = {
  desc: (a, b) => b.desc - a.desc || b.ofertas.length - a.ofertas.length,
  brecha: (a, b) => brecha(b) - brecha(a),
  baja: (a, b) => (b.baja?.pct ?? 0) - (a.baja?.pct ?? 0),
  ml: (a, b) => a.cada100 === b.cada100 ? 0 : a.cada100 - b.cada100,
  menor: (a, b) => a.min - b.min,
  mayor: (a, b) => b.min - a.min,
};
// Ofertas del día: el descuento más cuánto más barato está que en la tienda del medio, y si bajó hoy, también esa baja.
// Pide 3 tiendas para que el descuento se pueda contrastar, y hasta 2 por marca para que haya variedad.
const hoyAR = new Date(fecha).toLocaleDateString('sv', { timeZone: 'America/Argentina/Buenos_Aires' });
const puntaje = p => p.desc + 100 * brecha(p) + (p.baja?.dia === hoyAR ? p.baja.pct : 0);
const usadas = {};
const delDia = perfumes.filter(p => p.tipo === 'perfume' && p.desc && p.ofertas.length > 2).sort((a, b) => puntaje(b) - puntaje(a))
  .filter(p => (usadas[p.marca] = (usadas[p.marca] ?? 0) + 1) <= 2).slice(0, 8);
let genero = '', visibles = TANDA, vista = ''; // vista: '', 'favoritos' o 'bajas'

let favoritos = new Set();
try { favoritos = new Set(JSON.parse(localStorage.getItem('favoritos')) ?? []); } catch { /* sin almacenamiento o dañado: se empieza vacío */ }
const corazon = p => `<button type="button" class="fav" data-fav="${esc(p.id)}" aria-pressed="${favoritos.has(p.id)}" aria-label="Favorito: ${esc(p.nombre)}">${favoritos.has(p.id) ? '♥' : '♡'}</button>`;

function regla(p) {
  if (p.ofertas.length < 2) return '<div class="pie">Solo en esta tienda</div>';
  if (p.min === p.max) return `<div class="pie">Mismo precio en ${p.ofertas.length} tiendas</div>`;
  const puntos = p.ofertas.map(o => `<i style="left:${(o.precio - p.min) / (p.max - p.min) * 100}%"></i>`).join('');
  return `<div class="regla" aria-hidden="true">${puntos}</div><div class="pie">${p.ofertas.length} tiendas, hasta ${pesos(p.max)}</div>`;
}

const tarjeta = p => `<article>${corazon(p)}<a class="tarjeta" href="#p=${encodeURIComponent(p.id)}">
  <img src="${esc(p.img)}" alt="" loading="lazy">
  <span class="marca">${esc(p.marca)}</span><span class="nombre">${esc(p.nombre)}</span>
  <span class="lista">${p.desc ? pesos(p.lista) : ''}</span>
  <span class="precio">${pesos(p.min)}${p.desc ? ` <b>${p.desc}% menos</b>` : ''}</span>
  ${enDolares(p.min)}
  ${p.baja ? `<span class="baja">Bajó de ${pesos(p.baja.antes)}</span>` : ''}
  ${p.cada100 < Infinity && p.ml !== 100 ? `<span class="pie">${pesos(Math.round(p.cada100))} cada 100 ml</span>` : ''}
  <span class="donde">en ${esc(p.ofertas[0].tienda)}</span>${p.ofertas[0].cuotas ? `<span class="pie">Hasta ${p.ofertas[0].cuotas.n} cuotas sin interés</span>` : ''}${regla(p)}</a></article>`;

function mostrar() {
  const { correcciones, coincide } = buscar($('q').value);
  const conc = $('conc').value, arabes = $('arabes').checked, [desdeMl, hastaMl] = $('medida').value.split('-').map(Number);
  const marca = $('marca').value, tienda = $('tienda').value, tipo = $('tipo').value, max = +$('max').value || Infinity;
  const inicio = !(vista || conc || hastaMl || arabes || $('q').value.trim() || genero || marca || tienda || tipo || max < Infinity || $('varias').checked);
  // En el inicio, las del día ya están arriba: no se repiten en "Más ofertas".
  const masOfertas = inicio && $('orden').value === 'desc';
  const r = perfumes.filter(p =>
    !(masOfertas && delDia.includes(p)) && coincide(p.i) && (!genero || p.genero === genero) && (!marca || p.marca === marca) &&
    (!tienda || p.ofertas.some(o => o.tienda === tienda)) && (!tipo || p.tipo === tipo) && p.min <= max &&
    (vista !== 'favoritos' || favoritos.has(p.id)) && (vista !== 'bajas' || p.baja) && (!conc || p.conc === conc) &&
    (!hastaMl || p.ml > desdeMl && p.ml <= hastaMl) && (!arabes || p.arabe) && (!$('varias').checked || p.ofertas.length > 1)).sort(ORDEN[$('orden').value]);
  $('portada').hidden = !inicio;
  $('parecidos').textContent = correcciones.length ? 'Incluimos resultados parecidos: ' + correcciones.map(([w, c]) => `«${c}» por «${w}»`).join(', ') + '.' : '';
  const sinStock = vista === 'favoritos' ? [...favoritos].filter(id => !porId.has(id)).length : 0;
  $('sin-stock').textContent = sinStock ? `${sinStock} de tus favoritos no ${sinStock === 1 ? 'tiene' : 'tienen'} stock hoy.` : '';
  $('cuenta').textContent = masOfertas ? 'Más ofertas' : vista === 'favoritos' && !favoritos.size ? 'Todavía no guardaste favoritos. Tocá el corazón de un perfume para guardarlo acá.'
    : vista === 'bajas' && !perfumes.some(p => p.baja) ? 'No hubo bajas en la última semana. Acá aparecen los perfumes cuyo mejor precio bajó respecto de un día anterior.' : r.length ? `${r.length.toLocaleString('es-AR')} productos` : 'No encontramos nada con esos filtros. Probá con menos palabras o limpiá los filtros.';
  $('lista').innerHTML = r.slice(0, visibles).map(tarjeta).join('');
  $('mas').hidden = r.length <= visibles;
}
const filtrar = () => { visibles = TANDA; mostrar(); };

function pintarGeneros() {
  $('generos').innerHTML = [['', 'Todos'], ['mujer', 'Mujer'], ['hombre', 'Hombre'], ['unisex', 'Unisex'], ['infantil', 'Infantil']]
    .map(([v, t]) => `<button type="button" data-g="${v}" aria-pressed="${!vista && v === genero}">${t}</button>`).join('') +
    [['bajas', 'Bajaron de precio'], ['favoritos', `Favoritos (${favoritos.size})`]]
      .map(([v, t]) => `<button type="button" data-vista="${v}" aria-pressed="${v === vista}">${t}</button>`).join('');
}

const fechaCorta = d => new Date(d + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

// Mejor precio de cada día en que algo cambió, entre las tiendas que hoy lo venden.
function mejorPorDia(p) {
  const dias = [...new Set(p.ofertas.flatMap(o => o.hist.map(h => h[0])))].sort();
  return dias.map(d => [d, Math.min(...p.ofertas.map(o => o.hist.findLast(h => h[0] <= d)?.[1] ?? Infinity))])
    .filter((x, i, a) => !i || x[1] !== a[i - 1][1]);
}

function historial(p) {
  const s = mejorPorDia(p), desde = fechaCorta(s[0][0]);
  if (s.length === 1) return `<section class="historial"><h3>Historial de precio</h3><p>Lo seguimos desde el ${desde} y el mejor precio no cambió.</p></section>`;
  const t = d => Date.parse(d), hoy = Math.max(Date.parse(fecha), t(s.at(-1)[0]) + 864e5), ini = t(s[0][0]);
  const precios = s.map(x => x[1]), bajo = Math.min(...precios), alto = Math.max(...precios);
  const x = m => (m - ini) / (hoy - ini) * 100, y = v => 90 - (v - bajo) / (alto - bajo) * 80;
  const camino = s.map(([d, v], i) => (i ? 'H' + x(t(d)) + 'V' + y(v) : 'M0 ' + y(v))).join('') + 'H100';
  const minimo = s.findLast(h => h[1] === bajo);
  return `<section class="historial"><h3>Historial del mejor precio</h3>
    <p>${p.min === bajo ? 'Hoy está en el precio más bajo que registramos.' : `Estuvo más barato: ${pesos(bajo)} el ${fechaCorta(minimo[0])}.`}</p>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${camino}"/></svg>
    <div class="ejes"><span>${desde}</span><span>Hoy</span></div>
    <details><summary>Ver cambios</summary><ol>${s.map(([d, v]) => `<li><span>${fechaCorta(d)}</span> ${pesos(v)}</li>`).reverse().join('')}</ol></details></section>`;
}

function otrosTamanos(p) {
  if (!p.tamanos) return '';
  const todos = [p, ...p.tamanos.map(id => porId.get(id))].sort((a, b) => a.ml - b.ml);
  const conviene = Math.min(...todos.map(q => q.cada100));
  return `<section class="tamanos"><h3>Tamaños de este perfume</h3><ul>${todos.map(q => `<li>
    ${q === p ? `<strong>${q.ml} ml (este)</strong>` : `<a href="#p=${encodeURIComponent(q.id)}">${q.ml} ml</a>`}
    <span>${pesos(q.min)} en ${esc(q.ofertas[0].tienda)}</span>
    <span class="pie">${pesos(Math.round(q.cada100))} cada 100 ml${q.cada100 === conviene ? ' <b>Conviene más</b>' : ''}</span></li>`).join('')}</ul></section>`;
}

// Mientras la página no esté publicada, su dirección no le sirve a nadie más: se manda la de la tienda.
function enlaceWhatsApp(p) {
  const publicada = location.protocol === 'https:', o = p.ofertas[0];
  return 'https://wa.me/?text=' + encodeURIComponent(`${p.marca} ${p.nombre} a ${pesos(o.precio)} en ${o.tienda}: ${publicada ? location.origin + location.pathname + '#p=' + encodeURIComponent(p.id) : o.url}`);
}

function abrirFicha() {
  const p = porId.get(decodeURIComponent(location.hash.replace('#p=', '')));
  if (!p) return $('ficha').close();
  $('ficha').innerHTML = `<button class="cerrar" type="button">Cerrar</button>${corazon(p)}
    <div class="cabeza"><img src="${esc(p.img)}" alt=""><div><span class="marca">${esc(p.marca)}</span><h2 id="ficha-nombre">${esc(p.nombre)}</h2>
    ${p.max > p.min ? `Ahorrás <strong>${pesos(p.max - p.min)}</strong> comprando en ${esc(p.ofertas[0].tienda)} y no en la más cara.` : p.ofertas.length > 1 ? 'Todas las tiendas lo venden al mismo precio.' : 'Por ahora lo encontramos en una sola tienda.'}
    <a class="compartir" href="${esc(enlaceWhatsApp(p))}" target="_blank" rel="noopener">Compartir por WhatsApp</a></div></div>
    <ul>${p.ofertas.map(o => `<li><span>${esc(o.tienda)}${o.vendedor ? `<small>Vende: ${esc(o.vendedor)}</small>` : ''}${o.cuotas ? `<small>Hasta ${o.cuotas.n} cuotas sin interés de ${pesos(o.cuotas.valor)} con ${esc(o.cuotas.tarjetas.join(', '))}</small>` : ''}</span>
      <span class="precio">${pesos(o.precio)}${o.lista > o.precio && o.lista < o.precio * 5 ? `<small class="lista">${pesos(o.lista)}</small>` : ''}${enDolares(o.precio)}</span>
      <a href="${esc(o.url)}" target="_blank" rel="noopener">Ver en tienda</a></li>`).join('')}</ul>${otrosTamanos(p)}${historial(p)}`;
  if (!$('ficha').open) $('ficha').showModal();
  $('ficha').scrollTop = 0;
}

const cuantas = f => perfumes.reduce((m, p) => { for (const k of new Set(f(p))) m[k] = (m[k] || 0) + 1; return m; }, {});
const opciones = (todas, n) => `<option value="">${todas}</option>` + Object.keys(n).sort((a, b) => a.localeCompare(b, 'es')).map(k => `<option value="${esc(k)}">${esc(k)} (${n[k]})</option>`).join('');
const tiendas = cuantas(p => p.ofertas.map(o => o.tienda));
$('marca').innerHTML = opciones('Todas', cuantas(p => [p.marca]));
$('tienda').innerHTML = opciones('Todas', tiendas);
$('resumen').textContent = `Con gran descuento y también más baratos que en otras tiendas. Comparamos ${perfumes.length.toLocaleString('es-AR')} productos de ${Object.keys(tiendas).length} tiendas argentinas. Precios del ${new Date(fecha).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false })}.`;
$('aviso').textContent = fallas.length ? `En la última actualización no pudimos leer: ${fallas.join(', ')}.` : '';
const porMarca = cuantas(p => [p.marca]);
// Las marcas sin logo acá se muestran solo con el nombre.
const LOGOS = {
  Rabanne: 'rabanne.svg', 'Dolce&Gabbana': 'dolcegabbana.svg', Lattafa: 'lattafa.png', Versace: 'versace.svg', 'Carolina Herrera': 'carolinaherrera.svg',
  Givenchy: 'givenchy.svg', 'Jean Paul Gaultier': 'jeanpaulgaultier.svg', Armani: 'armani.svg', CHANEL: 'chanel.svg', Banderas: 'banderas.svg', Dior: 'dior.svg', Boos: 'boos.png',
};
$('marcas').innerHTML = Object.entries(porMarca).sort((a, b) => b[1] - a[1]).slice(0, 14)
  .map(([m, n]) => `<button type="button" data-marca="${esc(m)}">${LOGOS[m] ? `<img src="marcas/${LOGOS[m]}" alt="" loading="lazy">` : ''}<span>${esc(m)} <small>${n}</small></span></button>`).join('');

function pintarDolar() {
  $('ofertas').innerHTML = delDia.map(tarjeta).join('');
  $('dolar').innerHTML = dolar ? `Dólar blue <strong>${pesos(dolar.venta)}</strong> venta, ${pesos(dolar.compra)} compra
    <small>${new Date(dolar.fechaActualizacion).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</small>` : '';
}
fetch('https://dolarapi.com/v1/dolares/blue').then(r => r.json()).then(d => {
  if (!(d.venta > 0 && d.compra > 0)) return;
  dolar = d;
  pintarDolar(); mostrar();
  if ($('ficha').open) abrirFicha();
}).catch(() => { /* queda la cotización guardada, con su fecha a la vista */ });

// Sugerencias: marcas y perfumes, primero los que están en más tiendas, sin repetir por tamaño.
const sugeribles = [...new Map([
  ...Object.keys(porMarca).sort((a, b) => porMarca[b] - porMarca[a]),
  ...perfumes.filter(p => p.tipo === 'perfume').sort((a, b) => b.ofertas.length - a.ofertas.length)
    .map(p => { const n = p.nombre.replace(/(\s+x)?\s*\d+(?:[.,]\d+)?\s*(?:ml|cc)\b.*$/i, ''); return plano(n).includes(plano(p.marca)) ? n : p.marca + ' ' + n; }),
].map(n => [plano(n), n])).entries()];
function sugerir() {
  const w = plano($('q').value).trim();
  $('sugerencias').innerHTML = w.length < 2 ? '' : sugeribles.filter(([k]) => k.includes(w) && k !== w).slice(0, 8).map(([, n]) => `<option value="${esc(n)}">`).join('');
}
if (matchMedia('(max-width: 760px)').matches) $('filtros').open = false;

$('generos').onclick = e => {
  const { g, vista: v } = e.target.dataset;
  if (g === undefined && !v) return;
  genero = g ?? '';
  vista = v ?? '';
  if (vista === 'bajas') $('orden').value = 'baja';
  else if ($('orden').value === 'baja') $('orden').value = 'desc';
  pintarGeneros(); filtrar();
};
document.addEventListener('click', e => {
  const id = e.target.dataset?.fav;
  if (!id) return;
  favoritos.delete(id) || favoritos.add(id);
  try { localStorage.setItem('favoritos', JSON.stringify([...favoritos])); } catch { /* navegación privada: dura solo esta visita */ }
  const si = favoritos.has(id);
  for (const b of document.querySelectorAll('.fav')) if (b.dataset.fav === id) { b.setAttribute('aria-pressed', si); b.textContent = si ? '♥' : '♡'; }
  pintarGeneros();
  if (vista === 'favoritos') mostrar();
});
$('buscador').onsubmit = e => { e.preventDefault(); filtrar(); $('cuenta').scrollIntoView({ block: 'center' }); };
$('q').oninput = () => { sugerir(); filtrar(); };
$('marcas').onclick = e => {
  const b = e.target.closest('[data-marca]');
  if (!b) return;
  $('marca').value = b.dataset.marca;
  filtrar();
  scrollTo(0, 0);
};
for (const id of ['marca', 'tienda', 'tipo', 'conc', 'medida', 'max', 'arabes', 'varias', 'orden']) $(id).oninput = filtrar;
$('mas').onclick = () => { visibles += TANDA; mostrar(); };
$('limpiar').onclick = () => {
  for (const id of ['q', 'marca', 'tienda', 'tipo', 'conc', 'medida', 'max']) $(id).value = '';
  $('varias').checked = $('arabes').checked = false; genero = vista = ''; pintarGeneros(); filtrar();
};
$('ficha').onclick = e => { if (e.target === $('ficha') || e.target.className === 'cerrar') $('ficha').close(); };
$('ficha').onclose = () => history.replaceState(null, '', location.pathname + location.search);
addEventListener('hashchange', abrirFicha);
pintarGeneros();
pintarDolar();
mostrar();
if (location.hash) abrirFicha();

// Cuenta una visita por navegador y por día; fuera del sitio publicado solo lee el total.
{
  const hoy = new Date().toLocaleDateString('sv');
  let sumar = location.hostname === 'frasquito.pages.dev';
  try { sumar &&= localStorage.getItem('visita') !== hoy; } catch { /* sin almacenamiento: cuenta cada carga */ }
  fetch(`https://abacus.jasoncameron.dev/${sumar ? 'hit' : 'get'}/frasquito-pages-dev/visitas`)
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(({ value }) => {
      if (!Number.isFinite(value)) return;
      $('visitas').textContent = value === 1 ? '1 visita' : `${value.toLocaleString('es-AR')} visitas`;
      $('visitas').hidden = false;
      try { if (sumar) localStorage.setItem('visita', hoy); } catch { /* sin almacenamiento */ }
    })
    .catch(() => { /* si el contador no responde, no se muestra */ });
}
