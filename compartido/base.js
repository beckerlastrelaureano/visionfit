/**
 * base.js — Acceso a los datos. El panel y la app nunca llaman a Firebase
 * directo: usan BASE.*, que funciona igual en modo demo y en modo real.
 * -----------------------------------------------------------------------
 * Datos (Firestore):
 *   gimnasios/{gid}            Lo que la app del gimnasio necesita leer al abrir.
 *                              { nombre, logo, acento, plan, estado, venceAlta,
 *                                funciones: { alumnos: true, rutinas: false, ... },
 *                                topes: { alumnos: 30, profes: 0, actividades: 1 },  (null = sin tope)
 *                                creado, actualizado }
 *                              estado: "prueba" | "activo" | "suspendido"
 *   facturacion/{gid}          Solo Becker Design. { dueno, duenoDni, whatsapp, precio, vencePago, notas }
 *   gimnasios/{gid}/equipo/{dni}  Al crear el gimnasio se da de alta al dueño (rol "dueno").
 *   gimnasios/{gid}/historial  Registro de cambios. { fecha, accion, detalle, por }
 *   admins/{uid}               Cuentas que pueden entrar al panel.
 *   plataforma/marketing       { pixelId }  Meta Pixel de la página de venta (lectura pública).
 *   leads/{id}                 Clics a WhatsApp desde la página de venta, con su campaña:
 *                              { fecha, plan, origen, campana, anuncio, fbclid, pagina, estado, nota }
 *                              estado: "nuevo" | "contactado" | "cliente" | "descartado"
 *
 * {gid} es el identificador del gimnasio en la dirección: app/?g=gimnasio-focus
 */

// Lo que se exporta de un gimnasio (la promesa de "si te vas, te pasamos tus datos").
const COLECCIONES_EXPORTAR = ["alumnos", "contactos", "pagos", "asistencias", "visitas", "turnos", "rutinas", "equipo", "pagosProfes", "ingresos", "progreso"];

const BASE = (() => {
  const hoy = () => new Date().toISOString().slice(0, 10);
  const sumarDias = (fecha, n) => {
    const d = new Date(fecha + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };

  // ---------------------------------------------------------------- DEMO
  const Demo = (() => {
    const CLAVE = "atlas-demo-db";
    const CLAVE_SESION = "atlas-demo-sesion";
    const ADMIN = { email: "admin@demo.com", clave: "demo1234" };
    let escuchas = [];

    function semilla() {
      const h = hoy();
      const gym = (nombre, acento, plan, estado, extra = {}) => ({
        nombre, logo: "", acento, plan, estado,
        venceAlta: estado === "prueba" ? sumarDias(h, CONFIG.diasPrueba) : null,
        funciones: CATALOGO.funcionesDePlan(plan),
        topes: CATALOGO.topesDePlan(plan),
        creado: h, actualizado: Date.now(), ...extra
      });
      const focus = gym("Gimnasio Focus", "#e4572e", "basico", "activo");
      focus.funciones.asistencia = true; // extra vendido aparte
      return {
        gimnasios: {
          "gimnasio-focus": focus,
          "power-house": gym("Power House", "#3a86ff", "pro", "activo"),
          "zona-fit": gym("Zona Fit", "#4c7474", "premium", "prueba")
        },
        facturacion: {
          "gimnasio-focus": { dueno: "Marcos Díaz", duenoDni: "20111222", whatsapp: "2302 41-0000", precio: 25000, vencePago: sumarDias(h, 12), notas: "Pidió asistencia como extra." },
          "power-house": { dueno: "Laura Gómez", duenoDni: "20111222", whatsapp: "2302 55-0000", precio: 35000, vencePago: sumarDias(h, -3), notas: "" },
          "zona-fit": { dueno: "Pablo Ruiz", duenoDni: "20111222", whatsapp: "2954 60-0000", precio: 45000, vencePago: null, notas: "Prueba con todo activado." }
        },
        historial: {},
        marketing: { pixelId: "" },
        leads: {
          l1: { fecha: Date.now() - 864e5 * 2, plan: "pro", origen: "facebook", campana: "gimnasios-la-pampa", anuncio: "video-nfc", fbclid: "demo", pagina: "/", estado: "contactado", nota: "Dueño de un gimnasio en Santa Rosa." },
          l2: { fecha: Date.now() - 864e5 * 0.3, plan: "basico", origen: "instagram", campana: "gimnasios-la-pampa", anuncio: "cuotas", fbclid: "demo", pagina: "/", estado: "nuevo", nota: "" },
          l3: { fecha: Date.now() - 864e5 * 5, plan: "", origen: "directo", campana: "", anuncio: "", fbclid: "", pagina: "/", estado: "descartado", nota: "Era un alumno." }
        }
      };
    }

    const leer = () => {
      try {
        const d = JSON.parse(localStorage.getItem(CLAVE));
        if (d) return d;
      } catch (e) { /* datos rotos: se vuelve a empezar */ }
      const d = semilla();
      localStorage.setItem(CLAVE, JSON.stringify(d));
      return d;
    };
    const escribir = (d) => localStorage.setItem(CLAVE, JSON.stringify(d));
    const esperar = () => new Promise((r) => setTimeout(r, 120));
    const sesion = () => localStorage.getItem(CLAVE_SESION);
    const avisarSesion = () => escuchas.forEach((cb) => cb(sesion()));

    return {
      modo: "demo",
      ayudaLogin: `Modo demo: ${ADMIN.email} / ${ADMIN.clave}`,
      iniciar() {},
      onAuth(cb) { escuchas.push(cb); cb(sesion()); },
      async login(email, clave) {
        await esperar();
        if (email.trim().toLowerCase() !== ADMIN.email || clave !== ADMIN.clave) {
          throw new Error("Email o contraseña incorrectos.");
        }
        localStorage.setItem(CLAVE_SESION, ADMIN.email);
        avisarSesion();
      },
      async salir() { localStorage.removeItem(CLAVE_SESION); avisarSesion(); },
      async esAdmin() { return !!sesion(); },
      async obtenerGimnasio(gid) {
        await esperar();
        // Gimnasio de la página /demo: siempre activo, con el plan que se eligió ahí (?plan=).
        if (gid === "demo") {
          const plan = new URLSearchParams(location.search).get("plan");
          const id = CATALOGO.PLANES[plan] ? plan : "premium";
          return { nombre: "Tu Gimnasio", logo: "", acento: "#2f6b6b", plan: id, estado: "activo", venceAlta: null,
            funciones: CATALOGO.funcionesDePlan(id), topes: CATALOGO.topesDePlan(id), creado: hoy(), actualizado: Date.now() };
        }
        return leer().gimnasios[gid] || null;
      },
      async listarGimnasios() {
        await esperar();
        const d = leer();
        return Object.entries(d.gimnasios).map(([gid, g]) => ({ gid, ...g, facturacion: d.facturacion[gid] || {} }));
      },
      async crearGimnasio(gid, gym, facturacion) {
        await esperar();
        const d = leer();
        if (d.gimnasios[gid]) throw new Error("Ya existe un gimnasio con ese identificador.");
        d.gimnasios[gid] = gym;
        d.facturacion[gid] = facturacion;
        escribir(d);
      },
      async actualizarGimnasio(gid, campos) {
        await esperar();
        const d = leer();
        Object.assign(d.gimnasios[gid], campos);
        escribir(d);
      },
      async actualizarFacturacion(gid, campos) {
        await esperar();
        const d = leer();
        d.facturacion[gid] = { ...(d.facturacion[gid] || {}), ...campos };
        escribir(d);
      },
      async anotar(gid, accion, detalle) {
        const d = leer();
        (d.historial[gid] ||= []).unshift({ fecha: Date.now(), accion, detalle, por: sesion() });
        d.historial[gid] = d.historial[gid].slice(0, 100);
        escribir(d);
      },
      async listarHistorial(gid) { await esperar(); return leer().historial[gid] || []; },
      // Datos del gimnasio (la app de demo los guarda aparte, por gimnasio).
      async exportarDatos(gid) {
        await esperar();
        let d = null;
        try { d = JSON.parse(localStorage.getItem(`atlas-app-demo-${gid}`)); } catch (e) { d = null; }
        if (!d) throw new Error("Este gimnasio todavía no abrió su app en este navegador: no hay datos para exportar.");
        const lista = (col) => Object.entries(d[col] || {}).map(([id, x]) => ({ id, ...x }));
        return Object.fromEntries(COLECCIONES_EXPORTAR.map((c) => [c, lista(c)]));
      },
      // Cuánto tiene cargado, para compararlo con los topes.
      async contarUso(gid) {
        await esperar();
        let d = null;
        try { d = JSON.parse(localStorage.getItem(`atlas-app-demo-${gid}`)); } catch (e) { d = null; }
        return { alumnos: Object.keys(d?.alumnos || {}).length,
          profes: Object.values(d?.equipo || {}).filter((e) => (e.rol || "profe") === "profe").length };
      },
      async borrarTodoDemo() { localStorage.removeItem(CLAVE); },
      async obtenerMarketing() { await esperar(); return leer().marketing || { pixelId: "" }; },
      async guardarMarketing(datos) { await esperar(); const d = leer(); d.marketing = { ...d.marketing, ...datos }; escribir(d); },
      async listarLeads() {
        await esperar();
        return Object.entries(leer().leads || {}).map(([id, l]) => ({ id, ...l })).sort((a, b) => b.fecha - a.fecha);
      },
      async registrarLead(lead) { const d = leer(); (d.leads ||= {})["l" + Date.now()] = { ...lead, estado: "nuevo", nota: "" }; escribir(d); },
      async actualizarLead(id, campos) { await esperar(); const d = leer(); Object.assign(d.leads[id], campos); escribir(d); }
    };
  })();

  // ---------------------------------------------------------------- FIREBASE
  const Real = (() => {
    let auth, db;
    const textos = {
      "auth/invalid-credential": "Email o contraseña incorrectos.",
      "auth/wrong-password": "Email o contraseña incorrectos.",
      "auth/user-not-found": "Email o contraseña incorrectos.",
      "auth/invalid-email": "Ese email no es válido.",
      "auth/too-many-requests": "Demasiados intentos. Esperá unos minutos.",
      "auth/network-request-failed": "Sin conexión a internet.",
      "permission-denied": "No tenés permiso para hacer esto.",
      "unavailable": "Sin conexión a internet."
    };
    const conError = (fn) => async (...a) => {
      try { return await fn(...a); } catch (e) {
        console.error(e);
        throw new Error(textos[e?.code] || e.message || "Algo salió mal. Probá de nuevo.");
      }
    };

    return {
      modo: "real",
      ayudaLogin: "",
      iniciar() {
        firebase.initializeApp(CONFIG.firebase);
        auth = firebase.auth();
        db = firebase.firestore();
      },
      onAuth(cb) { auth.onAuthStateChanged((u) => cb(u ? u.email : null)); },
      login: conError((email, clave) => auth.signInWithEmailAndPassword(email.trim(), clave)),
      salir: conError(() => auth.signOut()),
      esAdmin: conError(async () => {
        const u = auth.currentUser;
        if (!u) return false;
        return (await db.collection("admins").doc(u.uid).get()).exists;
      }),
      obtenerGimnasio: conError(async (gid) => {
        const s = await db.collection("gimnasios").doc(gid).get();
        return s.exists ? s.data() : null;
      }),
      listarGimnasios: conError(async () => {
        const [gs, fs] = await Promise.all([
          db.collection("gimnasios").get(),
          db.collection("facturacion").get()
        ]);
        const fact = Object.fromEntries(fs.docs.map((d) => [d.id, d.data()]));
        return gs.docs.map((d) => ({ gid: d.id, ...d.data(), facturacion: fact[d.id] || {} }));
      }),
      crearGimnasio: conError(async (gid, gym, facturacion) => {
        const ref = db.collection("gimnasios").doc(gid);
        await db.runTransaction(async (t) => {
          if ((await t.get(ref)).exists) throw new Error("Ya existe un gimnasio con ese identificador.");
          t.set(ref, gym);
          t.set(db.collection("facturacion").doc(gid), facturacion);
          // Acceso del dueño a la app de su gimnasio.
          if (facturacion.duenoDni) {
            t.set(ref.collection("equipo").doc(facturacion.duenoDni),
              { dni: facturacion.duenoDni, nombre: facturacion.dueno || "Dueño", rol: "dueno", actividades: [] });
          }
        });
      }),
      actualizarGimnasio: conError((gid, campos) => db.collection("gimnasios").doc(gid).update(campos)),
      actualizarFacturacion: conError((gid, campos) =>
        db.collection("facturacion").doc(gid).set(campos, { merge: true })),
      obtenerMarketing: conError(async () => {
        const s = await db.collection("plataforma").doc("marketing").get();
        return s.exists ? s.data() : { pixelId: "" };
      }),
      guardarMarketing: conError((datos) => db.collection("plataforma").doc("marketing").set(datos, { merge: true })),
      listarLeads: conError(async () => {
        const s = await db.collection("leads").orderBy("fecha", "desc").limit(300).get();
        return s.docs.map((d) => ({ id: d.id, ...d.data() }));
      }),
      // Lo usa la página de venta sin sesión: las reglas solo dejan crear con estos campos.
      registrarLead: (lead) => db.collection("leads").add({ ...lead, estado: "nuevo", nota: "" }),
      actualizarLead: conError((id, campos) => db.collection("leads").doc(id).update(campos)),
      anotar: conError((gid, accion, detalle) =>
        db.collection("gimnasios").doc(gid).collection("historial").add({
          fecha: Date.now(), accion, detalle, por: auth.currentUser?.email || ""
        })),
      exportarDatos: conError(async (gid) => {
        const ref = db.collection("gimnasios").doc(gid);
        const listas = await Promise.all(COLECCIONES_EXPORTAR.map((c) => ref.collection(c).get()));
        return Object.fromEntries(COLECCIONES_EXPORTAR.map((c, i) => [c, listas[i].docs.map((x) => ({ id: x.id, ...x.data() }))]));
      }),
      contarUso: conError(async (gid) => {
        const ref = db.collection("gimnasios").doc(gid);
        const [alumnos, equipo] = await Promise.all([ref.collection("alumnos").get(), ref.collection("equipo").get()]);
        return { alumnos: alumnos.size, profes: equipo.docs.filter((d) => (d.data().rol || "profe") === "profe").length };
      }),
      listarHistorial: conError(async (gid) => {
        const s = await db.collection("gimnasios").doc(gid).collection("historial")
          .orderBy("fecha", "desc").limit(100).get();
        return s.docs.map((d) => d.data());
      })
    };
  })();

  const elegida = CONFIG.modoDemo ? Demo : Real;
  return { ...elegida, hoy, sumarDias };
})();

/**
 * Estado real del gimnasio para la app: una prueba vencida cuenta como
 * suspendida aunque nadie la haya tocado.
 */
function estadoEfectivo(gym) {
  if (!gym) return "inexistente";
  if (gym.estado === "prueba" && gym.venceAlta && gym.venceAlta < BASE.hoy()) return "pruebaVencida";
  return gym.estado;
}
