/**
 * progreso.js — Progreso del alumno: medidas del cuerpo y kilos por ejercicio.
 * Todo está en un documento por alumno: progreso/{dni} { medidas, cargas }.
 *   medidas: [{ fecha, peso, cintura, … }]
 *   cargas:  { ejId: { nombre, registros: [{ fecha, kg }] } }
 * Lo escribe solo el alumno; el dueño y los profes lo miran.
 */

const Progreso = (() => {
  const { $, $$, esc, ic } = U;
  const { campo, conCarga } = UI;
  const MEDIDAS = [
    { id: 'peso', nombre: 'Peso', unidad: 'kg', max: 400 },
    { id: 'cintura', nombre: 'Cintura', unidad: 'cm', max: 300 },
    { id: 'cadera', nombre: 'Cadera', unidad: 'cm', max: 300 },
    { id: 'pecho', nombre: 'Pecho', unidad: 'cm', max: 300 },
    { id: 'brazo', nombre: 'Brazo', unidad: 'cm', max: 150 },
    { id: 'pierna', nombre: 'Pierna', unidad: 'cm', max: 200 },
  ];
  const KG_MAX = 1000;
  const REGISTROS_MAX = 200; // por ejercicio y de medidas: el documento no crece sin fin
  const vacio = () => ({ medidas: [], cargas: {} });

  // "72,5" → 72.5. Si no es un número válido devuelve null.
  function aNumero(texto, max) {
    const limpio = String(texto).trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
    const n = Math.round(Number(limpio) * 100) / 100;
    return n > 0 && n <= max ? n : null;
  }

  const ordenar = (lista) => lista.sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-REGISTROS_MAX);

  // Devuelve una copia con el peso de hoy de ese ejercicio. kg null = borra el de hoy.
  function conCargaDeHoy(datos, ejId, nombre, kg) {
    const registros = (datos.cargas[ejId]?.registros || []).filter((r) => r.fecha !== U.hoy());
    if (kg !== null) registros.push({ fecha: U.hoy(), kg });
    const cargas = { ...datos.cargas, [ejId]: { nombre, registros: ordenar(registros) } };
    if (!registros.length) delete cargas[ejId];
    return { ...datos, cargas };
  }
  const ultimaCarga = (datos, ejId) => datos?.cargas[ejId]?.registros.at(-1)?.kg;

  function resumen(puntos, unidad) {
    if (puntos.length < 2) return '';
    const dif = Math.round((puntos.at(-1).valor - puntos[0].valor) * 100) / 100;
    return `<p class="t-suave">Desde el ${U.fechaNum(puntos[0].fecha)}: <strong class="t-num" style="color:var(--texto)">${dif > 0 ? '+' : ''}${Graficos.numero(dif)} ${unidad}</strong></p>`;
  }

  // Pinta el progreso en "caja". Con "guardar" el alumno puede cargar y borrar; sin eso, solo se mira.
  function montar(caja, inicial, guardar) {
    let datos = inicial;
    let medida = MEDIDAS.find((m) => datos.medidas.some((r) => r[m.id]))?.id || 'peso';
    let ejercicio = '';

    const aplicar = async (nuevos, texto) => {
      await guardar(nuevos);
      datos = nuevos;
      U.aviso(texto);
      pintar();
    };

    function pintar() {
      const m = MEDIDAS.find((x) => x.id === medida);
      const conDatos = MEDIDAS.filter((x) => datos.medidas.some((r) => r[x.id]));
      const puntos = datos.medidas.filter((r) => r[medida]).map((r) => ({ fecha: r.fecha, valor: r[medida] }));
      const ejercicios = Object.entries(datos.cargas).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, 'es'));
      if (!datos.cargas[ejercicio]) ejercicio = ejercicios[0]?.[0] || '';
      const cargas = (datos.cargas[ejercicio]?.registros || []).map((r) => ({ fecha: r.fecha, valor: r.kg }));
      const hoy = datos.medidas.find((r) => r.fecha === U.hoy()) || {};
      const anterior = (id) => [...datos.medidas].reverse().find((r) => r[id])?.[id];
      const registros = [...puntos].reverse().slice(0, 6);

      caja.innerHTML = `${guardar ? `<form class="panel col" style="padding:18px;gap:14px"><h2 class="t-titulo">Medidas de hoy</h2>
          <p class="t-suave">Completá solo las que quieras.</p>
          <div class="dos-columnas">${MEDIDAS.map((x) => campo(`${x.nombre} (${x.unidad})`, `<input class="input t-num" name="${x.id}" inputmode="decimal" autocomplete="off" value="${hoy[x.id] ? Graficos.numero(hoy[x.id]) : ''}" placeholder="${anterior(x.id) ? Graficos.numero(anterior(x.id)) : ''}">`)).join('')}</div>
          <button class="btn btn-primario">Guardar medidas</button>
          <p class="t-tenue" style="font-size:12px">Las ven vos, tus profes y el dueño del gimnasio.</p></form>` : ''}
        <section class="panel col" style="padding:18px;gap:14px"><h2 class="t-titulo">Medidas</h2>
          ${conDatos.length ? `<div class="filtros">${conDatos.map((x) => `<button type="button" class="filtro ${x.id === medida ? 'activo' : ''}" data-medida="${x.id}">${x.nombre}</button>`).join('')}</div>
            ${Graficos.linea(puntos, m.unidad)}${resumen(puntos, m.unidad)}
            <div>${registros.map((r) => `<div class="fila registro"><span class="t-num t-suave">${U.fechaNum(r.fecha)}</span><strong class="t-num">${Graficos.numero(r.valor)} ${m.unidad}</strong>${guardar ? `<button type="button" class="btn btn-fantasma btn-icono" data-quitar="${r.fecha}" aria-label="Borrar ${m.nombre.toLowerCase()} del ${U.fechaNum(r.fecha)}">${ic('borrar')}</button>` : ''}</div>`).join('')}</div>`
            : '<p class="t-suave">Todavía no hay medidas.</p>'}</section>
        <section class="panel col" style="padding:18px;gap:14px"><h2 class="t-titulo">Kilos por ejercicio</h2>
          ${ejercicios.length ? `${campo('Ejercicio', `<select class="input select" data-ejercicio>${ejercicios.map(([id, e]) => `<option value="${esc(id)}" ${id === ejercicio ? 'selected' : ''}>${esc(e.nombre)}</option>`).join('')}</select>`)}
            ${Graficos.linea(cargas, 'kg')}${cargas.length === 1 ? `<p class="t-num">${U.fechaNum(cargas[0].fecha)}: ${Graficos.numero(cargas[0].valor)} kg</p>` : resumen(cargas, 'kg')}`
            : `<p class="t-suave">${guardar ? 'Anotá los kilos en tu rutina y acá vas a ver cómo subís.' : 'Todavía no anotó kilos en su rutina.'}</p>`}</section>`;

      Graficos.activarLinea(caja);
      $$('[data-medida]', caja).forEach((b) => b.addEventListener('click', () => { medida = b.dataset.medida; pintar(); }));
      const sel = $('[data-ejercicio]', caja);
      if (sel) sel.addEventListener('change', () => { ejercicio = sel.value; pintar(); });
      if (!guardar) return;

      const f = $('form', caja);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const fila = { fecha: U.hoy() };
        for (const x of MEDIDAS) {
          const texto = f[x.id].value.trim();
          if (!texto) continue;
          const n = aNumero(texto, x.max);
          if (n === null) return U.aviso(`Revisá ${x.nombre.toLowerCase()}: tiene que ser un número de hasta ${x.max}`, 'error');
          fila[x.id] = n;
        }
        if (Object.keys(fila).length === 1) return U.aviso('Completá al menos una medida', 'error');
        const medidas = ordenar([...datos.medidas.filter((r) => r.fecha !== U.hoy()), fila]);
        if (!fila[medida]) medida = MEDIDAS.find((x) => fila[x.id]).id;
        conCarga($('button', f), () => aplicar({ ...datos, medidas }, 'Medidas guardadas'));
      });
      $$('[data-quitar]', caja).forEach((b) => b.addEventListener('click', async () => {
        if (!(await U.confirmar(`¿Borrar ${m.nombre.toLowerCase()} del ${U.fechaNum(b.dataset.quitar)}?`, 'Borrar'))) return;
        const medidas = datos.medidas.map((r) => {
          if (r.fecha !== b.dataset.quitar) return r;
          const { [medida]: _, ...resto } = r;
          return resto;
        }).filter((r) => Object.keys(r).length > 1);
        conCarga(b, () => aplicar({ ...datos, medidas }, 'Registro borrado'));
      }));
    }
    pintar();
  }

  // Para el dueño y los profes: el progreso de un alumno en una ventana.
  async function ver(alumno) {
    const datos = (await Datos.obtenerProgreso(alumno.dni)) || vacio();
    const d = U.modal(`<div class="modal-cuerpo"><h2 class="t-titulo">Progreso de ${esc(alumno.nombre)}</h2>
      <div class="col" style="gap:14px" data-progreso></div>
      <div class="acciones"><button class="btn btn-secundario" data-cerrar>Cerrar</button></div></div>`);
    montar($('[data-progreso]', d), datos, null);
  }

  return { montar, ver, vacio, aNumero, conCargaDeHoy, ultimaCarga, KG_MAX };
})();
