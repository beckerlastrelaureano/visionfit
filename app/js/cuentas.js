/**
 * cuentas.js — Las cuentas del gimnasio. Solo calcula, nunca guarda nada.
 */

const Cuentas = (() => {
  const mismasActividades = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

  // Precio de un grupo de actividades: si hay un combo exacto vale el combo;
  // si no, la suma de los precios sueltos.
  function precioDe(actividades, negocio) {
    if (!actividades.length) return { monto: 0, detalle: 'Elegí al menos una actividad' };
    const combo = (negocio.combos || []).find((c) => mismasActividades(c.actividades || [], actividades));
    if (combo) return { monto: Number(combo.precio) || 0, detalle: `Combo ${combo.nombre}` };
    const monto = actividades.reduce((t, a) => t + (Number(negocio.precios?.[a]) || 0), 0);
    return { monto, detalle: actividades.length > 1 ? 'Suma de cada actividad' : 'Precio de la actividad' };
  }

  // Reparte un cobro entre las actividades del alumno, según el precio suelto
  // de cada una. Sin precios cargados, reparte en partes iguales.
  function reparto(monto, actividades, negocio) {
    if (!actividades.length) return {};
    const precios = actividades.map((a) => Number(negocio.precios?.[a]) || 0);
    const total = precios.reduce((t, p) => t + p, 0);
    const resultado = {};
    let asignado = 0;
    actividades.forEach((a, i) => {
      const parte = total ? (monto * precios[i]) / total : monto / actividades.length;
      const redondeada = i === actividades.length - 1 ? monto - asignado : Math.round(parte);
      resultado[a] = redondeada;
      asignado += redondeada;
    });
    return resultado;
  }

  // Una fila por actividad para el cuadro del mes. Las apagadas aparecen solo si
  // ese mes tuvieron cobros o pagos, para que los totales no pierdan plata.
  function cuadro({ mes, alumnos, pagos, asistencias, pagosProfes, negocio, equipo, actividades }) {
    const enUso = (id) => CONFIG.actividades.some((a) => a.id === id);
    return actividades.map((act) => {
      const clases = asistencias.filter((a) => a.actividad === act.id);
      const presentes = clases.flatMap((c) => c.presentes || []);
      const recaudado = pagos.reduce((t, p) => t + (p.reparto?.[act.id] || 0), 0);
      const porcentaje = Number(negocio.porcentajes?.[act.id]) || 0;
      const aPagar = Math.round((recaudado * porcentaje) / 100);
      const deLaActividad = pagosProfes.filter((p) => p.actividad === act.id);
      const pagado = deLaActividad.filter((p) => p.periodo === mes).reduce((t, p) => t + p.monto, 0);
      const ultimo = deLaActividad.map((p) => p.fecha).sort().pop() || null;
      return {
        ...act,
        inscriptos: alumnos.filter((a) => (a.actividades || []).includes(act.id)).length,
        vinieron: new Set(presentes).size,
        asistencias: presentes.length,
        recaudado, porcentaje, aPagar, pagado, ultimo,
        saldo: aPagar - pagado,
        profes: equipo.filter((e) => (e.actividades || []).includes(act.id)),
      };
    }).filter((f) => enUso(f.id) || f.recaudado || f.pagado);
  }

  // Números del mes para Reportes. "No renovaron": se les venció la cuota ese mes
  // y hasta hoy no volvieron a pagar. Los alumnos ya eliminados salen de sus pagos.
  function reporte({ mes, meses, hoy, alumnos, pagos }) {
    const suma = (lista) => lista.reduce((t, p) => t + (Number(p.monto) || 0), 0);
    const deMes = (m) => pagos.filter((p) => p.fecha.startsWith(m));
    const pagosDelMes = deMes(mes).sort((a, b) => a.fecha.localeCompare(b.fecha));
    // El mes en curso se compara con el anterior hasta el mismo día.
    const hastaDia = mes === hoy.slice(0, 7) ? hoy.slice(8) : '31';
    const antes = deMes(meses.at(-2)).filter((p) => p.fecha.slice(8) <= hastaDia);

    const vencimientos = new Map();
    for (const p of pagos) {
      if (p.venceNuevo && p.venceNuevo > (vencimientos.get(p.dni)?.vence || '')) vencimientos.set(p.dni, { dni: p.dni, nombre: p.nombre, vence: p.venceNuevo, sigue: false });
    }
    for (const a of alumnos) vencimientos.set(a.dni, { ...a, sigue: true });

    const actividades = {};
    for (const p of pagosDelMes) for (const [id, monto] of Object.entries(p.reparto || {})) actividades[id] = (actividades[id] || 0) + monto;

    return {
      pagosDelMes,
      cobrado: suma(pagosDelMes),
      cobradoAntes: suma(antes),
      pagaron: new Set(pagosDelMes.map((p) => p.dni)).size,
      altas: alumnos.filter((a) => a.fechaAlta?.startsWith(mes)).sort((a, b) => b.fechaAlta.localeCompare(a.fechaAlta)),
      noRenovaron: [...vencimientos.values()].filter((v) => v.vence?.startsWith(mes) && v.vence < hoy).sort((a, b) => a.vence.localeCompare(b.vence)),
      porMes: meses.map((m) => ({ mes: m, cobrado: suma(deMes(m)) })),
      porActividad: Object.entries(actividades).filter(([, monto]) => monto > 0).map(([id, monto]) => ({ id, monto })).sort((a, b) => b.monto - a.monto),
    };
  }

  return { precioDe, reparto, cuadro, reporte };
})();
