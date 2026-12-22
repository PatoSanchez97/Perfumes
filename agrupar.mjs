const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Devuelve el código de barras normalizado, o null si falta o el dígito verificador no cierra.
export function codigoValido(ean) {
  if (!/^\d{11,14}$/.test(ean ?? '')) return null;
  const d = ean.padStart(14, '0');
  const suma = [...d.slice(0, 13)].reduce((t, n, i) => t + n * (i % 2 ? 1 : 3), 0);
  return (10 - suma % 10) % 10 === +d[13] && +d ? d.replace(/^0+/, '') : null;
}

export function mililitros(texto) {
  // En "1.5 ml de regalo" la medida es la de la muestra, no la del frasco.
  const t = plano(texto).replace(/\d+(?:[.,]\d+)?\s*ml de regalo/g, '');
  // "3 x 7 ml" son 21 ml; se limita a envases chicos porque "Uno 2 x 100 ml" es el perfume "Uno 2" de 100 ml.
  const varios = t.match(/\b([2-6]) ?x ?(\d{1,2}) ?ml\b/);
  if (varios && +varios[2] <= 30) return varios[1] * varios[2];
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:ml|cc)\b/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

export function tipo(texto) {
  const t = plano(texto);
  if (/\btester\b|perfumero/.test(t)) return null;
  if (/desod|antitransp|vela|difusor|home spray|jabon|shower|after ?shave|crema|creme corps|\blait\b|savon|\bwash\b|\bdeo\b|body lotion/.test(t) && !/set|combo|cofre|estuche|\+/.test(t)) return null;
  if (/\b(set|kitg?|combo|cofre|estuche|pack|refill \+)\b|\+|ml de regalo/.test(t)) return 'set';
  if (/body (splash|mist|spray)|splash|colonia|\bmist\b/.test(t)) return 'body';
  return 'perfume';
}

export function genero(texto) {
  const t = plano(texto);
  if (/unisex/.test(t)) return 'unisex';
  if (/ninos|bebe|infantil/.test(t)) return 'infantil';
  if (/femenin|mujer/.test(t)) return 'mujer';
  if (/masculin|hombre/.test(t)) return 'hombre';
  return null;
}

const RELLENO = new Set('perfume perfumes fragancia fragancias eau de du la le el the para by x ml y e and mujer hombre femenino femenina masculina masculino unisex spray vaporizador importado original edp edt parfum toilette cologne edc floral frutal'.split(' '));
const palabras = s => new Set(plano(s).replace(/\d+(?:[.,]\d+)?\s*ml\b/g, ' ').replace(/['’´`]/g, '').split(/[^a-z0-9]+/).filter(p => p && !RELLENO.has(p)));

function concentracion(s) {
  const t = plano(s);
  if (/\bedt\b|toilette/.test(t)) return 'edt';
  if (/\bedp\b|eau de parfum/.test(t)) return 'edp';
  if (/\bparfum\b|\bextrait\b/.test(t)) return 'parfum';
  if (/\bedc\b|\bcologne\b|\bcolonia\b/.test(t)) return 'edc';
  return '';
}

const ALIAS = {
  antoniobanderas: 'Banderas', pacorabanne: 'Rabanne', giorgioarmani: 'Armani', dsquared: 'Dsquared2', ferragamo: 'Salvatore Ferragamo',
  agatharuiz: 'Agatha Ruiz de la Prada', aquadifiore: 'Acqua Di Fiore', crandal: 'Crandall', fraganceworld: 'Fragrance World', chanson: "Chanson D'Eau",
  christiandior: 'Dior', riffs: 'Riiffs', nuzuk: 'Nusuk', emperperfumes: 'Emper', womenssecret: 'Women Secret',
};
// Casas de perfumería árabe presentes en las tiendas. Para sumar una: minúsculas, sin espacios ni signos.
const ARABES = new Set('lattafa armaf afnan maisonalhambra alharamain alwataniah swissarabian asdaaf rayhaan rasasi hamidi riiffs frenchavenue fragranceworld pariscorner zimaya emper lechameaubyemper arabiyat orientica khadlaj nusuk gulforchid anfar maisonasrar mawwal'.split(' '));
const claveMarca = m => plano(m).replace(/[^a-z0-9]/g, '');

// Cada tienda escribe la marca a su manera (DIOR / Dior): se usa la forma más común que no esté toda en mayúsculas.
function unificarMarcas(ofertas) {
  const formas = {};
  const conAlias = ofertas.map(o => ({ ...o, marca: ALIAS[claveMarca(o.marca)] ?? o.marca }));
  for (const { marca } of conAlias) (formas[claveMarca(marca)] ??= []).push(marca);
  for (const k in formas) formas[k] = masVotado(formas[k].filter(m => m !== m.toUpperCase())) ?? formas[k][0];
  return conAlias.map(o => ({ ...o, marca: formas[claveMarca(o.marca)] }));
}

// Dos ofertas con el mismo código pueden ser productos distintos: hay vendedores que cargan mal el código.
function parecidas(a, b) {
  if (a.ml && b.ml && a.ml !== b.ml || (a.tipo === 'set') !== (b.tipo === 'set')) return false;
  const A = palabras(a.marca + ' ' + a.nombre), B = palabras(b.marca + ' ' + b.nombre);
  const comunes = [...A].filter(p => B.has(p)).length;
  return comunes / Math.min(A.size, B.size) >= 0.5;
}

const claveFamilia = o => [...palabras(o.marca + ' ' + o.nombre)].sort().join(' ') + '|' + concentracion(o.nombre) + '|' + o.tipo;
export const claveNombre = o => claveFamilia(o) + '|' + o.ml;
const mediana = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const masVotado = v => { const n = {}; for (const x of v) if (x) n[x] = (n[x] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };

const idOferta = o => o.tienda.replace(/\W/g, '').toLowerCase() + '-' + o.sku;

export function agrupar(entrada) {
  const ofertas = unificarMarcas(entrada);
  const porCodigo = new Map(), sinCodigo = [];
  for (const o of ofertas) {
    const c = codigoValido(o.ean);
    if (!c) { sinCodigo.push(o); continue; }
    const grupos = porCodigo.get(c) ?? porCodigo.set(c, []).get(c);
    const g = grupos.find(g => parecidas(g[0], o));
    g ? g.push(o) : grupos.push([o]);
  }
  // El id sale del código de barras para que favoritos y enlaces sigan valiendo aunque cambien las tiendas.
  const ids = new Set();
  for (const [codigo, gs] of porCodigo) for (const g of gs) {
    g.id = codigo + (g[0].tipo === 'set' ? '-set' : '');
    if (ids.has(g.id)) g.id += '-' + idOferta(g[0]);
    ids.add(g.id);
  }
  const grupos = [...porCodigo.values()].flat();

  // Sin código: solo se une si marca, nombre, tamaño y concentración coinciden exactamente con un único grupo.
  const porNombre = new Map();
  for (const g of grupos) for (const k of new Set(g.map(claveNombre))) porNombre.set(k, porNombre.has(k) ? null : g);
  for (const o of sinCodigo) {
    const k = claveNombre(o), g = o.ml && porNombre.get(k);
    if (g) g.push(o);
    else { const n = [o]; grupos.push(n); if (!porNombre.has(k)) porNombre.set(k, n); }
  }
  const perfumes = grupos.map(resumir);
  vincularTamanos(grupos, perfumes);
  return perfumes;
}

export const distintoSexo = (p, q) => [p.genero, q.genero].sort().join() === 'hombre,mujer';

// El mismo perfume en otros tamaños: alguna tienda los nombra igual salvo por los ml. De cada tamaño queda el más barato.
function vincularTamanos(grupos, perfumes) {
  const familias = new Map();
  const claves = grupos.map(g => g[0].tipo === 'set' ? [] : [...new Set(g.map(claveFamilia))]);
  claves.forEach((ks, i) => { if (perfumes[i].ml) for (const k of ks) (familias.get(k) ?? familias.set(k, []).get(k)).push(perfumes[i]); });
  perfumes.forEach((p, i) => {
    const porMl = new Map();
    if (p.ml) for (const k of claves[i]) for (const q of familias.get(k)) {
      if (q.ml !== p.ml && !distintoSexo(p, q) && !(porMl.get(q.ml)?.ofertas[0].precio <= q.ofertas[0].precio)) porMl.set(q.ml, q);
    }
    if (porMl.size) p.tamanos = [...porMl.values()].map(q => q.id);
  });
}

function resumir(g) {
  const porTienda = new Map();
  for (const o of g) if (!(porTienda.get(o.tienda)?.precio <= o.precio)) porTienda.set(o.tienda, o);
  const ofertas = [...porTienda.values()].sort((a, b) => a.precio - b.precio);
  const mejor = ofertas[0];
  // El precio de lista que declara una sola tienda puede estar inflado: la mediana entre tiendas lo corrige.
  const lista = mediana(ofertas.map(o => o.lista));
  const desc = Math.max(0, Math.round((1 - mejor.precio / lista) * 100));
  const creible = desc <= 80;
  const base = g[0];
  return {
    id: g.id ?? idOferta(base),
    marca: base.marca, nombre: base.nombre, ml: g.find(o => o.ml)?.ml ?? null, img: base.img,
    tipo: base.tipo, genero: masVotado(g.map(o => o.genero)), conc: masVotado(g.map(o => concentracion(o.nombre))), arabe: ARABES.has(claveMarca(base.marca)),
    lista: creible ? Math.round(lista) : mejor.precio, desc: creible ? desc : 0,
    ofertas: ofertas.map(({ tienda, precio, lista, url, vendedor, cuotas, hist }) => ({ tienda, precio, lista, url, vendedor, cuotas, hist })),
  };
}
