/**
 * admin.js — Consola de Becker Design.
 * Vistas (en el # de la dirección):
 *   #/gimnasios  lista de gimnasios, alta y ficha (plan, interruptores, pagos, exportar)
 *   #/funciones  todas las funciones del sistema y en qué gimnasio está cada una
 *   #/planes     qué trae cada plan y su precio (se edita en compartido/catalogo.js)
 *   #/marketing  Meta Pixel de la página de venta y contactos que llegan de los anuncios
 * Cada cambio se guarda al instante; el gimnasio lo ve al recargar su app (F5).
 */

(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pesos = (n) => "$" + Number(n || 0).toLocaleString("es-AR");
  const fecha = (iso) => iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "short" }) : "—";
  const fechaHora = (ms) => new Date(ms).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const principal = () => $("#principal");

  const TEXTO_ESTADO = { activo: "Activo", prueba: "En prueba", suspendido: "Suspendido", pruebaVencida: "Prueba vencida" };
  const RESERVADAS = ["admin", "app", "compartido", "sitio", "demo"];
  // "A medida" aparece recién cuando hay alguna función en ese grupo.
  const gruposConFunciones = () => Object.entries(CATALOGO.GRUPOS).filter(([gr]) => CATALOGO.FUNCIONES.some((f) => f.grupo === gr));
  const TOTAL_FUNCIONES = CATALOGO.FUNCIONES.length;

  let gimnasios = [];
  let leads = [];
  let abierto = null;   // gid de la ficha abierta
  let filtroEstado = "";
  let textoBusqueda = "";

  // ------------------------------------------------------------ utilidades
  let timerAviso;
  function avisar(texto, mal = false) {
    const a = $("#aviso");
    a.textContent = texto;
    a.classList.toggle("mal", mal);
    a.hidden = false;
    clearTimeout(timerAviso);
    timerAviso = setTimeout(() => (a.hidden = true), 2800);
  }
  const enlaceApp = (gid) => { const u = new URL(`../${encodeURIComponent(gid)}`, location.href); u.search = ""; u.hash = ""; return u.href; };
  const pagoVencido = (g) => g.estado === "activo" && g.facturacion.vencePago && g.facturacion.vencePago < BASE.hoy();
  const planDe = (id) => CATALOGO.PLANES[id] || { nombre: id, funciones: [] };
  const chipPlan = (id) => `<span class="plan plan-${esc(id)}">${esc(planDe(id).nombre)}</span>`;
  const chipEstado = (g) => { const e = estadoEfectivo(g); return `<span class="estado est-${e}">${TEXTO_ESTADO[e] || e}</span>`; };
  const activas = (g) => Object.values(g.funciones || {}).filter(Boolean).length;
  function slug(t) {
    return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  }
  const cabecera = (titulo, texto, acciones = "") =>
    `<header class="cabecera"><div><h1>${titulo}</h1>${texto ? `<p>${texto}</p>` : ""}</div><div class="cabecera-acciones">${acciones}</div></header>`;

  // ------------------------------------------------------------ sesión
  function mostrarLogin() {
    $("#vista-panel").hidden = true;
    $("#vista-login").hidden = false;
    $("#login-ayuda").textContent = BASE.ayudaLogin;
  }

  async function mostrarConsola(usuario) {
    $("#vista-login").hidden = true;
    $("#vista-panel").hidden = false;
    $("#chip-demo").hidden = BASE.modo !== "demo";
    $("#usuario").textContent = usuario;
    await cargar();
    enrutar();
  }

  $("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector("button");
    btn.disabled = true;
    $("#login-error").textContent = "";
    try { await BASE.login(f.email.value, f.clave.value); }
    catch (err) { $("#login-error").textContent = err.message; }
    finally { btn.disabled = false; }
  });
  $("#btn-salir").addEventListener("click", () => BASE.salir());

  async function cargar() {
    try {
      [gimnasios, leads] = await Promise.all([BASE.listarGimnasios(), BASE.listarLeads().catch(() => [])]);
      gimnasios.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    } catch (err) {
      principal().innerHTML = `<p class="vacio">${esc(err.message)}</p>`;
      return;
    }
    contarLeads();
  }
  function contarLeads() {
    const nuevos = leads.filter((l) => l.estado === "nuevo").length;
    $("#contador-leads").hidden = !nuevos;
    $("#contador-leads").textContent = nuevos;
  }

  // ------------------------------------------------------------ rutas
  const VISTAS = { gimnasios: vistaGimnasios, funciones: vistaFunciones, planes: vistaPlanes, marketing: vistaMarketing };
  function enrutar() {
    if ($("#vista-panel").hidden) return;
    const nombre = location.hash.slice(2).split("/")[0];
    const vista = VISTAS[nombre] ? nombre : "gimnasios";
    $$(".lateral-nav a").forEach((a) => a.classList.toggle("activo", a.dataset.vista === vista));
    VISTAS[vista]();
  }
  window.addEventListener("hashchange", () => { enrutar(); principal().focus({ preventScroll: true }); });
  function repintar() {
    const vista = location.hash.slice(2).split("/")[0] || "gimnasios";
    if (vista === "gimnasios" && $("#filas")) { pintarFilas(); pintarIndicadores(); }
    else if (vista !== "marketing") enrutar();
    if (abierto) pintarFicha(abierto);
  }

  // ============================================================ GIMNASIOS
  function vistaGimnasios() {
    principal().innerHTML = `
      ${cabecera("Gimnasios", "Cada gimnasio con su plan, su estado y lo que paga. Tocá uno para cambiar su plan o sus funciones.",
        '<button class="btn btn-principal" id="btn-nuevo" type="button">Nuevo gimnasio</button>')}
      <section class="indicadores" id="indicadores" aria-label="Resumen"></section>
      <div class="herramientas">
        <input type="search" id="buscar" placeholder="Buscar por nombre o dirección" aria-label="Buscar gimnasio" value="${esc(textoBusqueda)}">
        <div class="segmentos" role="group" aria-label="Filtrar por estado">
          ${[["", "Todos"], ["activo", "Activos"], ["prueba", "En prueba"], ["suspendido", "Suspendidos"], ["debe", "Deben"]]
            .map(([v, t]) => `<button type="button" data-filtro="${v}" class="${filtroEstado === v ? "activo" : ""}">${t}</button>`).join("")}
        </div>
      </div>
      <div class="tabla-caja"><table>
        <thead><tr><th>Gimnasio</th><th>Plan</th><th>Estado</th><th class="ocultar-tel">Funciones</th><th class="ocultar-tel">Pagado hasta</th><th class="derecha">Cuota</th></tr></thead>
        <tbody id="filas"></tbody>
      </table></div>`;

    $("#btn-nuevo").addEventListener("click", abrirAlta);
    $("#buscar").addEventListener("input", (e) => { textoBusqueda = e.target.value; pintarFilas(); });
    $(".segmentos").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filtro]");
      if (!b) return;
      filtroEstado = b.dataset.filtro;
      $$(".segmentos button").forEach((x) => x.classList.toggle("activo", x === b));
      pintarFilas();
    });
    $("#filas").addEventListener("click", (e) => {
      if (e.target.closest("[data-crear]")) return abrirAlta();
      const f = e.target.closest("[data-gid]");
      if (f) abrirFicha(f.dataset.gid);
    });
    $("#filas").addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const f = e.target.closest("[data-gid]");
      if (f) abrirFicha(f.dataset.gid);
    });
    pintarIndicadores();
    pintarFilas();
  }

  function pintarIndicadores() {
    const est = (g) => estadoEfectivo(g);
    const act = gimnasios.filter((g) => est(g) === "activo");
    const mensual = act.reduce((s, g) => s + Number(g.facturacion.precio || 0), 0);
    const deben = gimnasios.filter(pagoVencido).length;
    $("#indicadores").innerHTML = `
      <div class="indicador"><b>${gimnasios.length}</b><span>Gimnasios</span></div>
      <div class="indicador"><b>${act.length}</b><span>Activos</span></div>
      <div class="indicador"><b>${gimnasios.filter((g) => est(g) === "prueba").length}</b><span>En prueba</span></div>
      <div class="indicador"><b>${pesos(mensual)}</b><span>Ingreso mensual</span></div>
      <div class="indicador ${deben ? "alerta" : ""}"><b>${deben}</b><span>Con pago vencido</span></div>`;
  }

  function pintarFilas() {
    const q = slug(textoBusqueda);
    const visibles = gimnasios.filter((g) => {
      if (q && !slug(g.nombre).includes(q) && !g.gid.includes(q)) return false;
      if (filtroEstado === "debe") return pagoVencido(g);
      if (filtroEstado) return g.estado === filtroEstado;
      return true;
    });
    if (!visibles.length) {
      $("#filas").innerHTML = `<tr><td colspan="6"><div class="vacio">${gimnasios.length
        ? "Ningún gimnasio coincide con la búsqueda."
        : 'Todavía no hay gimnasios.<br><button class="btn btn-principal" type="button" data-crear>Crear el primero</button>'}</div></td></tr>`;
      return;
    }
    $("#filas").innerHTML = visibles.map((g) => {
      const n = activas(g);
      const medida = CATALOGO.excepciones(g).length;
      const f = g.facturacion;
      return `<tr class="clic" data-gid="${esc(g.gid)}" tabindex="0">
        <td><div class="celda-gym"><span class="punto" style="background:${esc(g.acento || "#2f6b6b")}"></span>
          <div><strong>${esc(g.nombre)}</strong><small>/${esc(g.gid)}${f.dueno ? " · " + esc(f.dueno) : ""}</small></div></div></td>
        <td>${chipPlan(g.plan)}</td>
        <td>${chipEstado(g)}</td>
        <td class="ocultar-tel"><span class="medidor"><i style="--p:${Math.round((n / TOTAL_FUNCIONES) * 100)}%"></i>${n} de ${TOTAL_FUNCIONES}${medida ? ` · ${medida} a medida` : ""}</span></td>
        <td class="ocultar-tel num ${pagoVencido(g) ? "debe" : ""}">${g.estado === "prueba" ? `Prueba hasta ${fecha(g.venceAlta)}` : fecha(f.vencePago)}</td>
        <td class="derecha num">${pesos(f.precio)}</td>
      </tr>`;
    }).join("");
  }

  // ------------------------------------------------------------ ficha
  function abrirFicha(gid) { abierto = gid; $("#capa-ficha").hidden = false; pintarFicha(gid); }
  function cerrarFicha() { abierto = null; $("#capa-ficha").hidden = true; }
  $("#capa-ficha").addEventListener("click", (e) => { if (e.target.id === "capa-ficha") cerrarFicha(); });

  async function pintarFicha(gid) {
    const g = gimnasios.find((x) => x.gid === gid);
    if (!g) return cerrarFicha();
    const base = CATALOGO.funcionesDePlan(g.plan);
    const f = g.facturacion;
    const enlace = enlaceApp(gid);
    const scroll = $(".ficha").scrollTop;

    const grupos = gruposConFunciones().map(([gr, titulo]) => {
      const filas = CATALOGO.FUNCIONES.filter((x) => x.grupo === gr).map((fn) => {
        const on = !!g.funciones?.[fn.id];
        let marca = "";
        if (on && !base[fn.id]) marca = '<span class="etiqueta marca-func etq-extra">Extra</span>';
        if (!on && base[fn.id]) marca = '<span class="etiqueta marca-func etq-quitada">Quitada</span>';
        if (!fn.lista) marca += '<span class="etiqueta marca-func etq-pronto">Próximamente</span>';
        return `<div class="func">
            <div class="func-texto"><strong>${esc(fn.nombre)}</strong>${marca}<small>${esc(fn.detalle)}</small></div>
            <label class="switch ${on && !base[fn.id] ? "extra" : ""}" aria-label="${esc(fn.nombre)}"><input type="checkbox" data-funcion="${fn.id}" ${on ? "checked" : ""}><span></span></label>
          </div>`;
      }).join("");
      return `<h4>${titulo}</h4>${filas}`;
    }).join("");

    const opcionesPlan = Object.entries(CATALOGO.PLANES).filter(([id, p]) => !p.retirado || id === g.plan).map(([id, p]) =>
      `<option value="${id}" ${id === g.plan ? "selected" : ""}>${p.retirado ? esc(p.nombre) : `${pesos(p.precio)} · ${esc(p.frase)}`}</option>`).join("");

    const botones = [];
    if (g.estado !== "activo") botones.push('<button class="btn btn-principal btn-chico" data-accion="activar">Activar (pagó)</button>');
    if (g.estado === "activo") botones.push('<button class="btn btn-chico" data-accion="mes">Sumar 1 mes pagado</button>');
    if (g.estado === "prueba") botones.push(`<button class="btn btn-chico" data-accion="extender">Extender prueba ${CONFIG.diasPrueba} días</button>`);
    if (g.estado !== "suspendido") botones.push('<button class="btn btn-peligro btn-chico" data-accion="suspender">Suspender</button>');

    $("#ficha").innerHTML = `
      <div class="ficha-cab">
        <div>
          <h2 id="ficha-titulo">${esc(g.nombre)}</h2>
          <div class="meta">${chipPlan(g.plan)}${chipEstado(g)}${g.estado === "prueba" ? `<span>hasta ${fecha(g.venceAlta)}</span>` : ""}</div>
        </div>
        <button class="cerrar" type="button" aria-label="Cerrar" data-accion="cerrar">×</button>
      </div>
      <div class="ficha-cuerpo">
        <section class="seccion">
          <h3>Dirección de la app</h3>
          <div class="enlace">
            <input readonly value="${esc(enlace)}" aria-label="Dirección de la app">
            <button class="btn btn-chico" data-accion="copiar">Copiar</button>
            <a class="btn btn-chico" href="${esc(enlace)}" target="_blank" rel="noopener">Abrir</a>
          </div>
        </section>

        <section class="seccion">
          <h3>Estado y pago</h3>
          <div class="acciones izq">${botones.join("")}</div>
          <div class="fila">
            <label>Cuota mensual ($) <input type="number" min="0" step="500" data-fact="precio" value="${esc(f.precio ?? "")}"></label>
            <label>Pagado hasta <input type="date" data-fact="vencePago" value="${esc(f.vencePago || "")}"></label>
          </div>
          <div class="fila">
            <label>Dueño <input data-fact="dueno" value="${esc(f.dueno || "")}" maxlength="60"></label>
            <label>WhatsApp <input data-fact="whatsapp" value="${esc(f.whatsapp || "")}" maxlength="30"></label>
          </div>
          <label>Notas <input data-fact="notas" value="${esc(f.notas || "")}" maxlength="200"></label>
          <p class="ayuda">DNI del dueño: <b>${esc(f.duenoDni || "sin cargar")}</b>. Con ese DNI entra a la app.</p>
        </section>

        <section class="seccion">
          <div class="seccion-cab"><h3>Plan y funciones</h3><span class="medidor"><i style="--p:${Math.round((activas(g) / TOTAL_FUNCIONES) * 100)}%"></i>${activas(g)} de ${TOTAL_FUNCIONES}</span></div>
          <select id="ficha-plan" aria-label="Plan">${opcionesPlan}</select>
          <p class="ayuda">Cambiar de plan vuelve las funciones y los topes a los del plan. Después podés sumar extras o quitar funciones sueltas.</p>
          <h4 class="topes-titulo">Topes</h4>
          <div class="topes">${CATALOGO.TOPES.map((t) => {
            const n = CATALOGO.topeDe(g, t.id);
            const distinto = n !== CATALOGO.topesDePlan(g.plan)[t.id];
            return `<label>${esc(t.nombre)}${distinto ? ' <span class="etiqueta marca-func etq-extra">A medida</span>' : ""}
              <input type="number" min="0" step="1" inputmode="numeric" placeholder="Sin tope" data-tope="${t.id}" value="${n ?? ""}"></label>`;
          }).join("")}</div>
          <p class="ayuda">Vacío = sin tope. Bajar un tope no borra nada: el gimnasio conserva lo cargado y no puede sumar más.</p>
          <div class="acciones izq"><button class="btn btn-chico" data-accion="uso">Ver cuánto usa</button><span class="ayuda" id="uso" role="status"></span></div>
          <div class="lista-func">${grupos}</div>
        </section>

        <section class="seccion">
          <h3>Datos del gimnasio</h3>
          <p class="ayuda">Planilla de Excel con alumnos, pagos, asistencia, turnos, rutinas y profes. Es lo que se le entrega al gimnasio si deja el servicio.</p>
          <div><button class="btn btn-chico" data-accion="exportar">Exportar a Excel</button></div>
        </section>

        <section class="seccion">
          <h3>Historial</h3>
          <ul class="historial" id="historial"><li>Cargando…</li></ul>
        </section>
      </div>`;
    $(".ficha").scrollTop = scroll;

    try {
      const h = await BASE.listarHistorial(gid);
      if (abierto !== gid) return;
      $("#historial").innerHTML = h.length
        ? h.slice(0, 30).map((x) => `<li><time>${fechaHora(x.fecha)}</time><span><b>${esc(x.accion)}</b> ${esc(x.detalle)}</span></li>`).join("")
        : "<li>Sin cambios todavía.</li>";
    } catch (err) {
      $("#historial").innerHTML = `<li>${esc(err.message)}</li>`;
    }
  }

  // Guarda en la base, anota en el historial y refresca.
  async function cambiar(gid, campos, accion, detalle) {
    const g = gimnasios.find((x) => x.gid === gid);
    const antes = JSON.parse(JSON.stringify(g));
    Object.assign(g, campos, { actualizado: Date.now() });
    repintar();
    try {
      await BASE.actualizarGimnasio(gid, { ...campos, actualizado: g.actualizado });
      await BASE.anotar(gid, accion, detalle);
      avisar("Guardado. El gimnasio lo ve al recargar su app.");
    } catch (err) {
      Object.assign(g, antes);
      avisar(err.message, true);
    }
    repintar();
  }

  async function cambiarFacturacion(gid, campos, detalle) {
    const g = gimnasios.find((x) => x.gid === gid);
    Object.assign(g.facturacion, campos);
    try {
      await BASE.actualizarFacturacion(gid, campos);
      if (detalle) await BASE.anotar(gid, "Pago", detalle);
      avisar("Guardado.");
    } catch (err) {
      avisar(err.message, true);
    }
    repintar();
  }

  function cambiarFuncion(g, id, on) {
    const fn = CATALOGO.FUNCIONES.find((x) => x.id === id);
    return cambiar(g.gid, { funciones: { ...g.funciones, [id]: on } }, on ? "Activó" : "Desactivó", fn.nombre);
  }

  $("#ficha").addEventListener("change", (e) => {
    const g = gimnasios.find((x) => x.gid === abierto);
    const t = e.target;
    if (t.dataset.funcion) return cambiarFuncion(g, t.dataset.funcion, t.checked);
    if (t.dataset.tope) {
      const n = t.value.trim() === "" ? null : Math.max(0, Math.floor(Number(t.value) || 0));
      const topes = { ...Object.fromEntries(CATALOGO.TOPES.map((x) => [x.id, CATALOGO.topeDe(g, x.id)])), [t.dataset.tope]: n };
      const nombre = CATALOGO.TOPES.find((x) => x.id === t.dataset.tope).nombre;
      return cambiar(g.gid, { topes }, "Tope", `${nombre}: ${n === null ? "sin tope" : n}`);
    }
    if (t.id === "ficha-plan") {
      const plan = CATALOGO.PLANES[t.value];
      const medida = CATALOGO.excepciones(g).length;
      if ((medida || CATALOGO.topesAMedida(g)) && !confirm(`Este gimnasio tiene funciones o topes a medida. Al pasar al ${plan.nombre.toLowerCase()} quedan los del plan. ¿Seguir?`)) { t.value = g.plan; return; }
      return cambiar(g.gid, { plan: t.value, funciones: CATALOGO.funcionesDePlan(t.value), topes: CATALOGO.topesDePlan(t.value) }, "Plan", `pasó al ${plan.nombre.toLowerCase()}`);
    }
    if (t.dataset.fact) {
      const campo = t.dataset.fact;
      const valor = campo === "precio" ? Number(t.value || 0) : t.value.trim();
      cambiarFacturacion(g.gid, { [campo]: valor }, campo === "vencePago" ? `pagado hasta ${fecha(valor)}` : "");
    }
  });

  $("#ficha").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-accion]");
    if (!b) return;
    const g = gimnasios.find((x) => x.gid === abierto);
    const gid = g.gid;
    const hoy = BASE.hoy();
    switch (b.dataset.accion) {
      case "cerrar": return cerrarFicha();
      case "copiar":
        try { await navigator.clipboard.writeText(enlaceApp(gid)); avisar("Dirección copiada."); }
        catch { avisar("No se pudo copiar. Copiala a mano.", true); }
        return;
      case "activar": {
        const vence = g.facturacion.vencePago && g.facturacion.vencePago > hoy ? g.facturacion.vencePago : BASE.sumarDias(hoy, 30);
        await cambiarFacturacion(gid, { vencePago: vence });
        return cambiar(gid, { estado: "activo", venceAlta: null }, "Estado", "activado");
      }
      case "suspender":
        if (!confirm(`¿Suspender ${g.nombre}? Su app deja de funcionar hasta que lo actives.`)) return;
        return cambiar(gid, { estado: "suspendido" }, "Estado", "suspendido");
      case "extender": {
        const desde = g.venceAlta && g.venceAlta > hoy ? g.venceAlta : hoy;
        return cambiar(gid, { venceAlta: BASE.sumarDias(desde, CONFIG.diasPrueba) }, "Prueba", `extendida ${CONFIG.diasPrueba} días`);
      }
      case "mes": {
        const desde = g.facturacion.vencePago && g.facturacion.vencePago > hoy ? g.facturacion.vencePago : hoy;
        const nuevo = BASE.sumarDias(desde, 30);
        return cambiarFacturacion(gid, { vencePago: nuevo }, `+1 mes, pagado hasta ${fecha(nuevo)}`);
      }
      case "uso":
        b.disabled = true;
        try {
          const u = await BASE.contarUso(gid);
          const parte = (id) => `${u[id]} de ${CATALOGO.topeDe(g, id) ?? "sin tope"}`;
          if ($("#uso")) $("#uso").textContent = `Alumnos: ${parte("alumnos")} · Profes: ${parte("profes")}`;
        } catch (err) { avisar(err.message, true); }
        finally { b.disabled = false; }
        return;
      case "exportar":
        b.disabled = true;
        try {
          await exportarExcel(g);
          await BASE.anotar(gid, "Exportación", "datos descargados en Excel");
          avisar("Planilla descargada.");
        } catch (err) { avisar(err.message, true); }
        finally { b.disabled = false; }
    }
  });

  // ============================================================ FUNCIONES
  // Matriz: cada función, en qué planes viene y en qué gimnasio está prendida.
  const COLOR_PLAN = { basico: "verde", basicoRutinas: "verde", pro: "azul", premium: "rojo" };

  function vistaFunciones() {
    const planes = CATALOGO.enVenta().map((p) => p.id);
    const listas = CATALOGO.FUNCIONES.filter((f) => f.lista).length;
    const cabGyms = gimnasios.map((g) => `<th class="col-gym" scope="col" title="${esc(g.nombre)}">${esc(g.nombre)}</th>`).join("");

    const filas = gruposConFunciones().map(([gr, titulo]) => {
      const fs = CATALOGO.FUNCIONES.filter((f) => f.grupo === gr);
      return `<tr class="grupo"><th colspan="${3 + gimnasios.length}" scope="colgroup">${titulo}</th></tr>` + fs.map((f) => {
        const enGyms = gimnasios.filter((g) => g.funciones?.[f.id]).length;
        const enPlanes = planes.map((p) => planDe(p).nombre + (planDe(p).funciones.includes(f.id) ? ": incluida" : ": no")).join(", ");
        return `<tr>
          <th scope="row" class="func-nombre"><strong>${esc(f.nombre)}</strong><small>${esc(f.detalle)}</small></th>
          <td>${f.lista ? '<span class="etiqueta etq-lista">Lista</span>' : '<span class="etiqueta etq-pronto">Próximamente</span>'}</td>
          <td><span class="dots" role="img" aria-label="${esc(enPlanes)}" title="${esc(enPlanes)}">${planes.map((p) =>
            `<span class="${planDe(p).funciones.includes(f.id) ? "on" : ""}" style="--c:var(--${COLOR_PLAN[p]})"></span>`).join("")}</span>
            <small class="ayuda num"> en ${enGyms} de ${gimnasios.length}</small></td>
          ${gimnasios.map((g) => {
            const on = !!g.funciones?.[f.id];
            const extra = on && !CATALOGO.funcionesDePlan(g.plan)[f.id];
            return `<td class="celda"><label class="switch ${extra ? "extra" : ""}" aria-label="${esc(f.nombre)} en ${esc(g.nombre)}"><input type="checkbox" data-gid="${esc(g.gid)}" data-funcion="${f.id}" ${on ? "checked" : ""}><span></span></label></td>`;
          }).join("")}
        </tr>`;
      }).join("");
    }).join("");

    principal().innerHTML = `
      ${cabecera("Funciones", `Las ${TOTAL_FUNCIONES} funciones del sistema (${listas} listas y ${TOTAL_FUNCIONES - listas} en desarrollo), en qué plan viene cada una y en qué gimnasio está prendida. Prenderla acá es lo mismo que hacerlo desde la ficha del gimnasio.`)}
      <div class="tabla-caja"><table class="matriz">
        <thead><tr><th scope="col">Función</th><th scope="col">Estado</th><th scope="col">Planes</th>${cabGyms}</tr></thead>
        <tbody>${filas}</tbody>
      </table></div>
      <div class="leyenda">
        <span><i style="background:var(--teal)"></i>Incluida en su plan</span>
        <span><i style="background:var(--amarillo)"></i>Extra, fuera de su plan</span>
        <span><span class="dots"><span class="on" style="--c:var(--verde)"></span><span class="on" style="--c:var(--azul)"></span><span class="on" style="--c:var(--rojo)"></span></span>${planes.map((p) => esc(planDe(p).nombre)).join(", ").replace(/, ([^,]*)$/, " y $1")}</span>
      </div>
      ${gimnasios.length ? "" : '<p class="nota">Cuando crees gimnasios, aparece una columna por cada uno.</p>'}`;

    principal().querySelector("tbody").addEventListener("change", (e) => {
      const t = e.target;
      if (!t.dataset.funcion) return;
      cambiarFuncion(gimnasios.find((x) => x.gid === t.dataset.gid), t.dataset.funcion, t.checked);
    });
  }

  // ============================================================ PLANES
  function vistaPlanes() {
    const porId = Object.fromEntries(CATALOGO.FUNCIONES.map((f) => [f.id, f]));
    principal().innerHTML = `
      ${cabecera("Planes", "Qué trae cada plan, sus topes, cuánto cuesta y cuántos gimnasios lo usan.")}
      <div class="planes">${CATALOGO.enVenta().map((p) => {
        const id = p.id;
        const usan = gimnasios.filter((g) => g.plan === id);
        const ingreso = usan.filter((g) => estadoEfectivo(g) === "activo").reduce((s, g) => s + Number(g.facturacion.precio || 0), 0);
        return `<article class="plan-col" style="--c:var(--${COLOR_PLAN[id] || "acero"})">
          <header><h2>${esc(p.frase)}</h2><p class="precio">${pesos(p.precio)}<small> por mes</small></p><p class="topes-plan">${CATALOGO.textosTopes(p.topes).map(esc).join(" · ")}</p></header>
          <ul>${p.funciones.map((f) => porId[f]).filter(Boolean).map((f) =>
            `<li><span>${esc(f.nombre)}</span>${f.lista ? "" : '<span class="etiqueta etq-pronto">Próximamente</span>'}</li>`).join("")}</ul>
          <div class="pie-plan">${usan.length} gimnasio${usan.length === 1 ? "" : "s"} con este plan · ${pesos(ingreso)} por mes de los activos</div>
        </article>`;
      }).join("")}</div>
      <p class="nota">Los planes, precios y funciones se cambian en <code>compartido/catalogo.js</code>. Esta pantalla, la página de venta y la app se actualizan solas con ese archivo.</p>`;
  }

  // ============================================================ MARKETING
  const ESTADOS_LEAD = { nuevo: "Nuevo", contactado: "Contactado", cliente: "Cliente", descartado: "Descartado" };

  async function vistaMarketing() {
    let mk = { pixelId: "" };
    try { mk = await BASE.obtenerMarketing(); } catch (err) { avisar(err.message, true); }
    if (!location.hash.startsWith("#/marketing")) return;
    const sitio = new URL("../", location.href).href;
    const ejemplo = `${sitio}?utm_source=facebook&utm_medium=paid&utm_campaign=gimnasios-la-pampa&utm_content=video-nfc`;
    const cuenta = (e) => leads.filter((l) => l.estado === e).length;

    principal().innerHTML = `
      ${cabecera("Marketing", "Conectá la página de venta con tus anuncios de Meta (Facebook e Instagram) y seguí a cada gimnasio interesado desde el clic hasta que paga.")}
      <section class="embudo" aria-label="Contactos por estado">
        <div><b>${leads.length}</b><span>Contactos desde la web</span></div>
        <div><b>${cuenta("nuevo")}</b><span>Sin responder</span></div>
        <div><b>${cuenta("contactado")}</b><span>En conversación</span></div>
        <div><b>${cuenta("cliente")}</b><span>Ya son clientes</span></div>
      </section>
      <div class="dos-col">
        <div style="display:grid;gap:1rem">
          <form class="tarjeta" id="form-pixel">
            <h2>Meta Pixel</h2>
            <p class="estado-pixel ${mk.pixelId ? "on" : ""}">${mk.pixelId ? "Conectado a la página de venta" : "Sin conectar"}</p>
            <p class="ayuda">Pegá el ID del Pixel (Administrador de eventos de Meta, son solo números). La página de venta registra <b>PageView</b> al entrar y <b>Lead</b> cada vez que alguien toca un botón de WhatsApp, para que Meta optimice tus anuncios hacia gente que escribe.</p>
            <label>ID del Pixel <input name="pixel" inputmode="numeric" pattern="[0-9]{10,20}" value="${esc(mk.pixelId || "")}" placeholder="Ej.: 1234567890123456"></label>
            <div class="acciones izq"><button class="btn btn-principal btn-chico" type="submit">Guardar</button></div>
          </form>
          <div class="tarjeta">
            <h2>Enlace para tus anuncios</h2>
            <p class="ayuda">Usá la página de venta como destino del anuncio y agregá las etiquetas UTM. Así cada contacto queda marcado con la campaña y el anuncio que lo trajo.</p>
            <p class="enlace-utm">${esc(ejemplo)}</p>
            <div><button class="btn btn-chico" type="button" id="copiar-utm">Copiar ejemplo</button></div>
          </div>
        </div>
        <div>
          <div class="tabla-caja"><table>
            <thead><tr><th>Fecha</th><th>Origen</th><th class="ocultar-tel">Campaña y anuncio</th><th>Plan</th><th>Estado</th><th class="ocultar-tel">Nota</th></tr></thead>
            <tbody id="filas-leads">${leads.length ? leads.map((l) => `<tr>
              <td class="num">${fechaHora(l.fecha)}</td>
              <td>${esc(l.origen || "directo")}${l.fbclid ? ' <span class="etiqueta etq-lista" title="Llegó desde un anuncio de Meta">Meta</span>' : ""}</td>
              <td class="ocultar-tel">${esc(l.campana || "—")}${l.anuncio ? `<br><small class="ayuda">${esc(l.anuncio)}</small>` : ""}</td>
              <td>${l.plan ? chipPlan(l.plan) : "—"}</td>
              <td><select class="estado-lead" data-lead="${esc(l.id)}" aria-label="Estado del contacto">${Object.entries(ESTADOS_LEAD).map(([v, t]) =>
                `<option value="${v}" ${l.estado === v ? "selected" : ""}>${t}</option>`).join("")}</select></td>
              <td class="ocultar-tel"><input data-nota="${esc(l.id)}" value="${esc(l.nota || "")}" maxlength="140" aria-label="Nota" placeholder="Agregar nota"></td>
            </tr>`).join("") : '<tr><td colspan="6"><div class="vacio">Todavía no hay contactos. Aparecen acá cuando alguien toca WhatsApp en la página de venta.</div></td></tr>'}</tbody>
          </table></div>
          <p class="ayuda" style="margin-top:.6rem">El mensaje de WhatsApp no queda guardado acá: lo ves en tu WhatsApp. Acá queda de qué anuncio vino y qué plan estaba mirando.</p>
        </div>
      </div>`;

    $("#form-pixel").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pixelId = e.target.pixel.value.replace(/\D/g, "");
      try { await BASE.guardarMarketing({ pixelId }); avisar(pixelId ? "Pixel guardado. La página de venta ya lo usa." : "Pixel desconectado."); vistaMarketing(); }
      catch (err) { avisar(err.message, true); }
    });
    $("#copiar-utm").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(ejemplo); avisar("Enlace copiado."); } catch { avisar("No se pudo copiar.", true); }
    });
    $("#filas-leads").addEventListener("change", async (e) => {
      const id = e.target.dataset.lead || e.target.dataset.nota;
      if (!id) return;
      const campos = e.target.dataset.lead ? { estado: e.target.value } : { nota: e.target.value.trim() };
      try {
        await BASE.actualizarLead(id, campos);
        Object.assign(leads.find((l) => l.id === id), campos);
        contarLeads();
        avisar("Guardado.");
      } catch (err) { avisar(err.message, true); }
    });
  }

  // ============================================================ EXPORTAR
  let cargaXlsx = null;
  function cargarXlsx() {
    cargaXlsx ||= new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
      s.onload = () => ok(window.XLSX);
      s.onerror = () => { cargaXlsx = null; mal(new Error("No se pudo cargar el generador de Excel. Revisá la conexión.")); };
      document.head.appendChild(s);
    });
    return cargaXlsx;
  }

  async function exportarExcel(g) {
    const [XLSX, d] = await Promise.all([cargarXlsx(), BASE.exportarDatos(g.gid)]);
    const lista = (x) => (Array.isArray(x) ? x.join(", ") : x ?? "");
    const contacto = Object.fromEntries(d.contactos.map((c) => [c.id, c]));
    const nombre = Object.fromEntries(d.alumnos.map((a) => [a.dni, a.nombre]));
    const hojas = {
      Alumnos: d.alumnos.map((a) => ({ DNI: a.dni, Nombre: a.nombre, Celular: contacto[a.dni]?.telefono || "", Actividades: lista(a.actividades),
        Cuota: a.monto || 0, "Pagado hasta": a.vence || "", "Fecha de alta": a.fechaAlta || "", Notas: contacto[a.dni]?.notas || "" })),
      Pagos: d.pagos.map((p) => ({ Fecha: p.fecha, DNI: p.dni, Nombre: p.nombre, Monto: p.monto, Meses: p.meses, Concepto: p.concepto || "", "Pagado hasta": p.venceNuevo || "" })),
      Asistencia: [
        ...d.asistencias.flatMap((a) => (a.presentes || []).map((dni) => ({ Fecha: a.fecha, Actividad: a.actividad, DNI: dni, Nombre: nombre[dni] || "", Registró: "Profe" }))),
        ...d.visitas.map((v) => ({ Fecha: v.fecha, Actividad: "Rutina", DNI: v.dni, Nombre: nombre[v.dni] || "", Registró: "Alumno" })),
        ...d.ingresos.map((i) => ({ Fecha: i.fecha, Actividad: "Ingreso", DNI: i.dni, Nombre: nombre[i.dni] || "", Registró: `QR ${i.hora}` }))
      ].sort((x, y) => String(x.Fecha).localeCompare(String(y.Fecha))),
      Turnos: d.turnos.map((t) => ({ Día: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][t.dia] || t.dia, Hora: t.hora, Actividad: t.actividad, Profe: t.profe || "", Cupo: t.cupo })),
      Rutinas: d.rutinas.flatMap((r) => (r.dias || []).flatMap((dia, i) => (dia.ejercicios || []).map((e) => ({
        Rutina: r.nombre, Autor: r.autor || "", Día: i + 1, Ejercicio: e.nombre, Series: e.series, Repeticiones: e.reps, "Descanso (s)": e.desc })))),
      Equipo: d.equipo.map((e) => ({ DNI: e.dni, Nombre: e.nombre, Rol: e.rol || "profe", Actividades: lista(e.actividades) })),
      "Pagos a profes": d.pagosProfes.map((p) => ({ Fecha: p.fecha, Profe: p.profeNombre, Actividad: p.actividad, Período: p.periodo, Monto: p.monto })),
      Progreso: d.progreso.flatMap((p) => [
        ...(p.medidas || []).flatMap(({ fecha, ...m }) => Object.entries(m).map(([id, valor]) => ({ Fecha: fecha, DNI: p.id, Nombre: nombre[p.id] || "", Dato: id, Valor: valor, Unidad: id === "peso" ? "kg" : "cm" }))),
        ...Object.values(p.cargas || {}).flatMap((c) => c.registros.map((x) => ({ Fecha: x.fecha, DNI: p.id, Nombre: nombre[p.id] || "", Dato: c.nombre, Valor: x.kg, Unidad: "kg" })))
      ])
    };
    const libro = XLSX.utils.book_new();
    for (const [titulo, filas] of Object.entries(hojas)) {
      XLSX.utils.book_append_sheet(libro, filas.length ? XLSX.utils.json_to_sheet(filas) : XLSX.utils.aoa_to_sheet([["Sin datos"]]), titulo);
    }
    XLSX.writeFile(libro, `${g.gid}-${BASE.hoy()}.xlsx`);
  }

  // ============================================================ ALTA
  const formNuevo = $("#form-nuevo");
  $("#nuevo-plan").innerHTML = CATALOGO.enVenta().map((p) => `<option value="${p.id}">${pesos(p.precio)} · ${esc(p.frase)}</option>`).join("");
  $("#prefijo-enlace").textContent = new URL("../", location.href).host + "/";
  let gidTocado = false;
  formNuevo.nombre.addEventListener("input", () => { if (!gidTocado) formNuevo.gid.value = slug(formNuevo.nombre.value); });
  formNuevo.gid.addEventListener("input", () => (gidTocado = true));
  formNuevo.plan.addEventListener("change", () => (formNuevo.precio.value = CATALOGO.PLANES[formNuevo.plan.value].precio));

  function abrirAlta() {
    formNuevo.reset();
    gidTocado = false;
    formNuevo.precio.value = CATALOGO.PLANES[formNuevo.plan.value].precio;
    $("#nuevo-error").textContent = "";
    $("#capa-nuevo").hidden = false;
    formNuevo.nombre.focus();
  }
  $("#capa-nuevo").addEventListener("click", (e) => {
    if (e.target.id === "capa-nuevo" || e.target.matches("[data-cerrar]")) $("#capa-nuevo").hidden = true;
  });

  formNuevo.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(formNuevo));
    const hoy = BASE.hoy();
    const gid = slug(d.gid);
    if (gid.length < 3) { $("#nuevo-error").textContent = "La dirección es muy corta: usá al menos 3 caracteres."; return; }
    if (RESERVADAS.includes(gid)) { $("#nuevo-error").textContent = "Esa dirección está reservada. Elegí otra."; return; }
    const gym = {
      nombre: d.nombre.trim(), logo: "", acento: "#2f6b6b", plan: d.plan, estado: d.estado,
      venceAlta: d.estado === "prueba" ? BASE.sumarDias(hoy, CONFIG.diasPrueba) : null,
      funciones: CATALOGO.funcionesDePlan(d.plan), topes: CATALOGO.topesDePlan(d.plan), creado: hoy, actualizado: Date.now()
    };
    const fact = {
      dueno: d.dueno.trim(), duenoDni: d.duenoDni.replace(/\D/g, ""), whatsapp: d.whatsapp.trim(), precio: Number(d.precio || 0),
      vencePago: d.estado === "activo" ? BASE.sumarDias(hoy, 30) : null, notas: ""
    };
    const btn = formNuevo.querySelector("[type=submit]");
    btn.disabled = true;
    try {
      await BASE.crearGimnasio(gid, gym, fact);
      await BASE.anotar(gid, "Alta", `${CATALOGO.PLANES[d.plan].nombre}, ${d.estado === "prueba" ? "en prueba" : "activo"}`);
      $("#capa-nuevo").hidden = true;
      avisar("Gimnasio creado.");
      await cargar();
      if (location.hash !== "#/gimnasios") location.hash = "#/gimnasios"; else enrutar();
      abrirFicha(gid);
    } catch (err) {
      $("#nuevo-error").textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#capa-nuevo").hidden) $("#capa-nuevo").hidden = true;
    else if (!$("#capa-ficha").hidden) cerrarFicha();
  });

  // ============================================================ ARRANQUE
  $$("[data-nombre-sistema]").forEach((n) => (n.textContent = CONFIG.nombreSistema));
  $$("[data-empresa]").forEach((n) => (n.textContent = CONFIG.empresa));
  document.title = `${CONFIG.nombreSistema} · Consola de gimnasios`;

  BASE.iniciar();
  BASE.onAuth(async (usuario) => {
    if (!usuario) return mostrarLogin();
    if (!(await BASE.esAdmin())) {
      await BASE.salir();
      $("#login-error").textContent = "Esta cuenta no tiene acceso a la consola.";
      return;
    }
    mostrarConsola(usuario);
  });
})();
