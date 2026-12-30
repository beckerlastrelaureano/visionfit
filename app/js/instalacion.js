/**
 * instalacion.js — La app se instala con el nombre y el logo de cada gimnasio.
 * -----------------------------------------------------------------------
 * El navegador lee el nombre y el ícono de un "manifest". Acá se arma uno por
 * gimnasio apenas se sabe cuál es, y se rehace si el dueño cambia el logo.
 * Sin logo, el ícono son las iniciales sobre el color del gimnasio.
 */
const Instalacion = (() => {
  // Debajo del ícono entran unas 12 letras: "Gimnasio Focus" queda "Focus".
  function nombreCorto(nombre) {
    if (nombre.length <= 12) return nombre;
    return nombre.replace(/^(gimnasio|gym)\s+/i, '') || nombre;
  }

  function cargarImagen(src) {
    return new Promise((listo, falla) => {
      const img = new Image();
      img.onload = () => listo(img);
      img.onerror = falla;
      img.src = src;
    });
  }

  // El contenido queda en el centro: Android recorta los bordes en círculo.
  function dibujar(tam, gym, logo) {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = tam;
    const c = lienzo.getContext('2d');
    c.fillStyle = logo ? '#ffffff' : gym.acento || '#0F5D75';
    c.fillRect(0, 0, tam, tam);
    if (logo) {
      const escala = (tam * 0.7) / Math.max(logo.width, logo.height);
      const [w, h] = [logo.width * escala, logo.height * escala];
      c.drawImage(logo, (tam - w) / 2, (tam - h) / 2, w, h);
    } else {
      c.fillStyle = '#ffffff';
      c.font = `700 ${Math.round(tam * 0.38)}px "Space Grotesk", Arial, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(UI.iniciales(gym.nombre), tam / 2, tam * 0.52);
    }
    return lienzo.toDataURL('image/png');
  }

  function poner(etiqueta, clave, valor, datos) {
    let nodo = document.head.querySelector(`${etiqueta}[${clave}="${valor}"]`);
    if (!nodo) {
      nodo = document.createElement(etiqueta);
      nodo.setAttribute(clave, valor);
      document.head.append(nodo);
    }
    Object.assign(nodo, datos);
  }

  let anterior = '';
  let turno = 0;

  async function preparar(gym) {
    const este = ++turno;
    const logo = gym.logo ? await cargarImagen(gym.logo).catch(() => null) : null;
    if (este !== turno) return; // ya se pidió otro más nuevo
    const icono = (tam) => ({ src: dibujar(tam, gym, logo), sizes: `${tam}x${tam}`, type: 'image/png' });
    const chico = icono(192);
    const grande = icono(512);
    const inicio = new URL(`./?g=${encodeURIComponent(GID)}`, APP_DIR).href;
    const manifest = {
      id: inicio, // cada gimnasio es una app distinta en el celular
      name: gym.nombre,
      short_name: nombreCorto(gym.nombre),
      description: 'Tu rutina, tus clases y tu cuota.',
      lang: 'es',
      start_url: inicio,
      scope: new URL('../', APP_DIR).href, // la dirección corta (dominio/gimnasio) queda adentro
      display: 'standalone',
      background_color: '#0A0C0E',
      theme_color: '#0A0C0E',
      icons: [chico, grande, { ...grande, purpose: 'maskable' }]
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
    poner('link', 'rel', 'manifest', { href: url });
    poner('link', 'rel', 'icon', { href: chico.src, type: 'image/png' });
    // iPhone
    poner('link', 'rel', 'apple-touch-icon', { href: chico.src });
    poner('meta', 'name', 'apple-mobile-web-app-title', { content: nombreCorto(gym.nombre) });
    poner('meta', 'name', 'apple-mobile-web-app-capable', { content: 'yes' });
    if (anterior) URL.revokeObjectURL(anterior);
    anterior = url;
  }

  return { preparar, nombreCorto };
})();
