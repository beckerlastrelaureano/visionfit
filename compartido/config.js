/**
 * config.js — Configuración general del sistema (la usan el panel y la app).
 * -----------------------------------------------------------------------
 * Mientras "apiKey" diga "COMPLETAR", todo funciona en MODO DEMO: los datos
 * quedan guardados en este navegador y sirven solo para probar.
 *
 * Para usarlo de verdad, seguí README.md (crear el Firebase de Becker Design
 * y pegar acá sus datos).
 */

const CONFIG = {
  // Nombre del sistema. Cambiarlo acá lo cambia en todas las pantallas.
  nombreSistema: "Power Gym",

  // Dominio público (página de venta, consola en /admin y app de cada gimnasio en /identificador).
  // Vacío = el folleto dice "Consultá por WhatsApp". Completarlo cuando el dominio funcione (gym.bekcenter.com).
  webVentas: "",

  // Marca que figura como dueña del sistema (solo en el panel y en el pie).
  empresa: "Becker Design",

  // Firebase de Becker Design (proyecto "becker-gimnasios"). Estos datos son
  // públicos por diseño: la seguridad la ponen las reglas (firestore.rules).
  firebase: {
    apiKey: "AIzaSyC7WDba_bXN1DBuXNfRLbRjz0kf8OtH14I",
    authDomain: "becker-gimnasios.firebaseapp.com",
    projectId: "becker-gimnasios",
    storageBucket: "becker-gimnasios.firebasestorage.app",
    messagingSenderId: "276607224715",
    appId: "1:276607224715:web:5111100a5cadb990e7fd8e"
  },

  // WhatsApp de ventas (página de inicio). Código de país + área + número, sin espacios.
  whatsappVentas: "5492954574231",

  // Días de prueba gratis para un gimnasio nuevo.
  diasPrueba: 7,

  // Cuántos días antes del vencimiento una cuota pasa a "vence pronto".
  diasAviso: 7,

  // Dominio de las cuentas de dueños y profes en Firebase (DNI@dominio).
  // Es interno: nadie lo escribe ni lo ve. No cambiarlo: las cuentas ya creadas
  // quedarían inutilizables. Una persona tiene una sola cuenta aunque
  // esté en varios gimnasios.
  dominioCuentas: "cuentas.atlas.app",

  // Actividades con las que arranca un gimnasio nuevo. Cada gimnasio después
  // tiene las suyas (se guardan en su config/publico).
  //   tipo "clase": tiene turnos, y el profe pasa lista por turno.
  //   tipo "sala": sin turnos, el alumno viene con su rutina.
  //   rutinas: la actividad usa rutinas y ejercicios.
  actividadesIniciales: [
    { id: "musculacion", nombre: "Musculación", tipo: "sala", rutinas: true },
    { id: "funcional", nombre: "Funcional", tipo: "clase", rutinas: true },
    { id: "spinning", nombre: "Spinning", tipo: "clase" },
    { id: "pilates", nombre: "Pilates", tipo: "clase" },
    { id: "yoga", nombre: "Yoga", tipo: "clase" },
    { id: "stretching", nombre: "Stretching", tipo: "clase" }
  ]
};

// Las actividades del gimnasio abierto. La app las carga al arrancar.
CONFIG.actividades = CONFIG.actividadesIniciales;

// ?demo en la dirección fuerza el modo demo aunque haya Firebase configurado.
CONFIG.modoDemo = CONFIG.firebase.apiKey === "COMPLETAR" ||
  new URLSearchParams(location.search).has("demo");
