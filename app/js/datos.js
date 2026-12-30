/**
 * datos.js — Lo que la app le pide a la base, sea la demo o Firebase.
 * Acá se decide quién es quién: un mismo DNI puede ser dueño, profe o alumno.
 */

const Datos = (() => {
  // ?demo abre la demo aunque haya Firebase configurado (ver compartido/config.js).
  const base = CONFIG.modoDemo ? BaseDemo : BaseFirebase;
  const NEGOCIO_VACIO = { precios: {}, combos: [], porcentajes: {} };
  let avisar = () => {};
  let gid = '';
  let funciones = {};

  // Contraseña PROVISORIA del profe: sirve solo hasta que entra la primera vez
  // y crea la suya (claves/{dni} marca que ya la creó).
  const claveProfe = (dni) => `AT-${dni}-profe`;

  // Cuentas de alumnos: una por alumno y gimnasio, "al-{gid}-{dni}-{versión}".
  // Su contraseña sale del PIN de 4 dígitos. Cambiar el PIN crea una cuenta
  // nueva (versión + 1): desde el celular no se puede cambiar la contraseña de otro.
  const cuentaAlumno = (dni, version) => `al-${gid}-${dni}-${version}`;
  const clavePin = (pin) => `pin-${pin}-${gid}`;
  const esCuentaAlumno = (usuario) => usuario.startsWith('al-');

  // gidGimnasio: el gimnasio abierto (dominio/identificador).
  function iniciar(gidGimnasio, plataforma) {
    gid = gidGimnasio;
    funciones = plataforma?.funciones || {};
    base.iniciar(gid, plataforma);
  }

  // Quién es quién lo dice equipo/{dni} de ESTE gimnasio: rol dueno, profe o carga.
  async function sesionDeCuenta(dni) {
    const e = await base.obtener('equipo', dni);
    if (!e) return null;
    if (e.rol === 'dueno') return { rol: 'dueno', dni, nombre: e.nombre || 'Dueño' };
    // Carga de alumnos: solo da de alta alumnos, sin actividades ni cobros.
    if (e.rol === 'carga') return { rol: 'carga', dni, nombre: e.nombre, actividades: [] };
    return { rol: 'profe', dni, nombre: e.nombre, actividades: e.actividades || [] };
  }

  // Sesión de alumno: la cuenta tiene que ser la vigente de ESTE gimnasio.
  async function sesionDeAlumno(usuario) {
    const dni = usuario.split('-').slice(-2, -1)[0];
    const a = await base.obtener('alumnos', dni).catch(() => null);
    return a && a.cuenta === usuario ? { rol: 'alumno', dni, nombre: a.nombre } : null;
  }

  function onSesion(cb) {
    avisar = cb;
    base.onAuth(async (usuario) => {
      if (!usuario) return cb(null);
      const s = esCuentaAlumno(usuario) ? await sesionDeAlumno(usuario) : await sesionDeCuenta(usuario);
      if (!s) { await base.salirAuth(); return; }
      cb(s);
    });
  }

  // Averigua todas las formas en que puede entrar un DNI en este gimnasio.
  // equipo() trae el permiso de cada función: un profe sin "equipo" activo no entra.
  // La ficha del alumno es privada: se sabe que es alumno por accesos/{dni},
  // que solo existe si el gimnasio le dio un PIN.
  async function identificar(dni, activa = () => true) {
    const [miembro, acceso, clave] = await Promise.all([
      base.obtener('equipo', dni), base.obtener('accesos', dni), base.obtener('claves', dni),
    ]);
    const opciones = [];
    if (miembro?.rol === 'dueno') opciones.push('dueno');
    else if (miembro && activa('equipo')) opciones.push('profe');
    if (acceso?.cuenta) opciones.push('alumno');
    return { opciones, tieneClave: Boolean(clave), carga: miembro?.rol === 'carga', cuentaAlumno: acceso?.cuenta };
  }

  const entrarAlumno = (cuenta, pin) => base.login(cuenta, clavePin(pin));
  const entrarConClave = (dni, clave) => base.login(dni, clave);

  // Primera vez del profe: entra con la provisoria y la cambia por la suya.
  // Si ya tiene cuenta por otro gimnasio, la provisoria no anda: tiene que
  // entrar con la contraseña que ya usa.
  async function crearClaveProfe(dni, nueva) {
    try {
      await base.login(dni, claveProfe(dni));
    } catch {
      throw new Error('Ese DNI ya tiene contraseña (de otro gimnasio). Entrá con esa.');
    }
    await base.cambiarClave(dni, claveProfe(dni), nueva);
    await base.guardar('claves', dni, { creada: true });
  }

  // Marca que este DNI ya tiene contraseña propia en este gimnasio.
  async function marcarClave(dni) {
    if (!(await base.obtener('claves', dni))) await base.guardar('claves', dni, { creada: true });
  }

  // Da (o cambia) el PIN de un alumno. Lo usan el dueño y carga de alumnos.
  async function darPin(alumno, pin) {
    const version = (Number(String(alumno.cuenta || '').split('-').pop()) || 0) + 1;
    const cuenta = cuentaAlumno(alumno.dni, version);
    await base.crearCuentaAparte(cuenta, clavePin(pin));
    await base.actualizar('alumnos', alumno.dni, { cuenta });
    await base.guardar('accesos', alumno.dni, { cuenta });
    alumno.cuenta = cuenta;
  }

  // Primera vez del dueño en este gimnasio. Si ya tiene cuenta por otro
  // gimnasio, usa esa misma contraseña.
  async function crearClaveDueno(dni, clave) {
    try {
      await base.crearCuenta(dni, clave);
    } catch (e) {
      if (!/ya tiene una contraseña/i.test(e.message)) throw e;
      await base.login(dni, clave);
    }
    await base.guardar('claves', dni, { creada: true });
  }

  async function salir() {
    await base.salirAuth();
    avisar(null);
  }

  // Alumnos. El teléfono va aparte: la ficha se lee con el DNI solo.
  async function listarAlumnos({ conContacto = false } = {}) {
    const alumnos = await base.listar('alumnos');
    if (!conContacto) return alumnos;
    const contactos = await base.listar('contactos');
    return alumnos.map((a) => {
      const c = contactos.find((x) => x.id === a.dni);
      return { ...a, telefono: c?.telefono || '', notas: c?.notas || '' };
    });
  }

  async function guardarAlumno({ telefono, notas, id, estado, ...ficha }) {
    await base.guardar('alumnos', ficha.dni, ficha);
    await base.guardar('contactos', ficha.dni, { telefono, notas });
  }

  async function borrarAlumno(dni) {
    // Primero sus medidas: si algo falla, el alumno sigue en la lista y se puede reintentar.
    if (funciones.progreso) await base.borrar('progreso', dni);
    await base.borrar('alumnos', dni);
    await base.borrar('contactos', dni);
    await base.borrar('accesos', dni);
  }

  // Alta y edición desde Carga de alumnos: nombre, DNI, celular y actividades.
  // Los turnos los elige cada profe, y la cuota se acomoda cuando el dueño abre Alumnos.
  async function cargarAlumno({ dni, nombre, telefono, actividades = [], notas = '' }, nuevo) {
    if (nuevo) {
      await base.guardar('alumnos', dni, { dni, nombre, actividades, turnos: [], monto: 0, montoManual: false,
        vence: null, rutinaId: null, fechaAlta: U.hoy() });
    } else {
      await base.actualizar('alumnos', dni, { nombre, actividades });
    }
    await base.guardar('contactos', dni, { telefono, notas });
  }

  // El profe suma un alumno a una de sus actividades.
  async function sumarActividad(alumno, actividad) {
    if ((alumno.actividades || []).includes(actividad)) return;
    alumno.actividades = [...(alumno.actividades || []), actividad];
    await base.actualizar('alumnos', alumno.dni, { actividades: alumno.actividades });
  }

  // Los profes suman actividades sin ver los precios: cuando el dueño abre
  // Alumnos, se acomoda la cuota de quien no la tiene puesta a mano.
  async function acomodarCuotas(alumnos, negocioActual) {
    const cambios = alumnos.filter((a) => !a.montoManual).flatMap((a) => {
      const { monto } = Cuentas.precioDe(a.actividades || [], negocioActual);
      if (monto === a.monto) return [];
      a.monto = monto;
      return [base.actualizar('alumnos', a.dni, { monto })];
    });
    await Promise.all(cambios);
  }

  const obtenerAlumno = (dni) => base.obtener('alumnos', dni);
  const asignarRutina = (dni, rutinaId) => base.actualizar('alumnos', dni, { rutinaId: rutinaId || null });

  // Anota en un turno a los elegidos y saca al resto. Si un elegido todavía
  // no hace esa actividad, se la suma.
  async function anotarEnTurno(turnoId, alumnos, elegidos, actividad) {
    const cambios = alumnos.flatMap((a) => {
      const antes = a.turnos || [];
      const estaba = antes.includes(turnoId);
      const queda = elegidos.includes(a.dni);
      if (estaba === queda) return [];
      a.turnos = queda ? [...antes, turnoId] : antes.filter((t) => t !== turnoId);
      const campos = { turnos: a.turnos };
      if (queda && actividad && !(a.actividades || []).includes(actividad)) {
        a.actividades = [...(a.actividades || []), actividad];
        campos.actividades = a.actividades;
      }
      return [base.actualizar('alumnos', a.dni, campos)];
    });
    await Promise.all(cambios);
  }

  async function guardarTelefono(alumno, telefono) {
    await base.guardar('contactos', alumno.dni, { telefono, notas: alumno.notas || '' });
    alumno.telefono = telefono;
  }

  // Pone al día sin registrar cobro: solo corre el vencimiento.
  async function ponerAlDia(alumno) {
    const { telefono, notas, id, estado, ...ficha } = alumno;
    const vence = U.nuevoVencimiento(alumno.vence, 1);
    await base.guardar('alumnos', alumno.dni, { ...ficha, vence });
    return vence;
  }

  // Precios, combos y porcentajes.
  async function negocio() { return { ...NEGOCIO_VACIO, ...(await base.obtener('config', 'negocio')) }; }
  const guardarNegocio = (datos) => base.guardar('config', 'negocio', datos);

  // Si cambian los precios, se actualiza la cuota de quien no la tiene a mano.
  async function aplicarPrecios(datos) {
    await guardarNegocio(datos);
    const alumnos = await base.listar('alumnos');
    let cambiados = 0;
    for (const { id, ...a } of alumnos) {
      if (a.montoManual) continue;
      const { monto } = Cuentas.precioDe(a.actividades || [], datos);
      if (monto === a.monto) continue;
      await base.guardar('alumnos', a.dni, { ...a, monto });
      cambiados++;
    }
    return cambiados;
  }

  // Datos del gimnasio que ve todo el mundo, incluso antes de entrar.
  // Nombre, logo y color vienen de la plataforma (gimnasios/{gid}); lo demás,
  // de config/publico del gimnasio.
  const GYM_INICIAL = { acento: '#4C7474', tema: 'oscuro', clasesActivas: true, logo: null, whatsapp: '' };
  async function publico(plataforma = {}) {
    const propio = (await base.obtener('config', 'publico')) || {};
    return { ...GYM_INICIAL, nombre: plataforma.nombre, logo: plataforma.logo || null, acento: plataforma.acento || GYM_INICIAL.acento,
      ...propio, actividades: propio.actividades?.length ? propio.actividades : CONFIG.actividadesIniciales };
  }
  const guardarPublico = (datos) => base.guardar('config', 'publico', datos);

  // Equipo (profes y carga de alumnos; el dueño no figura en la lista).
  const listarEquipo = async () => (await base.listar('equipo')).filter((e) => e.rol !== 'dueno');
  const esDelDueno = async (dni) => (await base.obtener('equipo', dni))?.rol === 'dueno';

  async function guardarProfe(profe, nuevo) {
    if (nuevo) await base.crearCuentaAparte(profe.dni, claveProfe(profe.dni));
    await base.guardar('equipo', profe.dni, { ...profe, rol: profe.rol || 'profe' });
  }

  const borrarProfe = (dni) => base.borrar('equipo', dni);

  // Asistencia: una ficha por día y actividad. Lo que registra el alumno desde
  // su rutina se guarda en "visitas" y cuenta para Musculación.
  const ACT_RUTINAS = 'musculacion';
  const idVisita = (fecha, dni) => `${fecha}_${dni}`;
  const rangoDe = (mes) => ({ campo: 'fecha', desde: `${mes}-01`, hasta: `${mes}-31` });
  const visitasDe = (fecha) => base.listar('visitas', { campo: 'fecha', desde: fecha, hasta: fecha });

  // Lista de un turno. La marca aparte le deja al alumno ver sus propias clases.
  const idMarca = (fecha, turnoId, dni) => `${fecha}_${turnoId}_${dni}`;
  async function asistenciaTurno(fecha, turnoId) {
    return (await base.obtener('asistencias', `${fecha}_${turnoId}`))?.presentes || [];
  }

  async function guardarAsistenciaTurno(fecha, turno, presentes) {
    const anteriores = await asistenciaTurno(fecha, turno.id);
    await base.guardar('asistencias', `${fecha}_${turno.id}`, { fecha, actividad: turno.actividad, turnoId: turno.id, presentes });
    await Promise.all([
      ...presentes.filter((d) => !anteriores.includes(d)).map((dni) => base.guardar('marcas', idMarca(fecha, turno.id, dni), { fecha, turnoId: turno.id, dni })),
      ...anteriores.filter((d) => !presentes.includes(d)).map((dni) => base.borrar('marcas', idMarca(fecha, turno.id, dni))),
    ]);
  }

  // Clases del mes en curso a las que tenía que venir el alumno, y si vino.
  async function clasesDelMes(dni, turnos) {
    const hoy = U.hoy();
    const fechas = Array.from({ length: Number(hoy.slice(8)) }, (_, i) => `${U.mesActual()}-${String(i + 1).padStart(2, '0')}`);
    const previstas = turnos.flatMap((t) => fechas.filter((f) => U.diaTurno(f) === t.dia).map((fecha) => ({ fecha, turno: t })));
    const marcas = await Promise.all(previstas.map((p) => base.obtener('marcas', idMarca(p.fecha, p.turno.id, dni))));
    return previstas.map((p, i) => ({ ...p, vino: Boolean(marcas[i]) }));
  }

  async function asistencia(fecha, actividad) {
    const propia = (await base.obtener('asistencias', `${fecha}_${actividad}`))?.presentes || [];
    if (actividad !== ACT_RUTINAS) return propia;
    const visitas = await visitasDe(fecha);
    return [...new Set([...propia, ...visitas.map((v) => v.dni)])];
  }

  async function guardarAsistencia(fecha, actividad, presentes) {
    await base.guardar('asistencias', `${fecha}_${actividad}`, { fecha, actividad, presentes });
    if (actividad !== ACT_RUTINAS) return;
    const visitas = await visitasDe(fecha);
    await Promise.all(visitas.filter((v) => !presentes.includes(v.dni)).map((v) => base.borrar('visitas', v.id)));
  }

  // Suma las visitas de los alumnos a la ficha de Musculación de cada día.
  function juntarVisitas(asistencias, visitas) {
    const lista = asistencias.map((a) => ({ ...a }));
    for (const v of visitas) {
      let dia = lista.find((a) => a.fecha === v.fecha && a.actividad === ACT_RUTINAS);
      if (!dia) { dia = { fecha: v.fecha, actividad: ACT_RUTINAS, presentes: [] }; lista.push(dia); }
      if (!dia.presentes.includes(v.dni)) dia.presentes = [...dia.presentes, v.dni];
    }
    return lista;
  }

  async function asistenciasDelMes(mes) {
    const [asistencias, visitas] = await Promise.all([base.listar('asistencias', rangoDe(mes)), base.listar('visitas', rangoDe(mes))]);
    return juntarVisitas(asistencias, visitas);
  }

  // Quién vino: una fila por persona y día.
  async function presencias(desde, hasta) {
    const rango = { campo: 'fecha', desde, hasta };
    const [asistencias, visitas, ingresos] = await Promise.all([base.listar('asistencias', rango), base.listar('visitas', rango), listarIngresos(rango)]);
    const filas = new Map();
    for (const a of asistencias) {
      for (const dni of a.presentes || []) {
        const clave = idVisita(a.fecha, dni);
        const fila = filas.get(clave) || { dni, fecha: a.fecha, actividades: [], por: 'profe' };
        fila.actividades.push(a.actividad);
        filas.set(clave, fila);
      }
    }
    for (const v of visitas) {
      const clave = idVisita(v.fecha, v.dni);
      filas.set(clave, { actividades: [], ...filas.get(clave), dni: v.dni, fecha: v.fecha, dia: v.dia, hora: v.hora, por: 'alumno' });
    }
    for (const i of ingresos) {
      const clave = idVisita(i.fecha, i.dni);
      if (!filas.has(clave)) filas.set(clave, { dni: i.dni, fecha: i.fecha, actividades: [], hora: i.hora, por: 'qr' });
    }
    return [...filas.values()];
  }

  // Ingreso con QR: una marca por alumno y día, aparte del día de rutina.
  // Si falla (por ejemplo, faltan publicar las reglas), Inicio y Alumnos siguen andando.
  async function listarIngresos(rango) {
    if (!funciones.ingresoQR) return [];
    try { return await base.listar('ingresos', rango); } catch (e) { console.error(e); return []; }
  }
  const ingresosDe = (fecha) => base.listar('ingresos', { campo: 'fecha', desde: fecha, hasta: fecha });
  async function registrarIngreso(dni) {
    const fecha = U.hoy();
    const previo = await base.obtener('ingresos', idVisita(fecha, dni));
    if (previo) return { ...previo, repetido: true };
    const ingreso = { dni, fecha, hora: U.horaAhora() };
    await base.guardar('ingresos', idVisita(fecha, dni), ingreso);
    return ingreso;
  }
  // Fechas de este mes en las que el alumno registró su ingreso.
  async function ingresosDelAlumno(dni) {
    if (!funciones.ingresoQR) return [];
    const fechas = Array.from({ length: Number(U.hoy().slice(8)) }, (_, i) => `${U.mesActual()}-${String(i + 1).padStart(2, '0')}`);
    try { return (await Promise.all(fechas.map((f) => base.obtener('ingresos', idVisita(f, dni))))).filter(Boolean).map((i) => i.fecha); }
    catch (e) { console.error(e); return []; }
  }

  // Progreso (ver progreso.js).
  const obtenerProgreso = (dni) => base.obtener('progreso', dni);
  const guardarProgreso = (dni, datos) => base.guardar('progreso', dni, datos);

  // El alumno no tiene cuenta: registra su día y solo lee sus propias visitas.
  async function registrarVisita(dni, dia) {
    const fecha = U.hoy();
    await base.guardar('visitas', idVisita(fecha, dni), { dni, fecha, dia, hora: U.horaAhora(), por: 'alumno' });
  }

  async function visitasDelAlumno(dni, dias = 40) {
    const fechas = Array.from({ length: dias }, (_, i) => U.sumarDias(U.hoy(), -i));
    const lista = await Promise.all(fechas.map((f) => base.obtener('visitas', idVisita(f, dni))));
    return lista.filter(Boolean);
  }

  // Rutinas y ejercicios
  const listarRutinas = () => base.listar('rutinas');
  const obtenerRutina = (id) => base.obtener('rutinas', id);
  const guardarRutina = (id, datos) => base.guardar('rutinas', id, datos);
  const borrarRutina = (id) => base.borrar('rutinas', id);

  let catalogo = null;
  async function ejercicios() {
    // Ruta fija a app/: la barra muestra dominio/gimnasio y una ruta relativa fallaría.
    catalogo ||= fetch(new URL('catalogo.json', APP_DIR)).then((r) => r.json());
    const [lista, propios, config] = await Promise.all([catalogo, base.listar('ejercicios'), base.obtener('config', 'ejercicios')]);
    const renombres = config?.renombres || {};
    const WEB = 'https://gymapp-demo.vercel.app';
    return [
      ...propios.map((e) => ({ ...e, propio: true, thumb: e.gif })),
      ...lista.map((e) => ({ id: e.id, nombre: renombres[e.id] || e.n, alias: e.o, grupo: e.g,
        gif: `${WEB}/anim/${e.id}.webp`, thumb: `${WEB}/thumbs/${e.id}.webp` })),
    ];
  }
  const guardarEjercicio = (datos) => base.agregar('ejercicios', datos);
  const borrarEjercicio = (id) => base.borrar('ejercicios', id);
  async function renombrarEjercicio(id, nombre) {
    const config = (await base.obtener('config', 'ejercicios')) || { renombres: {} };
    await base.guardar('config', 'ejercicios', { renombres: { ...config.renombres, [id]: nombre } });
  }

  // Clases
  // Sin actividades trae todos los turnos (dueño). A un profe se le piden los
  // suyos: las reglas no le dejan listar los de otra actividad.
  async function listarTurnos(actividades) {
    if (!actividades) return base.listar('turnos');
    const listas = await Promise.all(actividades.map((a) => base.listar('turnos', { campo: 'actividad', igual: a })));
    return listas.flat();
  }
  const obtenerTurno = (id) => base.obtener('turnos', id);
  const guardarTurno = (id, datos) => base.guardar('turnos', id, datos);
  const borrarTurno = (id) => base.borrar('turnos', id);

  // Cobros y pagos a profes
  const pagosDelMes = (mes) => base.listar('pagos', rangoDe(mes));
  const pagosEntre = (desde, hasta) => base.listar('pagos', { campo: 'fecha', desde, hasta });
  const pagosDeAlumno = (dni) => base.listar('pagos', { campo: 'dni', desde: dni, hasta: dni });

  async function registrarPago(alumno, { monto, meses, concepto, actividades }, negocioActual) {
    const venceNuevo = U.nuevoVencimiento(alumno.vence, meses);
    await base.agregar('pagos', { dni: alumno.dni, nombre: alumno.nombre, monto, meses, concepto, fecha: U.hoy(),
      reparto: Cuentas.reparto(monto, actividades, negocioActual), venceNuevo });
    const { telefono, notas, id, estado, ...ficha } = alumno;
    await base.guardar('alumnos', alumno.dni, { ...ficha, vence: venceNuevo });
    return venceNuevo;
  }

  const listarPagosProfes = () => base.listar('pagosProfes');
  const registrarPagoProfe = (pago) => base.agregar('pagosProfes', pago);

  return { get modo() { return base.modo; }, reiniciarDemo: () => base.reiniciar(), iniciar, onSesion, identificar,
    entrarAlumno, entrarConClave, crearClaveProfe, darPin, marcarClave, crearClaveDueno, salir, esDelDueno,
    dniDuenoDemo: () => base.dniDueno?.() || '',
    // Página /demo: entra directo como dueño, profe o alumno de ejemplo (solo modo demo).
    entrarDemo(como) {
      if (base.modo !== 'demo' || !base.entrarDirecto) return;
      const usuario = { dueno: base.dniDueno(), profe: '28555666', alumno: cuentaAlumno('28999111', 1) }[como];
      base.entrarDirecto(usuario);
    },
    cambiarClave: (dni, actual, nueva) => base.cambiarClave(dni, actual, nueva),
    listarAlumnos, guardarAlumno, cargarAlumno, sumarActividad, acomodarCuotas, borrarAlumno, obtenerAlumno, asignarRutina, anotarEnTurno, guardarTelefono, ponerAlDia, negocio, guardarNegocio, aplicarPrecios,
    publico, guardarPublico, listarEquipo, guardarProfe, borrarProfe,
    asistencia, guardarAsistencia, asistenciaTurno, guardarAsistenciaTurno, clasesDelMes, asistenciasDelMes, presencias, registrarVisita, visitasDelAlumno,
    ingresosDe, registrarIngreso, ingresosDelAlumno, obtenerProgreso, guardarProgreso, pagosEntre,
    listarRutinas, obtenerRutina, guardarRutina, borrarRutina, ejercicios, guardarEjercicio, borrarEjercicio, renombrarEjercicio,
    listarTurnos, obtenerTurno, guardarTurno, borrarTurno, pagosDelMes, pagosDeAlumno, registrarPago, listarPagosProfes, registrarPagoProfe };
})();
