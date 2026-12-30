/**
 * base-demo.js — Base de MODO DEMO: todo queda en este navegador.
 * Tiene las mismas funciones que base-firebase.js. Las contraseñas de la
 * demo no son seguras: nunca uses este modo con datos reales.
 */

const BaseDemo = (() => {
  // Cada gimnasio tiene su propia base de demo en este navegador.
  let CLAVE_DB = 'atlas-app-demo';
  let CLAVE_SESION = 'atlas-app-demo-sesion';
  let duenoDni = '20111222';
  let gidDemo = '';
  let topes = {};
  const VERSION = 2; // subirla cuando cambian los datos de ejemplo: los guardados se vuelven a armar
  let db;
  let avisar = () => {};

  const guardarDb = () => localStorage.setItem(CLAVE_DB, JSON.stringify(db));
  const copia = (o) => (o ? JSON.parse(JSON.stringify(o)) : null);
  const esperar = () => new Promise((r) => setTimeout(r, 100));
  const tabla = (col) => (db[col] ||= {});

  function semilla() {
    const h = U.hoy();
    const mes = U.mesActual();
    const pasado = (n) => U.sumarDias(h, -n);
    const alumnos = [
      ['30111222', 'Martina López', '2302 41-2233', ['pilates', 'yoga'], 20, 30000],
      ['28999111', 'Juan Pérez', '2302 55-1020', ['musculacion'], 3, 20000],
      ['35444777', 'Sofía Gómez', '2302 60-8899', ['yoga'], -4, 18000],
      ['40123456', 'Tomás Díaz', '', ['spinning', 'musculacion'], 12, 32000],
      ['33222111', 'Lucía Fernández', '2302 33-4455', ['pilates'], -20, 22000],
      ['38555666', 'Nicolás Ruiz', '2302 47-1212', ['musculacion', 'spinning', 'stretching'], 25, 44000],
      ['36777888', 'Camila Sosa', '2302 51-9090', ['stretching', 'yoga'], 6, 28000],
      ['34111333', 'Paula Ríos', '2302 44-7788', ['funcional'], 15, 19000],
      ['42111999', 'Bruno Castro', '', ['spinning'], null, 16000],
    ];
    const ANTIGUEDAD = [150, 400, 60, 8, 200, 5, 90, 300, 2]; // días desde el alta de cada uno
    const d = {
      version: VERSION, ingresos: {}, progreso: {},
      alumnos: {}, contactos: {}, pagos: {}, asistencias: {}, pagosProfes: {},
      // El dueño todavía no tiene contraseña: se configura con el DNI de prueba.
      claves: {},
      cuentas: {},
      config: {
        publico: { whatsapp: '2302 00-0000', clasesActivas: true },
        negocio: {
          precios: { pilates: 22000, yoga: 18000, stretching: 14000, musculacion: 20000, spinning: 16000, funcional: 19000 },
          combos: [
            { id: 'c1', nombre: 'Cuerpo y mente', actividades: ['pilates', 'yoga'], precio: 30000 },
            { id: 'c2', nombre: 'Sala y bici', actividades: ['musculacion', 'spinning'], precio: 32000 },
          ],
          porcentajes: { pilates: 40, yoga: 40, stretching: 35, musculacion: 30, spinning: 40, funcional: 35 },
        },
      },
      equipo: {
        [duenoDni]: { dni: duenoDni, nombre: 'Dueño', rol: 'dueno', actividades: [] },
        27333444: { dni: '27333444', nombre: 'Laura Méndez', rol: 'profe', actividades: ['pilates', 'yoga'] },
        28555666: { dni: '28555666', nombre: 'Diego Ríos', rol: 'profe', actividades: ['musculacion', 'funcional'] },
        29777888: { dni: '29777888', nombre: 'Vale Torres', rol: 'profe', actividades: ['spinning', 'stretching'] },
        26111000: { dni: '26111000', nombre: 'Carla Gómez', rol: 'carga', actividades: [] },
      },
    };
    // El dueño todavía no tiene contraseña: la crea la primera vez que entra.
    for (const e of Object.values(d.equipo)) if (e.rol !== 'dueno') d.cuentas[e.dni] = `AT-${e.dni}-profe`;
    alumnos.forEach(([dni, nombre, telefono, actividades, dias, monto], i) => {
      d.alumnos[dni] = { dni, nombre, actividades, monto, montoManual: false, fechaAlta: pasado(ANTIGUEDAD[i]),
        vence: dias === null ? null : U.sumarDias(h, dias) };
      d.contactos[dni] = { telefono, notas: '' };
      // PIN de demo: 1234 (mismo formato de cuenta que datos.js: al-{gid}-{dni}-{versión}).
      const cuenta = `al-${gidDemo}-${dni}-1`;
      d.alumnos[dni].cuenta = cuenta;
      (d.accesos ||= {})[dni] = { cuenta };
      d.cuentas[cuenta] = `pin-1234-${gidDemo}`;
      if (dias !== null && dias > 0) {
        const reparto = Cuentas.reparto(monto, actividades, d.config.negocio);
        d.pagos[`p${i}`] = { dni, nombre, monto, meses: 1, fecha: h, reparto, venceNuevo: d.alumnos[dni].vence };
      }
    });
    // Historia para los reportes: cobros de los 5 meses anteriores y asistencia de 40 días.
    alumnos.forEach(([dni, nombre, , actividades, , monto], i) => {
      for (let m = 1; m <= 5; m++) {
        const fecha = U.sumarDias(U.sumarMeses(`${mes}-01`, -m), (i * 3) % 27);
        if (fecha < pasado(ANTIGUEDAD[i])) continue;
        d.pagos[`h${i}-${m}`] = { dni, nombre, monto, meses: 1, fecha, reparto: Cuentas.reparto(monto, actividades, d.config.negocio), venceNuevo: U.sumarMeses(fecha, 1) };
      }
    });
    // Alguien que se fue hace dos meses y ya no está en la lista.
    d.pagos.baja = { dni: '31222444', nombre: 'Ramiro Vega', monto: 20000, meses: 1, fecha: U.sumarMeses(`${mes}-05`, -2), reparto: { musculacion: 20000 }, venceNuevo: U.sumarMeses(`${mes}-05`, -1) };
    const deSala = Object.values(d.alumnos).filter((a) => a.actividades.includes('musculacion')).map((a) => a.dni);
    const todos = Object.keys(d.alumnos);
    for (let n = 1; n <= 40; n++) {
      const fecha = pasado(n);
      const semana = U.diaTurno(fecha);
      if (semana === 6) continue;
      d.asistencias[`${fecha}_musculacion`] = { fecha, actividad: 'musculacion', presentes: deSala.filter((_, i) => (n + i) % 4 !== 0) };
      todos.filter((_, i) => (i + semana * 2) % 9 < [6, 4, 5, 3, 4, 2][semana]).forEach((dni, i) => {
        d.ingresos[`${fecha}_${dni}`] = { dni, fecha, hora: `${String(8 + ((i * 5 + semana) % 13)).padStart(2, '0')}:${String((i * 17) % 60).padStart(2, '0')}` };
      });
    }
    const semanas = [84, 70, 56, 42, 28, 14, 3];
    d.progreso[28999111] = {
      medidas: semanas.map((n, i) => ({ fecha: pasado(n), peso: [84, 83.2, 82.5, 82.7, 81.4, 80.6, 80][i], cintura: [96, 95, 94, 93.5, 92, 91, 90.5][i], brazo: [34, 34, 34.5, 35, 35, 35.5, 36][i] })),
      cargas: Object.fromEntries([['e1152', 'Press plano con barra', 40, 2.5], ['e0384', 'Jalón al pecho', 35, 5], ['e0738', 'Hip thrust con barra', 50, 7.5]]
        .map(([id, nombre, base, sube]) => [id, { nombre, registros: semanas.map((n, i) => ({ fecha: pasado(n), kg: base + sube * Math.max(0, i - (i % 3 === 2 ? 1 : 0)) })) }])),
    };
    const ej = (ejId, nombre, series, reps, desc) => ({ ejId, nombre, series: String(series), reps: String(reps), desc: String(desc) });
    d.rutinas = {
      r1: { nombre: 'Hipertrofia 3 días', autor: 'Diego Ríos', dias: [
        { ejercicios: [ej('e0729', 'Sillón de cuádriceps', 4, 12, 60), ej('e0753', 'Camilla de femorales', 4, 10, 60), ej('e0738', 'Hip thrust con barra', 4, 10, 90)] },
        { ejercicios: [ej('e0384', 'Jalón al pecho', 4, 10, 60), ej('e1099', 'Remo bajo con triángulo', 4, 10, 60), ej('e0221', 'Vuelos laterales', 3, 12, 45)] },
        { ejercicios: [ej('e1152', 'Press plano con barra', 4, 10, 90), ej('e0379', 'Plancha frontal', 3, '30 s', 30)] },
      ] },
    };
    d.alumnos[28999111].rutinaId = 'r1';
    d.alumnos[38555666].rutinaId = 'r1';
    d.turnos = {
      t1: { dia: 0, hora: '08:00', actividad: 'pilates', profe: 'Laura Méndez', cupo: 6 },
      t2: { dia: 0, hora: '19:00', actividad: 'spinning', profe: 'Vale Torres', cupo: 10 },
      t3: { dia: 2, hora: '09:00', actividad: 'yoga', profe: 'Laura Méndez', cupo: 2 },
      t4: { dia: 4, hora: '18:00', actividad: 'stretching', profe: 'Vale Torres', cupo: 8 },
      t5: { dia: 1, hora: '19:30', actividad: 'funcional', profe: 'Diego Ríos', cupo: 10 },
      t6: { dia: U.diaTurno(h) === 6 ? 5 : U.diaTurno(h), hora: '10:00', actividad: 'pilates', profe: 'Laura Méndez', cupo: 6 },
    };
    const anotar = { 30111222: ['t1', 't3', 't6'], 33222111: ['t1', 't6'], 35444777: ['t3'], 36777888: ['t4'], 40123456: ['t2'], 38555666: ['t2', 't4'], 34111333: ['t5'] };
    for (const [dni, turnos] of Object.entries(anotar)) d.alumnos[dni].turnos = turnos;
    d.alumnos[34111333].rutinaId = 'r1';
    d.visitas = { [`${h}_28999111`]: { dni: '28999111', fecha: h, dia: 1, hora: '09:30', por: 'alumno' } };
    d.pagosProfes.pp1 = { profeDni: '28555666', profeNombre: 'Diego Ríos', actividad: 'musculacion',
      periodo: mes, monto: 5000, fecha: h };
    if (topes.actividades === 1) dejarUna(d, topes.profes === 0 ? 'musculacion' : 'funcional');
    return d;
  }

  // Planes de una sola actividad: los mismos datos de ejemplo, todos en esa actividad.
  function dejarUna(d, act) {
    const precio = d.config.negocio.precios[act];
    d.config.publico.actividades = CONFIG.actividadesIniciales.map((a) => (a.id === act ? { ...a } : { ...a, apagada: true }));
    d.config.negocio.combos = [];
    for (const a of Object.values(d.alumnos)) Object.assign(a, { actividades: [act], monto: precio });
    for (const x of Object.values(d.equipo)) if (x.rol === 'profe') x.actividades = [act];
    for (const t of Object.values(d.turnos)) t.actividad = act;
    for (const x of Object.values(d.pagos)) Object.assign(x, { monto: precio, reparto: { [act]: precio } });
    for (const x of Object.values(d.pagosProfes)) x.actividad = act;
    d.asistencias = Object.fromEntries(Object.values(d.asistencias).map((x) => [`${x.fecha}_${act}`, { ...x, actividad: act }]));
    // Sin profes no hay turnos ni equipo: queda solo el dueño.
    if (topes.profes !== 0) return;
    d.turnos = {};
    d.pagosProfes = {};
    for (const a of Object.values(d.alumnos)) a.turnos = [];
    for (const x of Object.values(d.equipo)) if (x.rol !== 'dueno') delete d.equipo[x.dni];
  }

  // El DNI del dueño lo carga Becker Design en su panel (facturacion/{gid}.duenoDni).
  function iniciar(gid, plataforma) {
    gidDemo = gid;
    topes = plataforma?.topes || {};
    // La página /demo tiene datos de ejemplo distintos para cada plan.
    CLAVE_DB = `atlas-app-demo-${gid}${gid === 'demo' ? `-${plataforma.plan}` : ''}`;
    CLAVE_SESION = `atlas-app-demo-sesion-${gid}`;
    try { duenoDni = JSON.parse(localStorage.getItem('atlas-demo-db'))?.facturacion?.[gid]?.duenoDni || duenoDni; } catch { /* sin panel: queda el de prueba */ }
    try { db = JSON.parse(localStorage.getItem(CLAVE_DB)); } catch { db = null; }
    if (db?.version !== VERSION) { db = semilla(); guardarDb(); }
  }

  async function obtener(col, id) { await esperar(); return copia(tabla(col)[id]); }

  async function listar(col, filtro) {
    await esperar();
    let lista = Object.entries(tabla(col)).map(([id, d]) => ({ id, ...copia(d) }));
    if (filtro?.igual !== undefined) lista = lista.filter((d) => d[filtro.campo] === filtro.igual);
    else if (filtro) lista = lista.filter((d) => d[filtro.campo] >= filtro.desde && d[filtro.campo] <= filtro.hasta);
    return lista;
  }

  async function guardar(col, id, datos) { await esperar(); tabla(col)[id] = copia(datos); guardarDb(); }
  async function actualizar(col, id, campos) { await esperar(); Object.assign(tabla(col)[id], copia(campos)); guardarDb(); }
  async function agregar(col, datos) { const id = crypto.randomUUID(); await guardar(col, id, datos); return id; }
  async function borrar(col, id) { await esperar(); delete tabla(col)[id]; guardarDb(); }

  // Cuentas
  function onAuth(cb) { avisar = cb; cb(sessionStorage.getItem(CLAVE_SESION)); }
  function fijar(dni) {
    if (dni) sessionStorage.setItem(CLAVE_SESION, dni); else sessionStorage.removeItem(CLAVE_SESION);
    avisar(dni);
  }
  async function login(dni, clave) {
    await esperar();
    if (db.cuentas[dni] !== clave) throw new Error('DNI o contraseña incorrectos.');
    fijar(dni);
  }
  async function salirAuth() { fijar(null); }
  async function crearCuenta(dni, clave) { db.cuentas[dni] = clave; guardarDb(); fijar(dni); }
  async function crearCuentaAparte(dni, clave) { db.cuentas[dni] = clave; guardarDb(); }
  async function cambiarClave(dni, actual, nueva) {
    if (db.cuentas[dni] !== actual) throw new Error('La contraseña actual no es correcta.');
    db.cuentas[dni] = nueva;
    guardarDb();
  }

  function reiniciar() {
    localStorage.removeItem(CLAVE_DB);
    sessionStorage.clear();
    location.reload();
  }

  // Solo para la página /demo: entra sin contraseña con una cuenta de ejemplo.
  function entrarDirecto(usuario) { if (usuario) sessionStorage.setItem(CLAVE_SESION, usuario); }

  return { modo: 'demo', dniDueno: () => duenoDni, entrarDirecto, iniciar, obtener, listar, guardar, actualizar, agregar, borrar,
    onAuth, login, salirAuth, crearCuenta, crearCuentaAparte, cambiarClave, reiniciar };
})();
