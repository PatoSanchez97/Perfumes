// "categoria" es la de perfumes de cada tienda. Casi todas usan VTEX; las que dicen woo usan WooCommerce.
// "propio" va en las que mezclan vendedores externos: reconoce al vendedor que es la propia tienda.
export const TIENDAS = [
  { nombre: 'Juleriaque', host: 'www.juleriaque.com.ar', categoria: '/100000001/' },
  { nombre: 'Rouge', host: 'www.perfumeriasrouge.com', categoria: '/100/' },
  { nombre: 'Pigmento', host: 'www.perfumeriaspigmento.com.ar', categoria: '/1/' },
  { nombre: 'Farmacity', host: 'www.farmacity.com', categoria: '/80/' },
  { nombre: 'Get The Look', host: 'www.getthelook.com.ar', categoria: '/925/' },
  { nombre: 'Simplicity', host: 'www.simplicity.com.ar', categoria: '/14/' },
  { nombre: 'FarmaOnline', host: 'www.farmaonline.com', categoria: '/30000/' },
  { nombre: 'Farmaplus', host: 'www.farmaplus.com.ar', categoria: '/8/' },
  { nombre: 'Farmaplus', host: 'www.farmaplus.com.ar', categoria: '/336/' },
  { nombre: 'Carrefour', host: 'www.carrefour.com.ar', categoria: '/402/514/515/', propio: /carrefour/i },
  { nombre: 'Beauty24', host: 'www.beauty24.com.ar', categoria: '/100/' },
  { nombre: 'Farmacias del Pueblo', host: 'www.farmaciasdelpueblo.com.ar', categoria: '/9/' },
  { nombre: 'OnCity', host: 'www.oncity.com', categoria: '/4/37/', propio: /on ?city/i },
  { nombre: 'MásOnline', host: 'www.masonline.com.ar', categoria: '/1000037/2000356/', propio: /mas ?online/i },
  { nombre: 'Perfumes Cardales', host: 'perfumescardales.com.ar', categoria: '24', woo: true },
  { nombre: 'Perfumes Cardales', host: 'perfumescardales.com.ar', categoria: '391', woo: true },
];
