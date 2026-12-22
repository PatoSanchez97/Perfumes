import test from 'node:test';
import assert from 'node:assert/strict';
import { agrupar, codigoValido, mililitros, tipo } from './agrupar.mjs';
import buscador from './web/buscar.js';
import { ofertasDelDia } from './web/ofertas.js';
import extension from './extension/comparar.js';
import { readFileSync } from 'node:fs';
import { paraExtension } from './extension.mjs';
import { anotar, bajaReciente } from './historial.mjs';

let n = 0;
const of = (tienda, marca, nombre, precio, lista = precio, ean = '3348901368247') =>
  ({ tienda, sku: String(++n), marca, nombre, ean, precio, lista, ml: mililitros(nombre), tipo: tipo(nombre), genero: null, img: '', url: '' });

test('código de barras: acepta UPC sin ceros y rechaza inventados', () => {
  assert.equal(codigoValido('3348901368247'), '3348901368247');
  assert.equal(codigoValido('88300107438'), codigoValido('0088300107438'));
  assert.equal(codigoValido('3348901368248'), null);
  for (const x of ['', '0000', '00000000000', undefined, '1003224+11004951']) assert.equal(codigoValido(x), null);
});
test('une el mismo código y ordena por precio', () => {
  const [g, ...resto] = agrupar([of('A', 'DIOR', 'Sauvage EDP 100 ml', 300, 400), of('B', 'Dior', 'EDP Dior Sauvage x 100 ml', 200, 400)]);
  assert.equal(resto.length, 0);
  assert.deepEqual(g.ofertas.map(o => o.precio), [200, 300]);
  assert.equal(g.desc, 50);
});
test('mismo código pero otro producto u otro tamaño: no se une', () => {
  assert.equal(agrupar([of('A', 'Lattafa', 'Al Nashama EDP 100 ml', 1), of('B', 'French Avenue', 'Luscious EDP 100ml', 1)]).length, 2);
  assert.equal(agrupar([of('A', 'Dior', 'Sauvage 100 ml', 1), of('B', 'Dior', 'Sauvage 60 ml', 1)]).length, 2);
});
test('sin código: une solo con coincidencia exacta', () => {
  const a = of('A', 'Dior', 'Sauvage EDP 100 ml', 1);
  assert.equal(agrupar([a, of('B', 'Dior', 'Sauvage EDP 100 ml', 1, 1, '')]).length, 1);
  assert.equal(agrupar([a, of('B', 'Dior', 'Sauvage EDT 100 ml', 1, 1, '')]).length, 2);
  assert.equal(agrupar([a, of('B', 'Dior', 'Sauvage Elixir EDP 100 ml', 1, 1, '')]).length, 2);
});
test('precio de lista inflado no genera un descuento falso', () => {
  const g = agrupar([of('A', 'X', 'Uno 50 ml', 90, 900), of('B', 'X', 'Uno 50 ml', 100), of('C', 'X', 'Uno 50 ml', 100)])[0];
  assert.equal(g.desc, 10);
  assert.equal(agrupar([of('A', 'X', 'Uno 50 ml', 138990, 278198000)])[0].desc, 0);
});
test('set y frasco suelto con el mismo código no se comparan; marcas se unifican', () => {
  assert.equal(agrupar([of('A', 'Dior', 'Sauvage EDP 100 ml', 2), of('B', 'Dior', 'Sauvage EDP 100 ml + Neceser', 1)]).length, 2);
  assert.equal(agrupar([of('A', 'DIOR', 'Sauvage EDP 100 ml', 1), of('B', 'Dior', 'Sauvage EDP 100 ml', 2)])[0].marca, 'Dior');
});
test('historial: guarda cambios, no repeticiones, y el último precio del día gana', () => {
  const h = {}, dia = (d, precio) => anotar(h, d, [{ tienda: 'A', sku: '1', precio }]);
  dia('2026-01-01', 100); dia('2026-01-02', 100); dia('2026-01-03', 80); dia('2026-01-03', 90);
  assert.deepEqual(h['A|1'], [['2026-01-01', 100], ['2026-01-03', 90]]);
  dia('2026-01-03', 100);
  assert.deepEqual(h['A|1'], [['2026-01-01', 100]]);
});
test('el id no cambia si una tienda se queda sin stock; los testers quedan afuera', () => {
  const a = of('A', 'Dior', 'Sauvage EDP 100 ml', 1), b = of('B', 'Dior', 'Sauvage EDP 100 ml', 2);
  assert.equal(agrupar([a, b])[0].id, agrupar([b])[0].id);
  assert.equal(tipo('Black Opium EDP 90 ml Tester'), null);
});
test('baja reciente: solo si el mejor precio realmente bajó hace poco', () => {
  const h = (...hist) => ({ hist });
  const baja = h(['2026-01-01', 100], ['2026-01-10', 80]);
  assert.deepEqual(bajaReciente([baja, h(['2026-01-01', 120])], '2026-01-12'), { antes: 100, dia: '2026-01-10', pct: 20 });
  assert.equal(bajaReciente([baja], '2026-01-30'), undefined);
  assert.equal(bajaReciente([baja, h(['2026-01-01', 80])], '2026-01-12'), undefined);
  assert.equal(bajaReciente([h(['2026-01-10', 80])], '2026-01-10'), undefined);
  assert.equal(bajaReciente([h(['2026-01-01', 80], ['2026-01-10', 90])], '2026-01-12'), undefined);
});
test('tamaño: envases múltiples, cc y nombres con número; jabones y cremas afuera', () => {
  assert.equal(mililitros('Coco Mademoiselle EDP 3 x 7 ml'), 21);
  assert.equal(mililitros('Why Not 2 x 100 ml'), 100);
  assert.equal(mililitros('Sally kids 125 cc.'), 125);
  for (const n of ['Chance Savon Liquide 400 ml', 'Cedro Hand & Body Wash 350 ml', 'Cuore Deo 123 ml']) assert.equal(tipo(n), null);
  assert.equal(tipo('Blue EDT 100 ml + Deo 150 ml'), 'set');
});
test('con muestra de regalo: se incluye como set y sin tomar los ml de la muestra', () => {
  assert.equal(tipo('Light Blue EDP Intense 1.5 Ml De Regalo'), 'set');
  assert.equal(mililitros('Light Blue EDP Intense 1.5 Ml De Regalo'), null);
  assert.equal(mililitros('Vénus Intense EDP 80 ml + Muestra 1 ml de regalo'), 80);
});
test('otros tamaños: mismo perfume y concentración, el más barato de cada tamaño, sin sets', () => {
  const r = agrupar([
    of('A', 'Dior', 'Sauvage EDP 60 ml', 60, 60, ''), of('A', 'Dior', 'Sauvage EDP 100 ml', 90, 90, ''), of('B', 'Dior', 'EDP Dior Sauvage x 200 ml', 150, 150, ''),
    of('A', 'Dior', 'Sauvage EDT 30 ml', 40, 40, ''), of('A', 'Dior', 'Sauvage Elixir EDP 30 ml', 70, 70, ''), of('A', 'Dior', 'Sauvage EDP 60 ml + Neceser', 65, 65, ''),
  ]);
  const ml = id => r.find(p => p.id === id).ml;
  assert.deepEqual(r.find(p => p.ml === 100).tamanos.map(ml).sort((a, b) => a - b), [60, 200]);
  assert.equal(r.find(p => p.nombre.includes('EDT')).tamanos, undefined);
  assert.equal(r.find(p => p.tipo === 'set').tamanos, undefined);
});
test('otros tamaños: no mezcla la versión de hombre con la de mujer', () => {
  const r = agrupar([{ ...of('A', 'Boss', 'Uno Hombre EDT 50 ml', 1, 1, ''), genero: 'hombre' }, { ...of('A', 'Boss', 'Uno Mujer EDT 100 ml', 1, 1, ''), genero: 'mujer' }]);
  assert.equal(r[0].tamanos, undefined);
});
test('buscador: tolera errores, espacios y tildes sin ensuciar las búsquedas correctas', () => {
  const buscar = buscador.crearBuscador(['Dior Sauvage EDP', 'Dior Sauvage EDT', 'CHANEL N°5 EDP', 'Carolina Herrera Good Girl', 'Lancôme La Vie Est Belle', 'Hugo Boss Bottled']);
  const r = q => { const { coincide } = buscar(q); return [0, 1, 2, 3, 4, 5].filter(coincide); };
  assert.deepEqual(r('savage'), [0, 1]);
  assert.deepEqual(r('sauvgae edt'), [1]);
  assert.deepEqual(r('channel'), [2]);
  assert.deepEqual(r('goodgirl'), [3]);
  for (const q of ['n5', 'N°5', 'chanel n 5']) assert.deepEqual(r(q), [2]);
  assert.deepEqual(r('lancome'), [4]);
  assert.deepEqual(r('xyzxyz'), []);
  assert.equal(r('').length, 6);
  assert.deepEqual(buscar('hugo boss').correcciones, []);
});

test('ofertas del día: exige 3 tiendas, limita a 2 por marca y premia lo que bajó hoy', () => {
  const p = (id, marca, desc, precios, baja) => ({ id, marca, desc, baja, tipo: 'perfume', ofertas: precios.map(precio => ({ precio })) });
  const r = ofertasDelDia([
    p('dos-tiendas', 'A', 90, [10, 100]), p('b1', 'B', 50, [50, 100, 100]), p('b2', 'B', 40, [60, 100, 100]), p('b3', 'B', 30, [70, 100, 100]),
    p('igual', 'C', 60, [100, 100, 100]), p('bajo', 'D', 45, [60, 100, 100], { dia: '2026-12-22', pct: 40 }),
  ], '2026-12-22T15:00:00Z');
  assert.deepEqual(r.map(x => x.id), ['bajo', 'b1', 'b2', 'igual']);
});

test('extensión: reconoce la página y el tamaño, y avisa si no hay con qué comparar', () => {
  const url = 'https://www.tienda.com.ar/good-girl/p?skuId=';
  const datos = { productos: [
    [['30'], 'CH', 'Good Girl 30 ml', [['Otra', 80, 'https://otra.com/x'], ['Tienda', 100, url + '1']]],
    [['80'], 'CH', 'Good Girl 80 ml', [['Tienda', 200, url + '2'], ['Otra', 250, 'https://otra.com/y']]],
    [['solo'], 'CH', 'Good Girl 150 ml', [['Tienda', 300, url + '3']]],
  ] };
  const ids = u => extension.comparar(datos, u).map(p => p.id);
  // El tamaño a la vista manda sobre la dirección, que en algunas tiendas no cambia al elegir otro.
  const ver = (u, precio) => extension.elegir(extension.comparar(datos, u), precio).map(p => p.id + ':' + p.precio);
  assert.deepEqual(ver(url + '1', 100), ['30:100']);
  assert.deepEqual(ver(url + '2', 100), ['30:100']);
  assert.deepEqual(ver(url + '2', 180), ['80:180']);
  assert.deepEqual(ver(url + '2', 120), ['30:100', '80:200', 'solo:300']);
  assert.deepEqual(ids('https://tienda.com.ar/Good-Girl/p/?utm=a'), ['30', '80', 'solo']);
  assert.deepEqual(extension.elegir(extension.comparar(datos, url + '3'), 300).map(p => p.id + p.ofertas.length), ['solo1']);
  assert.deepEqual(ids('https://www.tienda.com.ar/'), []);
  assert.equal(extension.comparar(datos, url + '1')[0].ofertas[0].precio, 80);
});

test('extensión: vale el precio que muestra la tienda, salvo que sea otro monto', () => {
  const p = { id: 'x', tienda: 'A', precio: 100, ofertas: [{ tienda: 'B', precio: 90 }, { tienda: 'A', precio: 100 }] };
  const nuevo = extension.conPrecio(p, 80);
  assert.deepEqual([nuevo.precio, nuevo.ofertas[0].tienda, nuevo.ofertas[0].precio], [80, 'A', 80]);
  assert.equal(extension.conPrecio(p, 9), p);
});

test('extensión: usa el mismo buscador que la página', () => {
  assert.equal(readFileSync('extension/buscar.js', 'utf8'), readFileSync('web/buscar.js', 'utf8'));
});

test('extensión: une códigos distintos del mismo perfume y compara los combos con el perfume solo', () => {
  const p = (id, nombre, tipo, tienda, precio, genero = 'hombre') => ({ id, marca: 'Rabanne', nombre, tipo, genero, ml: mililitros(nombre), ofertas: [{ tienda, precio, url: `https://${tienda}.com/${id}/p` }] });
  const productos = paraExtension([
    p('1', 'One Million EDT 100 ml', 'perfume', 'a', 100), p('2', 'ONE MILLION EDT 100 ML', 'perfume', 'b', 90), p('3', 'One Million EDT 100 ml', 'perfume', 'c', 95, 'mujer'),
    p('4', 'ONE MILLION EDT 100 ML + BAG', 'set', 'j', 120), p('5', 'One Million EDT 100 ml + Invictus EDT 100 ml', 'set', 'j', 200),
  ]);
  assert.deepEqual(productos.map(f => [f[0].join(), f[5]]), [['1,2', undefined], ['3', undefined], ['4', 0], ['5', undefined]]);
  const [combo] = extension.comparar({ productos }, 'https://j.com/4/p');
  assert.deepEqual([combo.sinExtras, combo.ofertas.map(o => o.tienda)], [true, ['b', 'a', 'j']]);
  assert.equal(extension.comparar({ productos }, 'https://j.com/5/p')[0].ofertas.length, 1);
});

test('extensión: en Parfumerie compara por código de barras y tamaño elegido', () => {
  const productos = [[['841'], 'CH', 'Good Girl 80 ml', [['B', 80, 'https://b.com/x']], 80]];
  const propias = [{ tienda: 'Parfumerie', nombre: 'GOOD GIRL EDP 80ML', ean: '0841', sku: 'RV1', precio: 100 }, { tienda: 'Parfumerie', nombre: 'GOOD GIRL EDP 30ML', ean: '999', sku: 'RV2', precio: 50 }, { tienda: 'Parfumerie', nombre: 'Labial', ean: '5', sku: 'RV3', precio: 9 }];
  const ver = u => extension.comparar({ productos }, u, propias).map(p => p.sku + ':' + p.ofertas.map(o => o.tienda));
  assert.deepEqual(ver('https://www.parfumerie.com.ar/good-girl-edp'), ['RV1:B,Parfumerie', 'RV2:Parfumerie']);
  assert.deepEqual(ver('https://www.parfumerie.com.ar/good-girl-edp-rp9-rv1'), ['RV1:B,Parfumerie']);
});
