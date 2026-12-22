const $ = id => document.getElementById(id), TOPE = 300;
traerDatos().then(({ fecha, productos }) => {
  const buscar = crearBuscador(productos.map(p => p[1] + ' ' + p[2]));
  const inicial = `${productos.length.toLocaleString('es-AR')} productos. Precios del ${new Date(fecha).toLocaleDateString('es-AR')}.`;
  const pintar = () => {
    const consulta = $('q').value.trim();
    $('lista').replaceChildren();
    if (consulta.length < 2) { $('estado').textContent = inicial; return; }
    const { coincide } = buscar(consulta), hallados = productos.filter((_, i) => coincide(i))
      // Primero por tamaño y, dentro de cada tamaño, del más barato al más caro. Los que no dicen los ml van al final.
      .sort((a, b) => (a[4] ?? Infinity) - (b[4] ?? Infinity) || a[3][0][1] - b[3][0][1] || 0);
    $('estado').textContent = hallados.length > TOPE ? `${hallados.length} resultados. Mostramos ${TOPE}: escribí algo más para achicar la lista` : hallados.length ? `${hallados.length} resultado${hallados.length > 1 ? 's' : ''}` : 'No encontramos ese perfume.';
    let tamano;
    for (const [, marca, nombre, todas, ml] of hallados.slice(0, TOPE)) {
      const ofertas = deOtras([, , , todas]);
      if (ml !== tamano) {
        tamano = ml;
        $('lista').append(Object.assign(document.createElement('h2'), { textContent: ml ? `${ml.toLocaleString('es-AR')} ml` : 'Sin tamaño informado' }));
      }
      const d = document.createElement('details'), titulo = document.createElement('summary');
      const precio = document.createElement('strong'), donde = document.createElement('small');
      precio.textContent = pesos(ofertas[0].precio);
      donde.textContent = `en ${ofertas[0].tienda}${ofertas.length > 1 ? ` · ${ofertas.length} tiendas` : ''}`;
      titulo.append(`${marca} ${nombre}`, precio, donde);
      d.append(titulo, ...ofertas.map(({ tienda, precio: monto, url }) => {
        const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' }), b = document.createElement('b');
        b.textContent = pesos(monto);
        a.append(tienda, b);
        return a;
      }));
      $('lista').append(d);
    }
  };
  $('q').oninput = pintar;
  pintar();
}, () => { $('estado').textContent = 'No pudimos cargar los precios. Revisá tu conexión y volvé a abrir Frasquito.'; });
