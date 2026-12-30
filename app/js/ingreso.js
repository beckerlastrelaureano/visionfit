/**
 * ingreso.js — Ingreso con QR en la puerta.
 * El cartel lleva a dominio/gimnasio#/ingreso. El alumno lo escanea con la
 * cámara y queda registrado (ver VistaAlumno). El dueño y los profes ven acá
 * el cartel para imprimir y quién fue llegando.
 */

const Ingreso = (() => {
  const { $, esc, ic } = U;
  const { estado, avatar, cabecera, chipCuota, panelVacio, conCarga } = UI;
  const QR_URL = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
  const CADA_MS = 60000;

  // El gimnasio de la página /demo no tiene dirección propia: se abre con ?g=.
  const enlace = () => `${GID === 'demo' ? `${new URL('./', APP_DIR)}?g=demo&demo&plan=${estado.plataforma.plan}` : location.href.split('#')[0]}#/ingreso`;

  async function imagenQR(texto) {
    await U.cargarScript(QR_URL);
    const q = qrcode(0, 'M');
    q.addData(texto);
    q.make();
    return q.createDataURL(10, 2);
  }

  function imprimir(qr) {
    const caja = document.createElement('div');
    caja.className = 'solo-impresion cartel';
    caja.innerHTML = `<h1>${esc(estado.gym.nombre)}</h1><p class="cartel-titulo">Registrá tu ingreso</p><img src="${qr}" alt="">
      <p>Abrí la cámara del celular, apuntá al código y tocá el enlace.</p><p>La primera vez te pide tu DNI y tu PIN.</p>`;
    document.body.appendChild(caja);
    window.addEventListener('afterprint', () => caja.remove(), { once: true });
    window.print();
  }

  async function panel(cont) {
    const alumnos = await Datos.listarAlumnos();
    const esDueno = estado.sesion.rol === 'dueno';
    cont.innerHTML = `${cabecera({ titulo: 'Ingreso', sub: 'Pegá el cartel en la puerta. El alumno lo escanea y su llegada aparece acá.' })}
      <div class="grilla-auto">
        <section class="panel col" style="padding:22px;gap:16px;align-items:center"><h2 class="t-titulo">Cartel de la puerta</h2>
          <img class="qr qr-grande" id="qr-ingreso" alt="Código QR para registrar el ingreso">
          <button class="btn btn-primario" id="imprimir" disabled>${ic('descargar')}Imprimir cartel</button>
          <p class="t-tenue" style="font-size:12px;text-align:center">Es el mismo código todos los días. Alguien que guarde el enlace podría registrarse sin venir.</p></section>
        <section class="panel" style="overflow:hidden"><div class="panel-cab"><h2 class="t-titulo">Llegaron hoy</h2>
            <span class="fila" style="gap:8px"><span class="chip chip-neutro t-num" id="cuantos">0</span><button class="btn btn-secundario btn-chico" id="actualizar">Actualizar</button></span></div>
          <div id="llegadas"></div></section></div>`;
    const caja = $('#llegadas', cont);

    async function pintar() {
      const lista = (await Datos.ingresosDe(U.hoy())).sort((a, b) => b.hora.localeCompare(a.hora));
      $('#cuantos', cont).textContent = lista.length;
      caja.innerHTML = lista.map((i) => {
        const a = alumnos.find((x) => x.dni === i.dni);
        const nombre = a?.nombre || `DNI ${i.dni}`;
        return `<div class="lista-fila" style="cursor:default">${avatar(nombre)}<div class="datos"><strong>${esc(nombre)}</strong><small class="t-num">${esc(i.hora)}</small></div>
          ${esDueno && a && UI.activa('alumnos') ? chipCuota(U.estadoCuota(a.vence)) : ''}</div>`;
      }).join('') || panelVacio('Todavía no registró su ingreso nadie.');
    }
    $('#actualizar', cont).addEventListener('click', (e) => conCarga(e.target, pintar));
    // Se actualiza sola mientras la pantalla esté abierta y a la vista.
    const reloj = setInterval(() => {
      if (!caja.isConnected) return clearInterval(reloj);
      if (!document.hidden) pintar().catch(console.error);
    }, CADA_MS);
    await pintar();
    try {
      const qr = await imagenQR(enlace());
      $('#qr-ingreso', cont).src = qr;
      $('#imprimir', cont).disabled = false;
      $('#imprimir', cont).addEventListener('click', () => imprimir(qr));
    } catch (e) { console.error(e); U.aviso('No se pudo armar el código. Revisá la conexión.', 'error'); }
  }

  return { panel };
})();
