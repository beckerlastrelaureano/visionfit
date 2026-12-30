/**
 * catalogo.js — Lista de funciones del sistema y qué incluye cada plan.
 * -----------------------------------------------------------------------
 * Es la única lista de funciones. El panel arma sus interruptores con ella
 * y la app del gimnasio arma su menú con ella.
 *
 * Para sumar una función nueva: agregala en FUNCIONES y marcá en PLANES en
 * qué planes viene incluida. Los topes (alumnos, profes, actividades) también
 * se definen en PLANES. "lista: false" = todavía no está programada
 * (se puede activar, pero en la app figura como "próximamente").
 *
 * Un pedido de un solo gimnasio va en el grupo "medida": queda apagado para
 * todos y se prende desde la consola solo para ese cliente. Nunca se hace una
 * copia del sistema para un cliente.
 */

const CATALOGO = (() => {
  const GRUPOS = {
    gestion: "Gestión",
    entrenamiento: "Entrenamiento",
    motivacion: "Asistencia y motivación",
    comunicacion: "Comunicación",
    medida: "A medida" // pedidas por un cliente: no vienen en ningún plan, se prenden a mano
  };

  const FUNCIONES = [
    { id: "alumnos", nombre: "Alumnos y cuotas", detalle: "Registro de alumnos, pagos, vencimientos y aviso de cuotas vencidas.", grupo: "gestion", lista: true },
    { id: "actividades", nombre: "Actividades y turnos", detalle: "Musculación, funcional, spinning… con turnos y cupos.", grupo: "gestion", lista: true },
    { id: "equipo", nombre: "Profes y roles", detalle: "Dueño, profes y carga de alumnos, cada uno con su panel.", grupo: "gestion", lista: true },
    { id: "asistencia", nombre: "Asistencia", detalle: "El profe toma asistencia por turno o por día.", grupo: "gestion", lista: true },
    { id: "reparto", nombre: "Pagos a profes", detalle: "Porcentaje por actividad y liquidación mensual.", grupo: "gestion", lista: true },
    { id: "reportes", nombre: "Reportes del mes", detalle: "Cuánto se cobró, altas, quién no renovó y qué días viene más gente.", grupo: "gestion", lista: true },
    { id: "ingresoQR", nombre: "Ingreso con QR", detalle: "El alumno escanea el cartel de la puerta y queda registrada su llegada.", grupo: "gestion", lista: true },

    { id: "rutinas", nombre: "Rutinas", detalle: "Armado de rutinas y panel del alumno con su rutina.", grupo: "entrenamiento", lista: true },
    { id: "ejercicios", nombre: "Ejercicios con animación", detalle: "Banco de ejercicios con GIF para musculación.", grupo: "entrenamiento", lista: true },
    { id: "nfc", nombre: "NFC en máquinas", detalle: "El alumno acerca el celular a la máquina y ve el ejercicio.", grupo: "entrenamiento", lista: false },
    { id: "ejerciciosPropios", nombre: "Ejercicios propios", detalle: "El alumno carga sus propios ejercicios.", grupo: "entrenamiento", lista: false },
    { id: "fichaInicial", nombre: "Ficha inicial", detalle: "Objetivos, lesiones y nivel del alumno.", grupo: "entrenamiento", lista: false },
    { id: "progreso", nombre: "Progreso con gráficos", detalle: "Peso, medidas y kilos por ejercicio.", grupo: "entrenamiento", lista: true },

    { id: "metricaAsistencia", nombre: "% de asistencia", detalle: "El alumno ve su asistencia del mes.", grupo: "motivacion", lista: false },
    { id: "rachas", nombre: "Rachas", detalle: "Días seguidos entrenando.", grupo: "motivacion", lista: false },
    { id: "ranking", nombre: "Ranking", detalle: "Ranking de asistencia del gimnasio.", grupo: "motivacion", lista: false },
    { id: "premios", nombre: "Premios por asistencia", detalle: "Beneficio para quien llega al % del mes.", grupo: "motivacion", lista: false },

    { id: "whatsapp", nombre: "Avisos de cuota por WhatsApp", detalle: "Lista de quién debe o vence, y el mensaje listo para mandar con un toque.", grupo: "comunicacion", lista: true },
    { id: "avisos", nombre: "Avisos en la app", detalle: "Feriados y cambios de horario.", grupo: "comunicacion", lista: false }
  ];

  // Topes: cuánto puede cargar cada gimnasio. null = sin tope.
  // Los profes cuentan solo a los que dan clase (no a "Carga de alumnos").
  const TOPES = [
    { id: "alumnos", nombre: "Alumnos", uno: "alumno", varios: "alumnos" },
    { id: "profes", nombre: "Profes", uno: "profe", varios: "profes" },
    { id: "actividades", nombre: "Actividades", uno: "actividad", varios: "actividades" }
  ];

  // Qué funciones y qué topes trae cada plan. Lo que no figura viene apagado.
  // Los identificadores (basico, pro, premium) quedan guardados en la base:
  // no cambiarlos. Los planes no tienen nombre propio: se muestran por su
  // precio y por para quién son ("frase").
  const PLANES = {
    basico: {
      precio: 25000,
      frase: "Para el personal trainer que trabaja solo.",
      funciones: ["alumnos", "rutinas", "ejercicios", "whatsapp"],
      topes: { alumnos: 30, profes: 0, actividades: 1 }
    },
    pro: {
      precio: 35000,
      frase: "Para el gimnasio chico o de una sola actividad.",
      funciones: ["alumnos", "actividades", "equipo", "asistencia", "reportes",
        "rutinas", "ejercicios", "fichaInicial", "whatsapp"],
      topes: { alumnos: 150, profes: 3, actividades: 1 }
    },
    premium: {
      precio: 45000,
      frase: "Para el gimnasio con varias actividades y muchos profes.",
      funciones: FUNCIONES.filter((f) => f.grupo !== "medida").map((f) => f.id),
      topes: { alumnos: null, profes: null, actividades: null }
    },
    // Plan viejo: ya no se ofrece. Queda para los gimnasios que lo tengan guardado.
    basicoRutinas: {
      nombre: "Plan viejo de rutinas", precio: 20000, retirado: true,
      frase: "", funciones: ["rutinas", "ejercicios"],
      topes: { alumnos: null, profes: null, actividades: null }
    }
  };

  // Cómo se nombra un plan en un texto: "Plan de $35.000".
  for (const p of Object.values(PLANES)) p.nombre ||= `Plan de $${p.precio.toLocaleString("es-AR")}`;

  // Los planes que se ofrecen hoy, en orden.
  const enVenta = () => Object.entries(PLANES).filter(([, p]) => !p.retirado).map(([id, p]) => ({ id, ...p }));

  const topesDePlan = (planId) => ({ alumnos: null, profes: null, actividades: null, ...PLANES[planId]?.topes });

  // Tope guardado en un gimnasio. Los gimnasios anteriores a los topes no tienen ninguno.
  const topeDe = (gym, id) => gym?.topes?.[id] ?? null;

  // "Hasta 30 alumnos", "1 actividad", "Alumnos sin límite". Vacío si el tope es 0.
  function textoTope(id, n) {
    const t = TOPES.find((x) => x.id === id);
    if (n === null || n === undefined) return `${t.nombre} sin límite`;
    if (n === 0) return "";
    return n === 1 ? `1 ${t.uno}` : `Hasta ${n} ${t.varios}`;
  }
  const textosTopes = (topes) => TOPES.map((t) => textoTope(t.id, topes[t.id])).filter(Boolean);

  // ¿Algún tope de este gimnasio es distinto al de su plan?
  const topesAMedida = (gym) => TOPES.some((t) => topeDe(gym, t.id) !== topesDePlan(gym.plan)[t.id]);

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

  return { GRUPOS, FUNCIONES, PLANES, TOPES, enVenta, funcionesDePlan, topesDePlan, topeDe, textoTope, textosTopes, topesAMedida, excepciones };
})();
