/**
 * catalogo.js — Lista de funciones del sistema y qué incluye cada plan.
 * -----------------------------------------------------------------------
 * Es la única lista de funciones. El panel arma sus interruptores con ella
 * y la app del gimnasio arma su menú con ella.
 *
 * Para sumar una función nueva: agregala en FUNCIONES y marcá en PLANES en
 * qué planes viene incluida. "lista: false" = todavía no está programada
 * (se puede activar, pero en la app figura como "próximamente").
 */

const CATALOGO = (() => {
  const GRUPOS = {
    gestion: "Gestión",
    entrenamiento: "Entrenamiento",
    motivacion: "Asistencia y motivación",
    comunicacion: "Comunicación"
  };

  const FUNCIONES = [
    { id: "alumnos", nombre: "Alumnos y cuotas", detalle: "Registro de alumnos, pagos, vencimientos y aviso de cuotas vencidas.", grupo: "gestion", lista: true },
    { id: "actividades", nombre: "Actividades y turnos", detalle: "Musculación, funcional, spinning… con turnos y cupos.", grupo: "gestion", lista: true },
    { id: "equipo", nombre: "Profes y roles", detalle: "Dueño, profes y carga de alumnos, cada uno con su panel.", grupo: "gestion", lista: true },
    { id: "asistencia", nombre: "Asistencia", detalle: "El profe toma asistencia por turno o por día.", grupo: "gestion", lista: true },
    { id: "reparto", nombre: "Pagos a profes", detalle: "Porcentaje por actividad y liquidación mensual.", grupo: "gestion", lista: true },
    { id: "reportes", nombre: "Reportes del mes", detalle: "Ingresos, alumnos activos y bajas.", grupo: "gestion", lista: false },
    { id: "ingresoQR", nombre: "Ingreso con QR", detalle: "El alumno registra su llegada en la puerta.", grupo: "gestion", lista: false },

    { id: "rutinas", nombre: "Rutinas", detalle: "Armado de rutinas y panel del alumno con su rutina.", grupo: "entrenamiento", lista: true },
    { id: "ejercicios", nombre: "Ejercicios con animación", detalle: "Banco de ejercicios con GIF para musculación.", grupo: "entrenamiento", lista: true },
    { id: "nfc", nombre: "NFC en máquinas", detalle: "El alumno acerca el celular a la máquina y ve el ejercicio.", grupo: "entrenamiento", lista: false },
    { id: "ejerciciosPropios", nombre: "Ejercicios propios", detalle: "El alumno carga sus propios ejercicios.", grupo: "entrenamiento", lista: false },
    { id: "fichaInicial", nombre: "Ficha inicial", detalle: "Objetivos, lesiones y nivel del alumno.", grupo: "entrenamiento", lista: false },
    { id: "progreso", nombre: "Progreso con gráficos", detalle: "Peso, medidas y cargas por ejercicio.", grupo: "entrenamiento", lista: false },

    { id: "metricaAsistencia", nombre: "% de asistencia", detalle: "El alumno ve su asistencia del mes.", grupo: "motivacion", lista: false },
    { id: "rachas", nombre: "Rachas", detalle: "Días seguidos entrenando.", grupo: "motivacion", lista: false },
    { id: "ranking", nombre: "Ranking", detalle: "Ranking de asistencia del gimnasio.", grupo: "motivacion", lista: false },
    { id: "premios", nombre: "Premios por asistencia", detalle: "Beneficio para quien llega al % del mes.", grupo: "motivacion", lista: false },

    { id: "whatsapp", nombre: "Avisos de cuota por WhatsApp", detalle: "Lista de quién debe o vence, y el mensaje listo para mandar con un toque.", grupo: "comunicacion", lista: true },
    { id: "avisos", nombre: "Avisos en la app", detalle: "Feriados y cambios de horario.", grupo: "comunicacion", lista: false }
  ];

  // Qué funciones trae cada plan. Lo que no figura viene apagado.
  const PLANES = {
    basico: {
      nombre: "Básico", precio: 20000,
      funciones: ["alumnos", "whatsapp"]
    },
    basicoRutinas: {
      nombre: "Básico Rutinas", precio: 20000,
      funciones: ["rutinas", "ejercicios"]
    },
    // Pro no trae actividades con turnos ni pagos a profes: eso es de Premium.
    pro: {
      nombre: "Pro", precio: 29000,
      funciones: ["alumnos", "equipo", "asistencia", "reportes",
        "rutinas", "ejercicios", "fichaInicial", "whatsapp"]
    },
    premium: {
      nombre: "Premium", precio: 49000,
      funciones: FUNCIONES.map((f) => f.id)
    }
  };

  // Devuelve { idFuncion: true/false } con lo que trae el plan.
  function funcionesDePlan(planId) {
    const incluidas = new Set(PLANES[planId]?.funciones || []);
    return Object.fromEntries(FUNCIONES.map((f) => [f.id, incluidas.has(f.id)]));
  }

  // Funciones que el gimnasio tiene distintas a su plan (extras o quitadas).
  function excepciones(gym) {
    const base = funcionesDePlan(gym.plan);
    return FUNCIONES.filter((f) => !!gym.funciones?.[f.id] !== base[f.id]);
  }

  return { GRUPOS, FUNCIONES, PLANES, funcionesDePlan, excepciones };
})();
