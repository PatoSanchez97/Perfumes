const $ = id => document.getElementById(id), TOPE = 30;
traerDatos().then(({ fecha, productos }) => {
  const buscar = crearBuscador(productos.map(p => p[1] + ' ' + p[2]));
  const inicial = `${productos.length.toLocaleString('es-AR')} productos. Precios del ${new Date(fecha).toLocaleDateString('es-AR')}.`;
  const pintar = () => {
    const consulta = $('q').value.trim();
    $('lista').replaceChildren();
    if (consulta.length < 2) { $('estado').textContent = inicial; return; }
    const { coincide } = buscar(consulta), hallados = productos.filter((_, i) => coincide(i)).sort((a, b) => b[3].length - a[3].length);
    $('estado').textContent = hallados.length > TOPE ? `${hallados.length} resultados, estos son los de más tiendas` : hallados.length ? `${hallados.length} resultado${hallados.length > 1 ? 's' : ''}` : 'No encontramos ese perfume.';
    for (const [id, marca, nombre, ofertas] of hallados.slice(0, TOPE)) {
      const a = Object.assign(document.createElement('a'), { href: `${SITIO}#p=${encodeURIComponent(id)}`, target: '_blank' });
      const precio = document.createElement('strong'), donde = document.createElement('small');
      precio.textContent = pesos(ofertas[0][1]);
      donde.textContent = `en ${ofertas[0][0]}${ofertas.length > 1 ? ` · ${ofertas.length} tiendas` : ''}`;
      a.append(`${marca} ${nombre}`, precio, donde);
      $('lista').append(a);
    }
  };
  $('q').oninput = pintar;
  pintar();
}, () => { $('estado').textContent = 'No pudimos cargar los precios. Revisá tu conexión y volvé a abrir Frasquito.'; });
