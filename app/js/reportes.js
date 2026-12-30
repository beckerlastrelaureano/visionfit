/**
 * reportes.js — Reportes del mes para el dueño: cuánto se cobró, altas,
 * quién no renovó y qué días viene más gente. Los números salen de Cuentas.reporte.
 */

const Reportes = (() => {
  const { $, esc, ic } = U;
  const { estado, avatar, cabecera, dato, panelVacio, nombreActividad, primerNombre } = UI;
  const MESES_ATRAS = 5;
  const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  // Plata corta para las barras: "$114 mil", "$1,2 M".
  const corta = (n) => (n >= 1e6 ? `$${Graficos.numero(Math.round(n / 1e5) / 10)} M` : n >= 1000 ? `$${Math.round(n / 1000)} mil` : U.plata(n));

  function comparar(ahora, antes, contra) {
    if (!antes) return '';
    const p = Math.round(((ahora - antes) / antes) * 100);
    return p === 0 ? `igual que ${contra}` : `${Math.abs(p)}% ${p > 0 ? 'más' : 'menos'} que ${contra}`;
  }

  // Planilla de cobros. Con ; y BOM, el Excel en español la abre bien.
  function descargar(pagos, mes) {
    // Un texto que empieza con = + - @ Excel lo toma como fórmula: se le antepone un apóstrofo.
    const celda = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
    const filas = [['Fecha', 'Alumno', 'DNI', 'Monto', 'Meses', 'Concepto', 'Vence'],
      ...pagos.map((p) => [U.fechaNum(p.fecha), p.nombre, p.dni, p.monto, p.meses, p.concepto, U.fechaNum(p.venceNuevo)])];
    const url = URL.createObjectURL(new Blob([`\ufeff${filas.map((f) => f.map(celda).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `cobros-${mes}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function reportes(cont) {
    const alumnos = await Datos.listarAlumnos({ conContacto: UI.activa('whatsapp') });
    let mes = U.mesActual();
    let pedido = 0;

    async function pintar() {
      const este = ++pedido;
      const meses = Array.from({ length: MESES_ATRAS + 1 }, (_, i) => U.sumarMeses(`${mes}-01`, i - MESES_ATRAS).slice(0, 7));
      const [pagos, presencias] = await Promise.all([Datos.pagosEntre(`${meses[0]}-01`, `${mes}-31`), Datos.presencias(`${mes}-01`, `${mes}-31`)]);
      if (este !== pedido) return; // ya se eligió otro mes
      const r = Cuentas.reporte({ mes, meses, hoy: U.hoy(), alumnos, pagos });
      const enCurso = mes === U.mesActual();
      const contra = `${U.nombreMes(meses.at(-2)).split(' ')[0]}${enCurso ? ' a esta altura' : ''}`;
      const personas = new Set(presencias.map((p) => p.dni)).size;
      // Promedio de gente por lunes, por martes…: un mes puede tener cinco lunes y cuatro martes.
      const porDia = DIAS.map((etiqueta, i) => {
        const suyas = presencias.filter((p) => U.diaTurno(p.fecha) === i);
        const fechas = new Set(suyas.map((p) => p.fecha)).size;
        return { etiqueta, valor: fechas ? Math.round((suyas.length / fechas) * 10) / 10 : 0 };
      });
      const masLleno = Math.max(...porDia.map((d) => d.valor));

      cont.innerHTML = `${cabecera({ titulo: 'Reportes', sub: U.nombreMes(mes),
          acciones: `<div class="campo"><label for="mes">Mes</label><input class="input t-num" type="month" id="mes" value="${mes}" max="${U.mesActual()}" style="width:170px"></div>
            <button class="btn btn-secundario" id="bajar" ${r.pagosDelMes.length ? '' : 'disabled'}>${ic('descargar')}Cobros en Excel</button>` })}
        <section class="resumen">
          ${dato({ titulo: 'Cobrado', icono: 'plata', numero: `<span class="plata-chica">${U.plata(r.cobrado)}</span>`, pie: comparar(r.cobrado, r.cobradoAntes, contra) })}
          ${dato({ titulo: 'Pagaron', icono: 'check-circulo', numero: r.pagaron, pie: `${r.pagosDelMes.length} cobro${r.pagosDelMes.length === 1 ? '' : 's'}` })}
          ${dato({ titulo: 'Altas', icono: 'alumnos', numero: r.altas.length, pie: `hoy hay ${alumnos.length} alumnos` })}
          ${dato({ titulo: 'No renovaron', icono: 'alerta', numero: r.noRenovaron.length, pie: 'se les venció y no pagaron' })}
          ${dato({ titulo: 'Vinieron', icono: 'calendario', numero: personas, pie: 'personas distintas' })}
        </section>
        <div class="grilla-auto">
          <section class="panel"><div class="panel-cab"><h2 class="t-titulo">Cobrado por mes</h2></div>
            ${Graficos.barras(r.porMes.map((m) => ({ etiqueta: U.nombreMes(m.mes).slice(0, 3), valor: m.cobrado, texto: corta(m.cobrado), ayuda: `${U.nombreMes(m.mes)}: ${U.plata(m.cobrado)}`, marcada: m.mes === mes })))}</section>
          <section class="panel"><div class="panel-cab"><h2 class="t-titulo">Qué día viene más gente</h2></div>
            ${presencias.length ? `${Graficos.barras(porDia.map((d) => ({ ...d, texto: Graficos.numero(d.valor), marcada: d.valor === masLleno })))}<p class="t-tenue" style="font-size:12px;padding:0 18px 18px">Promedio de personas por día.</p>` : panelVacio('No hay asistencia cargada este mes.')}</section>
          ${r.porActividad.length > 1 ? `<section class="panel" style="overflow:hidden"><div class="panel-cab"><h2 class="t-titulo">Cobrado por actividad</h2></div>
            ${r.porActividad.map((a) => `<div class="lista-fila" style="cursor:default"><div class="datos"><strong>${esc(nombreActividad(a.id))}</strong><div class="parte"><i style="width:${Math.round((a.monto / r.porActividad[0].monto) * 100)}%"></i></div></div><strong class="t-num">${U.plata(a.monto)}</strong></div>`).join('')}</section>` : ''}
          <section class="panel" style="overflow:hidden"><div class="panel-cab"><h2 class="t-titulo">No renovaron</h2><span class="chip chip-neutro t-num">${r.noRenovaron.length}</span></div>
            ${r.noRenovaron.map((a) => {
              const wa = a.sigue && UI.activa('whatsapp') ? U.linkWhatsapp(a.telefono, `Hola ${primerNombre(a.nombre)}! Te escribimos de ${estado.gym.nombre}. Hace un tiempo que no renovás la cuota. ¿Te esperamos de nuevo?`) : '';
              return `<div class="lista-fila" style="cursor:default">${avatar(a.nombre)}<div class="datos"><strong>${esc(a.nombre)}</strong><small>Venció el ${U.fechaNum(a.vence)}${a.sigue ? '' : ' · ya no está en la lista'}</small></div>
                ${wa ? `<a class="btn btn-secundario btn-chico" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>`;
            }).join('') || panelVacio('Todos los que vencían renovaron.')}</section>
          <section class="panel" style="overflow:hidden"><div class="panel-cab"><h2 class="t-titulo">Altas</h2><span class="chip chip-neutro t-num">${r.altas.length}</span></div>
            ${r.altas.map((a) => `<a class="lista-fila" style="text-decoration:none" href="#/alumnos/${esc(a.dni)}">${avatar(a.nombre)}<div class="datos"><strong>${esc(a.nombre)}</strong><small>Desde el ${U.fechaNum(a.fechaAlta)}</small></div></a>`).join('') || panelVacio('No hubo altas este mes.')}</section>
        </div>`;
      $('#mes', cont).addEventListener('change', (e) => { if (e.target.value) { mes = e.target.value; pintar().catch((err) => U.aviso(err.message, 'error')); } });
      $('#bajar', cont).addEventListener('click', () => descargar(r.pagosDelMes, mes));
    }
    await pintar();
  }

  return { reportes };
})();
