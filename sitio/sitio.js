/**
 * sitio.js — Página de venta.
 * Planes, precios y funciones salen de compartido/catalogo.js: si cambiás un
 * precio o sumás una función allá, esta página se actualiza sola.
 */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pesos = (n) => "$" + Number(n || 0).toLocaleString("es-AR");

  // Nombre del sistema y de la empresa en toda la página.
  document.querySelectorAll("[data-nombre-sistema]").forEach((n) => (n.textContent = CONFIG.nombreSistema));
  document.querySelectorAll("[data-empresa]").forEach((n) => (n.textContent = CONFIG.empresa));
  document.title = `${CONFIG.nombreSistema} · Sistema para gimnasios`;

  // Botones de WhatsApp con el mensaje de cada uno.
  const wa = (texto) => `https://wa.me/${CONFIG.whatsappVentas}?text=${encodeURIComponent(texto)}`;
  document.querySelectorAll("[data-whatsapp]").forEach((a) => {
    a.href = wa(a.dataset.whatsapp);
    a.target = "_blank";
    a.rel = "noopener";
  });

  // ------------------------------------------------------------ anuncios de Meta
  // De qué anuncio vino la visita (UTM y fbclid). Se guarda en la pestaña por si navega la página.
  const origen = (() => {
    const p = new URLSearchParams(location.search);
    const nuevo = {
      origen: p.get("utm_source") || "", campana: p.get("utm_campaign") || "", anuncio: p.get("utm_content") || "",
      fbclid: (p.get("fbclid") || "").slice(0, 120)
    };
    try {
      if (nuevo.origen || nuevo.fbclid) sessionStorage.setItem("atlas-origen", JSON.stringify(nuevo));
      return JSON.parse(sessionStorage.getItem("atlas-origen")) || nuevo;
    } catch { return nuevo; }
  })();

  // Meta Pixel: el ID se carga desde la consola (Marketing). Sin ID, no se carga nada.
  function cargarPixel(id) {
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq("init", id);
    window.fbq("track", "PageView");
  }
  let conBase = false;
  try {
    BASE.iniciar();
    conBase = true;
    BASE.obtenerMarketing().then((mk) => { if (/^\d{10,20}$/.test(mk?.pixelId || "")) cargarPixel(mk.pixelId); }).catch(() => {});
  } catch (e) { /* sin Firebase la página funciona igual */ }

  // Cada clic a WhatsApp es un contacto: evento Lead para Meta y registro en la consola.
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="https://wa.me/"]');
    if (!a) return;
    const plan = a.dataset.plan || "";
    if (window.fbq) window.fbq("track", "Lead", { content_name: plan || "general" });
    if (conBase) {
      BASE.registrarLead({
        fecha: Date.now(), plan,
        origen: origen.origen || (origen.fbclid ? "facebook" : "directo"),
        campana: origen.campana, anuncio: origen.anuncio, fbclid: origen.fbclid,
        pagina: location.pathname.slice(0, 120)
      }).catch(() => {});
    }
  });

  // ------------------------------------------------------------ planes
  // Cada tarjeta muestra para quién es, el precio, los topes y las funciones que ya andan.
  // Desde el segundo plan se listan solo las funciones que suma al anterior.
  const porId = Object.fromEntries(CATALOGO.FUNCIONES.map((f) => [f.id, f]));
  const planes = CATALOGO.enVenta();

  $("#planes-lista").innerHTML = planes.map((p, i) => {
    const destacado = p.id === "pro";
    const anterior = planes[i - 1];
    const suma = p.funciones.filter((id) => porId[id]?.lista && !anterior?.funciones.includes(id));
    const renglones = [
      ...CATALOGO.textosTopes(p.topes).map((t) => `<li><b>${esc(t)}</b></li>`),
      ...(anterior ? [`<li>Todo lo del plan de ${pesos(anterior.precio)}</li>`] : []),
      ...suma.map((id) => `<li>${esc(porId[id].nombre)}</li>`)
    ];
    return `
      <article class="plan ${destacado ? "destacado" : ""}">
        ${destacado ? '<span class="plan-cinta">Recomendado</span>' : ""}
        <h2>${esc(p.frase)}</h2>
        <p class="precio">${pesos(p.precio)}<small>/mes</small></p>
        <ul>${renglones.join("")}</ul>
        <a class="btn ${destacado ? "" : "btn-borde"}" target="_blank" rel="noopener" data-plan="${p.id}"
          href="${wa(`Hola! Me interesa el plan de ${pesos(p.precio)} para mi gimnasio. ¿Puedo probarlo 7 días?`)}">Probar 7 días gratis</a>
      </article>`;
  }).join("");
})();
