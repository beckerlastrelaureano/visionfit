/**
 * graficos.js — Gráficos simples de la app: barras y línea. Una sola serie,
 * con el color del gimnasio. El valor siempre se puede leer como texto.
 */

const Graficos = (() => {
  const { $$, esc } = U;
  const numero = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

  // datos: [{ etiqueta, valor, texto, ayuda, marcada }]
  function barras(datos) {
    const tope = Math.max(1, ...datos.map((d) => d.valor));
    return `<div class="barras" style="grid-template-columns:repeat(${datos.length},minmax(0,1fr))">${datos.map((d) => `
      <div class="barra ${d.marcada ? 'hoy' : ''}" title="${esc(d.ayuda || `${d.etiqueta}: ${d.texto ?? d.valor}`)}"><span class="t-num">${esc(d.texto ?? d.valor)}</span>
        <i style="height:${Math.round((d.valor / tope) * 90)}px"></i><span>${esc(d.etiqueta)}</span></div>`).join('')}</div>`;
  }

  // puntos: [{ fecha, valor }] de más viejo a más nuevo. Al tocar un punto se lee abajo.
  function linea(puntos, unidad) {
    if (puntos.length < 2) return '<p class="t-suave">Con dos registros o más, acá aparece el gráfico.</p>';
    const [ancho, alto, izq, der, arriba, abajo] = [340, 170, 40, 16, 20, 26];
    const valores = puntos.map((p) => p.valor);
    let min = Math.min(...valores);
    let max = Math.max(...valores);
    if (min === max) { min -= 1; max += 1; }
    const inicio = -U.diasHasta(puntos[0].fecha);
    const largo = Math.max(1, inicio + U.diasHasta(puntos.at(-1).fecha));
    const x = (p) => izq + ((inicio + U.diasHasta(p.fecha)) / largo) * (ancho - izq - der);
    const y = (v) => arriba + ((max - v) / (max - min)) * (alto - arriba - abajo);
    const leer = (p) => `${U.fechaNum(p.fecha)}: ${numero(p.valor)} ${unidad}`;
    const ultimo = puntos.at(-1);
    return `<div class="linea"><svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(`De ${leer(puntos[0])} a ${leer(ultimo)}`)}">
        ${[max, min].map((v) => `<line class="linea-guia" x1="${izq}" x2="${ancho - der}" y1="${y(v)}" y2="${y(v)}"/><text x="${izq - 6}" y="${y(v) + 4}" text-anchor="end">${numero(v)}</text>`).join('')}
        <text x="${izq}" y="${alto - 6}">${U.fechaNum(puntos[0].fecha, true)}</text><text x="${ancho - der}" y="${alto - 6}" text-anchor="end">${U.fechaNum(ultimo.fecha, true)}</text>
        <polyline points="${puntos.map((p) => `${x(p).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ')}"/>
        ${puntos.map((p) => `<g data-leer="${esc(leer(p))}"><circle class="linea-toque" cx="${x(p).toFixed(1)}" cy="${y(p.valor).toFixed(1)}" r="14"/><circle class="linea-punto" cx="${x(p).toFixed(1)}" cy="${y(p.valor).toFixed(1)}" r="4"/></g>`).join('')}
      </svg><p class="t-suave t-num linea-lectura">${esc(leer(ultimo))}</p></div>`;
  }

  // Engancha la lectura de los puntos después de poner linea() en la pantalla.
  function activarLinea(raiz) {
    $$('.linea', raiz).forEach((caja) => {
      const mostrar = (e) => {
        const g = e.target.closest('[data-leer]');
        if (g) caja.querySelector('.linea-lectura').textContent = g.dataset.leer;
      };
      caja.addEventListener('pointerover', mostrar);
      caja.addEventListener('click', mostrar);
    });
  }

  return { barras, linea, activarLinea, numero };
})();
