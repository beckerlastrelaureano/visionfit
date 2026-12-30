/**
 * base-firebase.js — Base REAL (Firebase Auth + Firestore).
 * -----------------------------------------------------------------------
 * Mismas funciones que base-demo.js. El resto de la app nunca llama a
 * firebase.* directamente.
 *
 * Todo cuelga de gimnasios/{gid}/ (un gimnasio no ve los datos de otro).
 * Colecciones dentro de cada gimnasio:
 *   alumnos/{dni}      { dni, nombre, actividades, turnos, rutinaId, monto, montoManual, vence, fechaAlta }
 *   contactos/{dni}    { telefono, notas }  (solo el dueño)
 *   equipo/{dni}       { dni, nombre, rol: 'dueno' | 'profe' | 'carga', actividades }
 *   claves/{dni}       { creada }  (marca que el dueño ya creó su contraseña)
 *   config/publico     { whatsapp, nombre, acento, tema, clasesActivas, logo }
 *   config/negocio     { precios, combos, porcentajes }  (solo el dueño)
 *   asistencias/{fecha_turno}  { fecha, actividad, turnoId, presentes }  (sala: fecha_actividad)
 *   pagos/{id}         { dni, nombre, monto, meses, concepto, fecha, reparto, venceNuevo }
 *   pagosProfes/{id}   { profeDni, profeNombre, actividad, periodo, monto, fecha }
 *   rutinas/{id}       { nombre, autor, dias: [{ ejercicios: [{ ejId, nombre, series, reps, desc }] }] }
 *   ejercicios/{id}    { nombre, grupo, gif }  (los que crea el gimnasio)
 *   config/ejercicios  { renombres }
 *   turnos/{id}        { dia, hora, actividad, profe, cupo }  (los anotados están en alumnos.turnos)
 *   marcas/{fecha_turno_dni} { fecha, turnoId, dni }  (el alumno lee acá sus propias clases)
 *   visitas/{fecha_dni} { dni, fecha, dia, hora, por }  (asistencia que registra el alumno)
 *   ingresos/{fecha_dni} { dni, fecha, hora }  (llegada registrada con el QR de la puerta)
 *   progreso/{dni}     { medidas, cargas }  (lo escribe el alumno, ver progreso.js)
 *
 * Cada persona del equipo tiene UNA cuenta "DNI@<CONFIG.dominioCuentas>", la
 * misma en todos los gimnasios. Los alumnos no tienen cuenta.
 */

const BaseFirebase = (() => {
  const DOMINIO = CONFIG.dominioCuentas;
  let auth, db, authAparte, prefijo = '';
  const col = (nombre) => db.collection(prefijo + nombre);

  const RECORDADO = 'atlas-alumno-recordado';
  const duracion = (recordar) => firebase.auth.Auth.Persistence[recordar ? 'LOCAL' : 'SESSION'];
  const recordar = (si) => { if (si) localStorage.setItem(RECORDADO, 'si'); else localStorage.removeItem(RECORDADO); };

  const email = (dni) => `${dni}@${DOMINIO}`;

  function traducir(e) {
    const textos = {
      'auth/invalid-credential': 'DNI o contraseña incorrectos.',
      'auth/wrong-password': 'DNI o contraseña incorrectos.',
      'auth/user-not-found': 'DNI o contraseña incorrectos.',
      'auth/weak-password': 'La contraseña es muy corta.',
      'auth/email-already-in-use': 'Ese DNI ya tiene una contraseña.',
      'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
      'auth/network-request-failed': 'Sin conexión a internet.',
      'permission-denied': 'No tenés permiso para hacer esto.',
      'unavailable': 'Sin conexión a internet.',
    };
    console.error(e);
    return new Error(textos[e?.code] || 'Algo salió mal. Probá de nuevo.');
  }

  const conError = (fn) => async (...a) => {
    try { return await fn(...a); } catch (e) { throw traducir(e); }
  };

  // gid: el gimnasio abierto. Todas las lecturas y escrituras van a gimnasios/{gid}/.
  function iniciar(gid) {
    prefijo = `gimnasios/${gid}/`;
    // Instancia propia ("gimnasio"), separada de la del panel de Becker Design:
    // si compartieran la sesión, entrar como dueño en una pestaña cerraría el
    // panel en otra (y al revés). compartido/base.js usa la instancia por defecto.
    const app = firebase.apps.find((a) => a.name === 'gimnasio') || firebase.initializeApp(CONFIG.firebase, 'gimnasio');
    auth = app.auth();
    db = app.firestore();
    // La sesión del dueño y los profes dura hasta cerrar la app. La del alumno queda
    // guardada en su celular, para que el ingreso con QR no le pida el PIN cada vez.
    auth.setPersistence(duracion(localStorage.getItem(RECORDADO) === 'si'));
    const aparte = firebase.apps.find((a) => a.name === 'aparte') || firebase.initializeApp(CONFIG.firebase, 'aparte');
    authAparte = aparte.auth();
  }

  const obtener = conError(async (c, id) => {
    const s = await col(c).doc(id).get();
    return s.exists ? s.data() : null;
  });

  const listar = conError(async (c, filtro) => {
    let q = col(c);
    if (filtro?.igual !== undefined) q = q.where(filtro.campo, '==', filtro.igual);
    else if (filtro) q = q.where(filtro.campo, '>=', filtro.desde).where(filtro.campo, '<=', filtro.hasta);
    const s = await q.get();
    return s.docs.map((d) => ({ id: d.id, ...d.data() }));
  });

  const guardar = conError((c, id, datos) => col(c).doc(id).set(datos));
  const actualizar = conError((c, id, campos) => col(c).doc(id).update(campos));
  const agregar = conError(async (c, datos) => (await col(c).add(datos)).id);
  const borrar = conError((c, id) => col(c).doc(id).delete());

  function onAuth(cb) {
    auth.onAuthStateChanged((u) => cb(u ? u.email.split('@')[0] : null));
  }

  const login = conError(async (dni, clave) => {
    const esAlumno = dni.startsWith('al-');
    await auth.setPersistence(duracion(esAlumno));
    await auth.signInWithEmailAndPassword(email(dni), clave);
    recordar(esAlumno);
  });
  const salirAuth = conError(async () => { await auth.signOut(); recordar(false); });
  const crearCuenta = conError(async (dni, clave) => {
    await auth.setPersistence(duracion(false));
    await auth.createUserWithEmailAndPassword(email(dni), clave);
    recordar(false);
  });

  // Crea la cuenta de un profe sin cerrar la sesión del dueño.
  const crearCuentaAparte = conError(async (dni, clave) => {
    try {
      await authAparte.createUserWithEmailAndPassword(email(dni), clave);
      await authAparte.signOut();
    } catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw e;
    }
  });

  const cambiarClave = conError(async (dni, actual, nueva) => {
    const credencial = firebase.auth.EmailAuthProvider.credential(email(dni), actual);
    await auth.currentUser.reauthenticateWithCredential(credencial);
    await auth.currentUser.updatePassword(nueva);
  });

  return { modo: 'real', iniciar, obtener, listar, guardar, actualizar, agregar, borrar,
    onAuth, login, salirAuth, crearCuenta, crearCuentaAparte, cambiarClave };
})();
