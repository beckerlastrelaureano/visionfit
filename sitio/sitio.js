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
  const ejemplo = $("[data-ejemplo-enlace]");
  if (ejemplo) ejemplo.textContent = `${location.host || "tusitio.com"}/tu-gimnasio`;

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
  // Planes que se muestran como tarjeta (Básico Rutinas va como variante del Básico).
  const VISIBLES = [
    { id: "basico", frase: "Para el gimnasio chico que quiere cobrar a tiempo." },
    { id: "pro", frase: "Para el gimnasio con varias actividades y profes.", destacado: true },
    { id: "premium", frase: "Todo, más la experiencia que hace que tus alumnos vuelvan." }
  ];
  const porId = Object.fromEntries(CATALOGO.FUNCIONES.map((f) => [f.id, f]));

  $("#planes-lista").innerHTML = VISIBLES.map(({ id, frase, destacado }) => {
    const p = CATALOGO.PLANES[id];
    const funciones = p.funciones.map((f) => porId[f]).filter(Boolean);
    const listas = funciones.filter((f) => f.lista);
    const pronto = funciones.filter((f) => !f.lista);
    return `
      <article class="plan ${destacado ? "destacado" : ""}">
        ${destacado ? '<span class="plan-cinta">El más elegido</span>' : ""}
        <h3>${esc(p.nombre)}</h3>
        <p class="plan-frase">${esc(frase)}</p>
        <p class="precio">${pesos(p.precio)}<small>/mes</small></p>
        <ul>
          ${listas.map((f) => `<li>${esc(f.nombre)}</li>`).join("")}
          ${pronto.map((f) => `<li class="li-pronto">${esc(f.nombre)} <span class="pronto">Próximamente</span></li>`).join("")}
        </ul>
        <a class="btn ${destacado ? "" : "btn-borde"}" target="_blank" rel="noopener" data-plan="${id}"
          href="${wa(`Hola! Me interesa el plan ${p.nombre} para mi gimnasio. ¿Puedo probarlo 7 días?`)}">Probar ${esc(p.nombre)}</a>
      </article>`;
  }).join("");

  const rutinas = CATALOGO.PLANES.basicoRutinas;
  if (rutinas) {
    $("#nota-rutinas").textContent =
      `¿Solo necesitás rutinas? El Básico también viene en versión ${rutinas.nombre} (${pesos(rutinas.precio)}/mes): ` +
      rutinas.funciones.map((f) => porId[f]?.nombre).filter(Boolean).join(" y ").toLowerCase() + ".";
  }

  // ------------------------------------------------------------ comparación
  const columnas = VISIBLES.map((v) => ({ id: v.id, nombre: CATALOGO.PLANES[v.id].nombre, set: new Set(CATALOGO.PLANES[v.id].funciones) }));
  const filas = Object.entries(CATALOGO.GRUPOS).map(([gr, titulo]) => {
    const fs = CATALOGO.FUNCIONES.filter((f) => f.grupo === gr);
    return `<tr class="grupo"><th colspan="${columnas.length + 1}" scope="colgroup">${esc(titulo)}</th></tr>` + fs.map((f) => `
      <tr>
        <th scope="row">${esc(f.nombre)}${f.lista ? "" : ' <span class="pronto">Próximamente</span>'}<small>${esc(f.detalle)}</small></th>
        ${columnas.map((c) => `<td>${c.set.has(f.id) ? '<span class="si" aria-label="Incluido">✓</span>' : '<span class="no" aria-label="No incluido">—</span>'}</td>`).join("")}
      </tr>`).join("");
  }).join("");
  $("#tabla-funciones").innerHTML = `
    <thead><tr><th scope="col">Función</th>${columnas.map((c) => `<th scope="col">${esc(c.nombre)}</th>`).join("")}</tr></thead>
    <tbody>${filas}</tbody>`;

  // ------------------------------------------------------------ aparición suave
  const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reducir && "IntersectionObserver" in window) {
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("visible"); obs.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll(".bloque, .cierre").forEach((el) => { el.classList.add("aparece"); obs.observe(el); });
  }
})();
