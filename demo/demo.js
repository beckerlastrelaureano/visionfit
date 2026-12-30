/**
 * demo.js — Página /demo: la app real en modo demo, adentro de un celular.
 * Cada visitante juega con su propia copia de ejemplo (queda en su navegador).
 * El gimnasio "demo" lo arma compartido/base.js con el plan elegido (?plan=).
 */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pesos = (n) => "$" + Number(n || 0).toLocaleString("es-AR");

  document.querySelectorAll("[data-nombre-sistema]").forEach((n) => (n.textContent = CONFIG.nombreSistema));
  document.querySelectorAll("[data-empresa]").forEach((n) => (n.textContent = CONFIG.empresa));
  document.querySelectorAll("[data-whatsapp]").forEach((a) => {
    a.href = `https://wa.me/${CONFIG.whatsappVentas}?text=${encodeURIComponent(a.dataset.whatsapp)}`;
    a.target = "_blank"; a.rel = "noopener";
  });

  const PLANES = CATALOGO.enVenta().map((p) => p.id);
  const COLOR = { basico: "#2e8b57", pro: "#2457a6", premium: "#c0392b" };
  let como = "dueno";
  let plan = "pro";
  try {
    const p = new URLSearchParams(location.search);
    if (["dueno", "profe", "alumno"].includes(p.get("como"))) como = p.get("como");
    if (PLANES.includes(p.get("plan"))) plan = p.get("plan");
  } catch { /* valores por defecto */ }

  const tiene = (f) => CATALOGO.PLANES[plan].funciones.includes(f);

  // Qué puede hacer cada rol con el plan elegido (solo funciones listas).
  function queVe() {
    const lista = [];
    const topes = CATALOGO.PLANES[plan].topes;
    const add = (cond, texto) => { if (cond) lista.push(texto); };
    if (como === "dueno") {
      add(true, `${CATALOGO.textosTopes(topes).join(" · ")}.`);
      add(tiene("alumnos"), "Alta de alumnos con su celular y sus actividades.");
      add(tiene("alumnos"), "Cobro de cuotas, vencimientos y quién debe, de un vistazo.");
      add(tiene("whatsapp"), "Lista para avisar por WhatsApp a quien debe o le vence la cuota.");
      add(tiene("actividades"), "Actividades con turnos, horarios y cupos.");
      add(tiene("asistencia"), tiene("actividades") ? "Asistencia del día y de cada clase." : "Asistencia del día.");
      add(tiene("equipo"), "Profes y recepción, cada uno con su acceso.");
      add(tiene("reparto"), "Cuánto le corresponde a cada profe a fin de mes.");
      add(tiene("reportes"), "Reportes del mes: cobros, altas y quién no renovó.");
      add(tiene("ingresoQR"), "Cartel con QR para la puerta y la lista de quién fue llegando.");
      add(tiene("rutinas"), "Rutinas para cada alumno.");
      add(tiene("ejercicios"), "Banco de ejercicios con animación.");
    } else if (como === "profe") {
      if (!tiene("equipo")) return null;
      add(tiene("asistencia"), "Toma asistencia de sus clases desde el celular.");
      add(tiene("actividades"), "Ve sus turnos y anota alumnos en cada horario.");
      add(true, "Ve solo a los alumnos de sus actividades.");
      add(tiene("rutinas"), "Arma y asigna rutinas.");
      add(tiene("progreso"), "Mira el progreso de cada alumno.");
      add(tiene("ejercicios"), "Elige ejercicios del banco con animación.");
    } else {
      add(tiene("alumnos"), "Su cuota: cuánto paga y cuándo vence.");
      add(tiene("rutinas"), "Su rutina del día, ejercicio por ejercicio, con animación, series y descanso.");
      add(tiene("rutinas"), "Anota los kilos que levanta y marca su asistencia.");
      add(tiene("progreso"), "Su progreso en gráficos: peso, medidas y kilos por ejercicio.");
      add(tiene("actividades"), "Su próxima clase y las clases del mes.");
      add(tiene("whatsapp"), "Un botón para escribirle al gimnasio.");
    }
    return lista;
  }

  const PIES = {
    dueno: "Entraste con el DNI del dueño de ejemplo.",
    profe: "Entraste como Diego, un profe de ejemplo.",
    alumno: "Entraste como Juan, un alumno de ejemplo, con su PIN."
  };

  function pintar() {
    document.querySelectorAll("#roles [data-como]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.como === como)));
    $("#planes").innerHTML = PLANES.map((id) => {
      const p = CATALOGO.PLANES[id];
      return `<button type="button" role="tab" data-plan="${id}" aria-selected="${id === plan}" style="--c:${COLOR[id]}">
        <span class="punto"></span>${pesos(p.precio)}</button>`;
    }).join("");

    const lista = queVe();
    const { precio, frase } = CATALOGO.PLANES[plan];
    const rol = { dueno: "El dueño", profe: "El profe", alumno: "El alumno" }[como];
    $("#detalle").innerHTML = lista
      ? `<h2>${rol} con el plan de ${pesos(precio)}</h2><p>${esc(frase)}</p><ul>${lista.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><p class="demo-pie">${PIES[como]}</p>`
      : `<h2>El plan de ${pesos(precio)} no incluye acceso para profes</h2><p>Es para quien trabaja solo. Con el de ${pesos(CATALOGO.PLANES.pro.precio)}, cada profe tiene su propio panel.</p>`;

    const url = new URL(`../app/?g=demo&demo&plan=${plan}&como=${como}`, location.href).href;
    $("#pantalla-completa").href = url;
    const marco = $(".marco");
    marco.classList.toggle("sin-acceso", !lista);
    $("#app").src = lista ? url : "about:blank";
    try { history.replaceState(null, "", `?como=${como}&plan=${plan}`); } catch { /* sin cambio de dirección */ }
  }

  $("#roles").addEventListener("click", (e) => { const b = e.target.closest("[data-como]"); if (b) { como = b.dataset.como; pintar(); } });
  $("#planes").addEventListener("click", (e) => { const b = e.target.closest("[data-plan]"); if (b) { plan = b.dataset.plan; pintar(); } });
  $("#reiniciar").addEventListener("click", () => {
    try {
      PLANES.forEach((id) => localStorage.removeItem(`atlas-app-demo-demo-${id}`));
      sessionStorage.removeItem("atlas-app-demo-sesion-demo");
    } catch { /* nada que borrar */ }
    pintar();
  });

  pintar();
})();
