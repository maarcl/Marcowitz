/*
 * Marcowitz (web): pantallas. Traducción de app.py (Streamlit) a una web app.
 * 01 Activos · 02 Estadísticas · 03 Frontera · 04 Mi cartera, y Ajustes (antes, la barra lateral).
 */
(function () {
  "use strict";
  const M = window.Mates, D = window.Datos, G = window.Graficos, A = window.Aprende, DG = window.Diagnostico;
  const C = G.C;
  const REPO = "https://github.com/maarcl/Marcowitz";
  const ACCION = REPO + "/actions/workflows/precios.yml";

  // ------------------------------------------------------------ carteras famosas
  const FAMOSAS = {
    "Buffett 90/10": { pesos: { VOO: 0.9, SHY: 0.1 },
      nota: "Lo que Warren Buffett dejó escrito para la herencia de su mujer (carta a accionistas de 2013): 90% en un fondo índice del S&P 500 y 10% en bonos del Estado a corto plazo." },
    "Cartera permanente (Browne)": { pesos: { VTI: 0.25, TLT: 0.25, GLD: 0.25, BIL: 0.25 },
      nota: "Harry Browne: 25% acciones, 25% bonos largos, 25% oro y 25% liquidez. Pensada para aguantar cualquier escenario económico." },
    "3 fondos (Bogle)": { pesos: { VTI: 0.5, VXUS: 0.3, BND: 0.2 },
      nota: "La cartera de 3 fondos indexados que popularizaron los seguidores de John Bogle (fundador de Vanguard): acciones de EE. UU., acciones del resto del mundo y bonos. Los porcentajes varían según la persona; este es un ejemplo." },
    "Clásica 60/40": { pesos: { VTI: 0.6, BND: 0.4 },
      nota: "60% acciones y 40% bonos. La referencia más usada para una cartera equilibrada." },
  };
  const UNIVERSO_CLASICO = [...new Set(Object.values(FAMOSAS).flatMap((f) => Object.keys(f.pesos)))].sort();

  // ------------------------------------------------------------ estado
  const E = D.cargarEstado();
  const UI = { pestana: 1, eleccion3: null, punto: null, mezcla: "Mismo riesgo, más rentab.", animar: true };
  let CATALOGO = {}, INFO = null, CACHE = {};
  const guardar = () => { D.guardarEstado(E); };

  // ------------------------------------------------------------ formato
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const coma = (x, d = 1) => x.toFixed(d).replace(".", ",");
  const pctCifra = (x) => coma(x * 100);
  const pct = (x) => coma(x * 100) + " %";
  const euros = (x) => G.miles(x) + " €";
  const mmaaaa = D.mmaaaa;
  const resalta = (t) => `<span class="resalta">${esc(t)}</span>`;
  const recuperacion = (c) => (c.meses_recuperar === null ? "aún no" : `${c.meses_recuperar} meses`);
  const $ = (s, r = document) => r.querySelector(s);

  // ------------------------------------------------------------ piezas de HTML
  function cajetin(n, nombre, R) {
    return `<div class="cajetin anim"><div class="marca">MARCOWITZ</div><div class="datos">
      <span>PLANO Nº ${String(n).padStart(2, "0")} · <b>${esc(nombre.toUpperCase())}</b></span>
      <span>${R ? `${R.meses} MESES · ${mmaaaa(R.desde)}–${mmaaaa(R.hasta)}` : "SIN DATOS"}</span></div></div>`;
  }
  const etiqueta = (t) => `<p class="etq">${esc(t)}</p>`;
  function cifra(etq, numero, sufijo, frase) {
    return `<div class="cifra"><p class="etq anim">${esc(etq)}</p>
      <div class="num anim d1">${esc(numero)}${sufijo ? `<small>${esc(sufijo)}</small>` : ""}</div>
      <div class="frase anim d2">${frase}</div></div>`;
  }
  function secundarias(lista) {
    return `<div class="secundarias anim d3">` + lista.map(([e, v, s]) =>
      `<div class="sec"><p class="etq">${esc(e)}</p><div class="valor">${esc(v)}${s ? `<small>${esc(s)}</small>` : ""}</div></div>`).join("") + "</div>";
  }
  function coloresDe(orden) {
    const tonos = [C.lima, C.texto];
    orden.forEach((_, i) => { if (i >= 2) tonos.push(i % 2 ? C.azulOscuro : C.azulMedio); });
    const out = {}; orden.forEach((n, i) => { out[n] = tonos[i]; }); return out;
  }
  function piezas(nombres, pesos, titulo, colores = null, lista = true) {
    let d = nombres.map((n, i) => [n, pesos[i]]).filter(([, p]) => p > 0.005);
    if (!colores) { d.sort((a, b) => b[1] - a[1]); colores = coloresDe(d.map((x) => x[0])); }
    else { const o = Object.keys(colores); d.sort((a, b) => (o.indexOf(a[0]) + 999 * (o.indexOf(a[0]) < 0)) - (o.indexOf(b[0]) + 999 * (o.indexOf(b[0]) < 0))); }
    const col = (n) => colores[n] || C.azulOscuro;
    const segs = d.map(([n, p]) => `<div class="seg" style="flex:${p.toFixed(4)};background:${col(n)}" title="${esc(n)} ${coma(p * 100)} %"></div>`).join("");
    const ul = lista ? "<ul>" + d.map(([n, p]) => `<li><span><span class="marca-color" style="background:${col(n)}"></span>${esc(n)}</span><span class="pc">${coma(p * 100)} %</span></li>`).join("") + "</ul>" : "";
    return `<div class="piezas anim d3">${etiqueta(titulo)}<div class="barra">${segs}</div>${ul}</div>`;
  }
  /** filas: [[nombre, [valores...]]]; formatos: funciones por columna. */
  function tabla(columnas, filas, o = {}) {
    const cab = "<th></th>" + columnas.map((c) => `<th>${esc(c)}</th>`).join("");
    const cuerpo = filas.map(([idx, vals]) => {
      const marca = o.marcas && o.marcas[idx] ? `<span class="marca-color" style="background:${o.marcas[idx]}"></span>` : "";
      const celdas = vals.map((v, j) => {
        const f = o.formatos && o.formatos[j];
        let clase = o.lima && o.lima.includes(j) ? "lima" : "";
        if (o.claseCelda) clase = o.claseCelda(j, v) || clase;
        return `<td class="${clase}">${esc(f ? f(v) : v)}</td>`;
      }).join("");
      const cls = [idx === o.marcada ? "marcada" : "", o.pulsable ? "pulsable" : ""].join(" ").trim();
      return `<tr class="${cls}" data-fila="${esc(idx)}"><td>${marca}${esc(idx)}</td>${celdas}</tr>`;
    }).join("");
    return `<div class="caja-tabla"><table class="tabla anim d2"><thead><tr>${cab}</tr></thead><tbody>${cuerpo}</tbody></table></div>`;
  }
  const resumen = (frases) => `<ol class="resumen anim d2">` + frases.map(([imp, f], i) =>
    `<li class="${imp ? "" : "menor"}"><span class="n">${String(i + 1).padStart(2, "0")}</span><span>${esc(f)}</span></li>`).join("") + "</ol>";
  const plegable = (titulo, html) => `<details class="plegable"><summary>${esc(titulo)}</summary><div class="dentro">${html}</div></details>`;
  const aprende = (titulo, md) => plegable(titulo, A.html(md));
  const nota = (t) => `<p class="nota">${t}</p>`;
  const pie = (t) => `<p class="pie">${esc(t)}</p>`;

  // Figuras: se dibujan cuando ya están en la página (necesitan saber su ancho)
  let FIGURAS = {};
  function figura(clave, titulo, dibujar, extra = "") {
    FIGURAS[clave] = dibujar;
    return `<div class="figura" data-fig="${clave}">${etiqueta(titulo)}<div class="lienzo"></div>${extra}</div>`;
  }
  function dibujarFiguras(raiz) {
    raiz.querySelectorAll(".figura[data-fig]").forEach((el) => {
      const f = FIGURAS[el.dataset.fig];
      if (!f) return;
      const ancho = Math.max(260, Math.floor(el.querySelector(".lienzo").clientWidth));
      try { G.montar(el, f(ancho)); } catch (e) { console.error(e); el.querySelector(".lienzo").innerHTML = `<p class="nota">No he podido dibujar este gráfico.</p>`; }
    });
  }

  // ------------------------------------------------------------ cálculo
  function catalogoCompleto() {
    const cat = Object.assign({}, CATALOGO);
    for (const [n, s] of Object.entries(E.csv || {})) cat[n] = { nombre: n + " (CSV)", moneda: "EUR", origen: "csv", serie: s };
    return cat;
  }

  function calcular() {
    const cat = catalogoCompleto();
    const cartera = D.limpiarCartera(E.cartera);
    const misActivos = cartera.map((f) => f.activo);
    const sustitutos = {};
    cartera.forEach((f) => { if (f.antes) sustitutos[f.activo] = f.antes; });
    const extra = misActivos.filter((t) => !E.tickers.includes(t));
    const universo = E.tickers.concat(extra);
    const anos = E.periodo || null, rf = E.rf / 100, maximo = E.maximo / 100;
    const { tabla: tb, errores, primeras } = D.tablaPrecios(cat, universo, anos, sustitutos);
    const R = { cat, cartera, misActivos, sustitutos, extra, universo, errores, primeras, rf, maximo, tabla: tb };
    if (tb.columnas.length < 2 || tb.fechas.length < 13) { R.insuficiente = true; return R; }
    const rent = M.rentabilidades(tb);
    const { mu, cov } = M.estadisticas(rent);
    Object.assign(R, { rent, mu, cov, corr: M.correlaciones(cov), nombres: tb.columnas, vol: cov.map((f, i) => Math.sqrt(f[i])),
      desde: tb.fechas[0], hasta: tb.fechas[tb.fechas.length - 1], meses: tb.fechas.length });
    R.tope = M.limitePosible(maximo, mu.length);
    R.notaTope = R.tope >= 0.999 ? "" : ` · MÁX. ${(R.tope * 100).toFixed(0)} % POR ACTIVO`;

    // Lo caro, guardado mientras no cambien los datos ni los ajustes
    const clave = JSON.stringify([universo, anos, rf, maximo, sustitutos, tb.fechas.length, tb.fechas[0], INFO && INFO.actualizado, Object.keys(E.csv || {})]);
    if (!CACHE[clave]) {
      const W = M.carterasAleatorias(mu.length);
      const F = M.fronteraEficiente(mu, cov, 40, maximo);
      const wMin = M.minimoRiesgo(cov, maximo), wSharpe = M.maximoSharpe(mu, cov, rf, maximo);
      CACHE = { [clave]: { W, nube: M.medirMuchas(W, mu, cov), F, medF: M.medirMuchas(F, mu, cov), wMin, wSharpe } };
    }
    Object.assign(R, CACHE[clave]);
    R.claveEstab = clave;

    // Mi cartera
    R.faltan = cartera.map((f) => f.activo).filter((a) => !R.nombres.includes(a));
    if (cartera.length && !R.faltan.length) {
      const importes = {}; cartera.forEach((f) => { importes[f.activo] = f.importe; });
      const total = cartera.reduce((s, f) => s + f.importe, 0);
      const wMia = R.nombres.map((n) => (importes[n] || 0) / total);
      const rMia = M.rentabilidadCartera(wMia, mu), vMia = M.riesgoCartera(wMia, cov);
      const wMas = M.maximaRentabilidadConRiesgo(mu, cov, vMia, wMia, maximo);
      let wMenos = M.carteraParaObjetivo(mu, cov, rMia, maximo);
      if (M.riesgoCartera(wMenos, cov) > vMia || M.rentabilidadCartera(wMenos, mu) < rMia - 1e-4) wMenos = wMia;
      const carteras = { "Ahora": wMia, "Mismo riesgo, más rentab.": wMas, "Misma rentab., menos riesgo": wMenos };
      const evol = {}, caidas = {};
      for (const [k, w] of Object.entries(carteras)) { evol[k] = M.evolucion(rent, w); caidas[k] = M.peorCaida(evol[k]); }
      Object.assign(R, { total, wMia, rMia, vMia, wMas, wMenos, rMas: M.rentabilidadCartera(wMas, mu), vMenos: M.riesgoCartera(wMenos, cov), carteras, evol, caidas });
    }
    return R;
  }

  function estabilidad(R) {
    if (R._estab) return R._estab;
    const { tabla: toda } = D.tablaPrecios(R.cat, R.universo, null, R.sustitutos);
    const res = {};
    for (const anos of [3, 5, 7]) {
      const meses = anos * 12;
      if (toda.fechas.length >= meses + 1) {
        const trozo = { fechas: toda.fechas.slice(-(meses + 1)), columnas: toda.columnas, datos: toda.datos.slice(-(meses + 1)) };
        const { mu, cov } = M.estadisticas(M.rentabilidades(trozo));
        res[`ÚLTIMOS ${anos} AÑOS`] = { w: M.maximoSharpe(mu, cov, R.rf, R.maximo), desde: trozo.fechas[0], hasta: trozo.fechas[trozo.fechas.length - 1] };
      }
    }
    R._estab = res;
    return res;
  }

  // ------------------------------------------------------------ 01 Activos
  function vistaActivos(R) {
    const tb = R.tabla, ult = tb.datos[tb.datos.length - 1], pri = tb.datos[0];
    const crec = R.nombres.map((n, j) => ult[j] / pri[j] - 1);
    const iMejor = crec.indexOf(Math.max(...crec)), mejor = R.nombres[iMejor];
    const signo = crec[iMejor] >= 0 ? "+" : "−";
    let h = cajetin(1, "Activos", R);
    h += cifra("COTA A · EL QUE MÁS CRECIÓ EN EL PERIODO", `${signo}${Math.abs(crec[iMejor] * 100).toFixed(0)}`, "%",
      `100 € en ${esc(mejor)} al principio se habrían convertido en ${resalta(`${(100 * (1 + crec[iMejor])).toFixed(0)} €`)} en ${R.meses} meses.`);
    h += secundarias([["ACTIVOS", String(R.nombres.length), ""], ["DATOS", String(R.meses), " meses"], ["DESDE", mmaaaa(R.desde), ""]]);
    const colores = R.nombres.map((n) => (n === mejor ? C.lima : R.misActivos.includes(n) ? C.texto : C.azulMedio));
    h += figura("activos", "FIG. 1 — VALOR DE 100 INVERTIDOS AL PRINCIPIO DEL PERIODO", (ancho) => G.lineas({
      ancho, alto: ancho < 520 ? 360 : 440, fechas: tb.fechas, tituloY: "VALOR (BASE 100)",
      series: R.nombres.map((n, j) => ({ nombre: n, color: colores[j], grosor: n === mejor ? 2 : 1.4, valores: tb.datos.map((f) => f[j] / pri[j] * 100) }))
        .sort((a, b) => (a.color === C.lima) - (b.color === C.lima)),
      fmtY: (v) => G.miles(v), fmtGlobo: (v) => coma(v, 0),
    }));
    h += pie("Lima: el que más creció · Crema: los que tienes en Mi cartera · Azul: el resto. Todo está convertido a euros con el tipo de cambio de cada mes.");
    const cds = R.nombres.map((n) => M.peorCaida(D.columna(tb, n)));
    h += etiqueta("TABLA 1 — LOS ACTIVOS, TODOS MEDIDOS EN EUROS");
    h += tabla(["Moneda original", "Crecimiento en €", "Peor caída", "Datos propios desde"], R.nombres.map((n, j) => {
      const a = R.cat[n];
      const desde = a ? mmaaaa(a.serie.fechas[0]) : "—";
      return [n, [a ? a.moneda : "—", crec[j], cds[j].caida, desde + (R.sustitutos[n] ? ` (antes, ${R.sustitutos[n]})` : "")]];
    }), { formatos: [null, pct, pct, null], lima: [1] });
    h += aprende("Aprende — los datos", A.activos(tb));
    h += aprende("Aprende — el riesgo de divisa", A.divisa());
    return h;
  }

  // ------------------------------------------------------------ 02 Estadísticas
  function vistaEstadisticas(R) {
    const n = R.nombres, corr = R.corr;
    let grupo = n.filter((x) => R.misActivos.includes(x));
    const enCartera = grupo.length >= 2;
    if (!enCartera) grupo = n;
    let alta = [-2], baja = [2];
    for (let a = 0; a < grupo.length; a++) for (let b = a + 1; b < grupo.length; b++) {
      const c = corr[n.indexOf(grupo[a])][n.indexOf(grupo[b])];
      if (c > alta[0]) alta = [c, grupo[a], grupo[b]];
    }
    for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) if (corr[i][j] < baja[0]) baja = [corr[i][j], n[i], n[j]];
    const como = alta[0] >= 0.9 ? "casi igual" : alta[0] >= 0.7 ? "muy parecido" : "bastante distinto";
    let h = cajetin(2, "Estadísticas", R);
    h += cifra("COTA A · LA PAREJA QUE MÁS SE PARECE" + (enCartera ? " DE TU CARTERA" : ""), coma(alta[0], 2), "",
      `${esc(alta[1])} y ${esc(alta[2])} se mueven ${resalta(como)} (1 sería idénticos). Los más distintos entre sí son ${esc(baja[1])} y ${esc(baja[2])} (${coma(baja[0], 2)}).`);
    const iR = R.mu.indexOf(Math.max(...R.mu)), iV = R.vol.indexOf(Math.min(...R.vol));
    h += secundarias([[`RINDE MÁS · ${n[iR]}`, pctCifra(R.mu[iR]), " %"], [`OSCILA MENOS · ${n[iV]}`, pctCifra(R.vol[iV]), " %"]]);
    const cds = n.map((x) => M.peorCaida(D.columna(R.tabla, x)));
    const peorMes = n.map((_, j) => Math.min(...R.rent.datos.map((f) => f[j])));
    h += `<div class="dos"><div>`;
    h += etiqueta("TABLA 2 — CADA ACTIVO POR SEPARADO (EN EUROS)");
    h += tabla(["Rent. anual", "Oscila", "Peor mes", "Peor caída", "Recuperó en"],
      n.map((x, j) => [x, [R.mu[j], R.vol[j], peorMes[j], cds[j].caida, recuperacion(cds[j])]]), { formatos: [pct, pct, pct, pct, null], lima: [0] });
    h += pie("Peor caída: lo máximo que llegó a bajar desde un máximo anterior. Recuperó en: meses desde el punto más bajo hasta volver a ese máximo.");
    h += figura("riesgo", "FIG. 2 — RIESGO (X) / RENTABILIDAD (Y)", (ancho) => G.dispersion({
      ancho, x: R.vol, y: R.mu, nombres: n, tituloX: "RIESGO (OSCILACIÓN)", tituloY: "RENTABILIDAD MEDIA" }));
    h += `</div><div>`;
    h += figura("correl", "FIG. 3 — QUÉ ACTIVOS SE MUEVEN JUNTOS (CORRELACIÓN)", (ancho) => G.calor({ ancho, nombres: n, corr }));
    h += pie("Lima = se mueven juntos · Marino = sin relación · Crema = van al revés");
    h += `</div></div>`;
    h += aprende("Aprende — rentabilidad, volatilidad y correlación", A.estadisticas(n, R.mu, R.cov, corr));
    return h;
  }

  // ------------------------------------------------------------ 03 Frontera
  function famosasPosibles(R) {
    const out = {};
    for (const [nom, info] of Object.entries(FAMOSAS))
      if (Object.keys(info.pesos).every((t) => R.nombres.includes(t))) out[nom] = R.nombres.map((t) => info.pesos[t] || 0);
    return out;
  }
  function vistaFrontera(R) {
    const n = R.nombres, mu = R.mu, cov = R.cov;
    const famosas = famosasPosibles(R);
    const opciones = {};
    if (R.wMia) opciones["Mi cartera"] = R.wMia;
    opciones["Mejor rentabilidad por riesgo (máx. Sharpe)"] = R.wSharpe;
    opciones["Mínimo riesgo"] = R.wMin;
    Object.assign(opciones, famosas);
    opciones["Elegir un punto de la frontera"] = null;
    if (!(UI.eleccion3 in opciones)) UI.eleccion3 = Object.keys(opciones)[0];
    const eleccion = UI.eleccion3;
    if (UI.punto === null || UI.punto >= R.F.length) UI.punto = Math.floor(R.F.length / 2);
    const wSel = opciones[eleccion] || R.F[UI.punto];
    const rSel = M.rentabilidadCartera(wSel, mu), vSel = M.riesgoCartera(wSel, cov);
    const cSel = M.peorCaida(M.evolucion(R.rent, wSel));
    const quien = eleccion === "Mi cartera" ? "TU CARTERA" : eleccion.toUpperCase();

    let h = cajetin(3, "Frontera", R);
    h += cifra(`COTA A · ${quien} RINDIÓ AL AÑO`, pctCifra(rSel), "%",
      `Con una oscilación típica del ${resalta(`${coma(vSel * 100)} %`)} al año en estos ${R.meses} meses.`);
    h += `<div class="tres-dos"><div>`;
    const extras = [{ v: vSel, r: rSel }];
    let mia = null, posible = null;
    if (R.wMia) {
      mia = { v: R.vMia, r: R.rMia, texto: `A · TÚ ${coma(R.rMia * 100)} %` };
      posible = { v: M.riesgoCartera(R.wMas, cov), r: R.rMas, texto: `B · POSIBLE ${coma(R.rMas * 100)} % · Δ +${coma((R.rMas - R.rMia) * 100)}` };
      extras.push({ v: mia.v, r: mia.r, nombre: "Tu cartera" }, { v: posible.v, r: posible.r, nombre: "Posible con tu riesgo" });
    }
    const fam = Object.entries(famosas).map(([nombre, w]) => ({ nombre, v: M.riesgoCartera(w, cov), r: M.rentabilidadCartera(w, mu) }));
    const leyenda = `<div class="leyenda"><span><svg width="12" height="12"><rect x="3" y="3" width="4" height="4" fill="${C.secundario}" opacity=".6"/></svg>Carteras al azar</span>` +
      `<span><svg width="18" height="10"><line x1="0" y1="5" x2="18" y2="5" stroke="${C.lima}" stroke-width="2"/></svg>Frontera eficiente</span>` +
      `<span><svg width="12" height="12"><rect x="2" y="2" width="8" height="8" fill="none" stroke="${C.texto}" stroke-width="1.5"/></svg>Activos sueltos</span>` +
      (fam.length ? `<span><svg width="12" height="12"><path d="M2,2L10,10M2,10L10,2" stroke="${C.texto}" stroke-width="1.5"/></svg>Carteras famosas</span>` : "") +
      `<span><svg width="16" height="16"><circle cx="8" cy="8" r="6" fill="none" stroke="${C.lima}" stroke-width="2"/></svg>Seleccionada</span></div>`;
    h += figura("frontera", "FIG. 4 — RIESGO (X) / RENTABILIDAD (Y) · FRONTERA EFICIENTE" + R.notaTope, (ancho) => G.frontera({
      ancho, nube: R.nube, vF: R.medF.riesgo, rF: R.medF.rent, vol: R.vol, mu, nombres: n, famosas: fam,
      seleccionada: { v: vSel, r: rSel }, mia, posible, extras }), leyenda);
    if (!fam.length) h += pie("Para ver las carteras de inversores famosos, pulsa «Usar activos de las carteras famosas» en Ajustes.");
    h += `</div><div>`;
    h += etiqueta("CARTERA A EXAMINAR");
    h += `<div class="opciones anim d2">` + Object.keys(opciones).map((k) =>
      `<button class="opcion" data-opcion="${esc(k)}" aria-pressed="${k === eleccion}">${esc(k)}</button>`).join("") + `</div>`;
    if (opciones[eleccion] === null)
      h += `<div class="bloque-deslizador">${etiqueta("DESLIZA POR LA FRONTERA: DE MENOS A MÁS RIESGO")}<input type="range" class="deslizador" min="0" max="${R.F.length - 1}" value="${UI.punto}"></div>`;
    h += secundarias([["OSCILA", pctCifra(vSel), " %"], ["PEOR CAÍDA", "−" + pctCifra(-cSel.caida), " %"], ["RENT. / RIESGO", coma(M.sharpe(wSel, mu, cov, R.rf), 2), ""]]);
    h += piezas(n, wSel, "TABLA DE PIEZAS · " + eleccion.toUpperCase());
    if (eleccion in famosas) {
      const vF = R.medF.riesgo, rF = R.medF.rent;
      let rFront = null;
      if (vSel >= Math.min(...vF) && vSel <= Math.max(...vF))
        for (let i = 1; i < vF.length; i++) if (vSel <= vF[i]) { rFront = rF[i - 1] + (rF[i] - rF[i - 1]) * (vSel - vF[i - 1]) / ((vF[i] - vF[i - 1]) || 1); break; }
      h += `<div class="texto-famosa">${A.html(A.famosa(eleccion, FAMOSAS[eleccion].nota, rSel, vSel, rFront))}</div>`;
    }
    h += `</div></div>`;

    // Estabilidad
    const est = estabilidad(R), claves = Object.keys(est);
    if (claves.length >= 2) {
      h += etiqueta("TABLA DE ESTABILIDAD — LA CARTERA DE MÁX. SHARPE CALCULADA CON DISTINTOS PERIODOS" + R.notaTope);
      const usados = n.map((_, i) => i).filter((i) => claves.some((k) => est[k].w[i] > 0.005));
      const media = (i) => claves.reduce((s, k) => s + est[k].w[i], 0) / claves.length;
      const orden = usados.sort((a, b) => media(b) - media(a)).map((i) => n[i]);
      const col = coloresDe(orden);
      let baile = 0, quienB = orden[0];
      for (const t of orden) {
        const i = n.indexOf(t), vals = claves.map((k) => est[k].w[i]);
        const d = Math.max(...vals) - Math.min(...vals);
        if (d > baile) { baile = d; quienB = t; }
      }
      h += `<div class="tres-dos"><div>`;
      for (const k of claves) h += piezas(n, est[k].w, `${k} · ${mmaaaa(est[k].desde)}–${mmaaaa(est[k].hasta)}`, col, false);
      h += `</div><div>`;
      h += tabla(claves, orden.map((t) => [t, claves.map((k) => est[k].w[n.indexOf(t)])]), { formatos: claves.map(() => pct), marcas: col });
      h += `</div></div>`;
      const iq = n.indexOf(quienB), vq = claves.map((k) => est[k].w[iq]);
      const frase = baile > 0.25
        ? `Los pesos cambian mucho según el periodo (${quienB} va de ${coma(Math.min(...vq) * 100, 0)} % a ${coma(Math.max(...vq) * 100, 0)} %): tómalo como orientación, no como receta.`
        : "Los pesos se parecen bastante en los distintos periodos: el resultado es algo más fiable, aunque sigue siendo el pasado.";
      h += resumen([[baile > 0.25, frase]]);
    } else {
      h += pie("Para ver si la mejor cartera cambia según el periodo hacen falta al menos 5 años de historial común. Puedes alargarlo con «Usar antes los datos de» en Mi cartera.");
    }
    h += aprende("Aprende — por qué se pone un máximo por activo", A.limite(R.tope));
    h += aprende("Aprende — la frontera eficiente", A.frontera(mu, cov, n, R.wMin, R.wSharpe, R.rf));
    return h;
  }

  // ------------------------------------------------------------ 04 Mi cartera
  function editorCartera() {
    const filas = E.cartera.length ? E.cartera : [{ activo: "", importe: "", antes: "" }];
    const opciones = Object.keys(catalogoCompleto()).filter((t) => !t.endsWith("=X")).sort();
    let h = etiqueta("TUS PIEZAS — CADA ACTIVO (TICKER DE YAHOO FINANZAS) Y CUÁNTO DINERO TIENES. SE GUARDA SOLO EN ESTE APARATO.");
    h += `<datalist id="lista-tickers">${opciones.map((t) => `<option value="${esc(t)}">`).join("")}</datalist>`;
    h += `<table class="editor"><thead><tr><th>Activo</th><th>Importe (€)</th><th class="col-antes">Usar antes los datos de (opcional)</th><th></th></tr></thead><tbody>`;
    filas.forEach((f, i) => {
      h += `<tr data-i="${i}"><td><input class="campo" data-c="activo" list="lista-tickers" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="VWCE.DE" value="${esc(f.activo || "")}"></td>
        <td><input class="campo num" data-c="importe" inputmode="decimal" placeholder="Importe (€)" value="${f.importe === "" || f.importe === undefined ? "" : esc(String(f.importe).replace(".", ","))}"></td>
        <td class="col-antes"><input class="campo" data-c="antes" list="lista-tickers" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Usar antes los datos de… (opcional)" value="${esc(f.antes || "")}"></td>
        <td><button class="quitar" data-quitar="${i}" aria-label="Quitar">×</button></td></tr>`;
    });
    h += `</tbody></table><div class="fila" style="max-width:420px;margin-bottom:26px"><button class="boton fino" id="anadir-fila">Añadir activo</button></div>`;
    return h;
  }

  function vistaCarteraArriba(R) {
    if (!R.wMia) return cifra("COTA A · TU CARTERA RINDIÓ AL AÑO", "—", "", "Escribe abajo tus activos y cuánto tienes en cada uno.");
    let frase;
    if (R.rMas - R.rMia > 0.0005) frase = `Con el mismo riesgo, otra mezcla de estos activos habría llegado al ${resalta(`${coma(R.rMas * 100)} %`)} al año.`;
    else if (R.tope < 0.999) frase = `Con el máximo del ${(R.tope * 100).toFixed(0)} % por activo, ${resalta("ninguna mezcla rendía más")} con tu mismo riesgo.`;
    else frase = `Con estos datos tu cartera está prácticamente sobre la frontera: ${resalta("no había una mezcla claramente mejor")}.`;
    return cifra("COTA A · TU CARTERA RINDIÓ AL AÑO", pctCifra(R.rMia), "%", frase) +
      secundarias([["TOTAL", euros(R.total), ""], ["OSCILA", pctCifra(R.vMia), " %"], ["PEOR CAÍDA", "−" + pctCifra(-R.caidas["Ahora"].caida), " %"],
        ["RENT. / RIESGO", coma(M.sharpe(R.wMia, R.mu, R.cov, R.rf), 2), ""], ["DATOS", String(R.meses), " meses"]]) +
      piezas(R.nombres, R.wMia, "TABLA DE PIEZAS · TU REPARTO AHORA");
  }

  function vistaCarteraAbajo(R) {
    if (!R.cartera.length) return `<div class="aviso">Añade al menos un activo con su importe para ver dónde está tu cartera.</div>`;
    if (R.faltan.length) {
      const fuera = R.faltan.filter((t) => !R.cat[t]);
      let t = `<div class="aviso">No tengo los precios de <b>${esc(R.faltan.join(", "))}</b>, así que no puedo medir tu cartera.`;
      if (fuera.length) t += ` ${fuera.length > 1 ? "No están" : "No está"} en la lista de precios: arriba tienes cómo añadir${fuera.length > 1 ? "los" : "lo"}.`;
      else t += " Revisa los errores de arriba (por ejemplo, un sustituto que no existe).";
      return t + `</div>`;
    }
    const n = R.nombres, mu = R.mu, cov = R.cov;
    let h = "";
    const filas = Object.entries(R.carteras).map(([k, w]) => [k, [M.rentabilidadCartera(w, mu), M.riesgoCartera(w, cov), M.sharpe(w, mu, cov, R.rf), R.caidas[k].caida]]);
    h += etiqueta("TABLA 2 — TU CARTERA Y DOS ALTERNATIVAS (DATOS DEL PASADO) · ELIGE UNA PARA VER SU REPARTO");
    h += `<div class="segmento grande mezclas" style="max-width:720px;margin-bottom:10px">` + Object.keys(R.carteras).map((k) =>
      `<button data-mezcla="${esc(k)}" aria-pressed="${k === UI.mezcla}">${esc(k)}</button>`).join("") + `</div>`;
    h += `<div style="max-width:760px">` + tabla(["Rentab.", "Oscila", "Rent./riesgo", "Peor caída"], filas,
      { formatos: [pct, pct, (x) => coma(x, 2), pct], lima: [0], marcada: UI.mezcla, pulsable: true }) + `</div>`;

    const el = UI.mezcla, wEl = R.carteras[el];
    h += etiqueta(`TABLA 3 — REPARTO DE: ${el.toUpperCase()}`);
    const orden = n.slice().sort((a, b) => Math.max(R.wMia[n.indexOf(b)], wEl[n.indexOf(b)]) - Math.max(R.wMia[n.indexOf(a)], wEl[n.indexOf(a)]));
    const col = coloresDe(orden);
    h += `<div class="tres-dos"><div>` + piezas(n, R.wMia, "AHORA", col, false);
    if (el === "Ahora") {
      h += `</div><div>` + tabla(["Ahora"], orden.filter((t) => R.wMia[n.indexOf(t)] > 0.005).map((t) => [t, [R.wMia[n.indexOf(t)]]]), { formatos: [pct], marcas: col });
    } else {
      h += piezas(n, wEl, el.toUpperCase(), col, false) + `</div><div>`;
      const fEur = (x) => (Math.abs(x) >= 0.5 ? (x > 0 ? "+" : "−") + G.miles(Math.abs(x)) + " €" : "0 €");
      h += tabla(["Ahora", "Elegida", "Diferencia"], orden.filter((t) => Math.max(R.wMia[n.indexOf(t)], wEl[n.indexOf(t)]) > 0.005)
        .map((t) => { const i = n.indexOf(t); return [t, [R.wMia[i], wEl[i], (wEl[i] - R.wMia[i]) * R.total]]; }),
      { formatos: [pct, pct, fEur], marcas: col, claseCelda: (j, v) => (j === 2 ? (v >= 0.5 ? "lima" : "") : "") });
    }
    h += `</div></div>`;
    h += nota("Reparto que habría funcionado mejor en el pasado. No es una recomendación.");
    h += etiqueta("NOTA FISCAL (ESPAÑA)");
    h += nota("Pasar dinero de un ETF a otro supone vender: si hay ganancias, tributan en la declaración de la renta. Los ETFs no tienen el traspaso sin impuestos de los fondos de inversión. Las comisiones del bróker también cuentan: pueden comerse la mejora.");

    // FIG. 5
    const nom = { "Ahora": "AHORA", "Mismo riesgo, más rentab.": "MÁS RENTAB.", "Misma rentab., menos riesgo": "MENOS RIESGO" };
    const colC = { "Ahora": C.texto, "Mismo riesgo, más rentab.": C.lima, "Misma rentab., menos riesgo": C.azulMedio };
    const ks = Object.keys(R.evol).reverse();   // «Ahora» se dibuja encima
    h += figura("evolucion", "FIG. 5 — CÓMO HABRÍAN EVOLUCIONADO 10.000 € (ARRIBA) Y SUS CAÍDAS DESDE EL MÁXIMO (ABAJO)", (ancho) => {
      const fechas = R.evol["Ahora"].fechas;
      const finalTxt = (k) => `${nom[k]} ${euros(R.evol[k].valores[R.evol[k].valores.length - 1])}`;
      const estrecho = ancho < 560;
      const margenDer = estrecho ? 14 : Math.min(220, Math.max(...ks.map((k) => finalTxt(k).length)) * 6.6 + 30);
      const arriba = G.lineas({ ancho, alto: ancho < 520 ? 300 : 380, fechas, sinEjeX: false, tituloY: "VALOR (€)", cajas: true,
        etiquetas: !estrecho,
        series: ks.map((k) => ({ nombre: nom[k], color: colC[k], grosor: k === "Ahora" ? 2.4 : 2, valores: R.evol[k].valores })),
        etiquetaFinal: (s) => `${s.nombre} ${euros(s.valores[s.valores.length - 1])}`,
        fmtY: (v) => G.miles(v), fmtGlobo: (v) => euros(v), margenIzq: 60, margenDer });
      const abajo = G.lineas({ ancho, alto: ancho < 520 ? 150 : 170, fechas, tituloY: "CAÍDA", etiquetas: false, lineaCero: false,
        series: ks.map((k) => { const c = M.caidas(R.evol[k]); return { nombre: nom[k], color: colC[k], grosor: 1.2, valores: c, relleno: k === "Ahora" }; }),
        fmtY: (v) => coma(v * 100, 0) + " %", fmtGlobo: (v) => coma(v * 100) + " %", margenIzq: 60, margenDer,
        rangoY: [Math.min(...ks.flatMap((k) => M.caidas(R.evol[k]))) * 1.08, 0.02] });
      // Las dos partes en un solo gráfico, una encima de otra, con el mismo eje de fechas
      const a = arriba.svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
      const b = abajo.svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
      const altoA = ancho < 520 ? 300 : 380, altoB = ancho < 520 ? 150 : 170;
      return {
        svg: `<svg viewBox="0 0 ${ancho} ${altoA + altoB}" width="${ancho}" height="${altoA + altoB}" xmlns="http://www.w3.org/2000/svg">${a}<g transform="translate(0,${altoA})">${b}</g></svg>`,
        puntos: arriba.puntos.map((p, i) => ({ px: p.px, py: p.py, html: p.html + "<br>" + abajo.puntos[i].html.split("<br>").slice(1).map((x) => x.replace(/<\/span> /, "</span> caída ")).join("<br>") })),
        modo: "x",
      };
    }, `<div class="leyenda solo-movil">` + Object.keys(R.evol).map((k) => `<span><svg width="18" height="10"><line x1="0" y1="5" x2="18" y2="5" stroke="${colC[k]}" stroke-width="2"/></svg>${nom[k]} ${euros(R.evol[k].valores[R.evol[k].valores.length - 1])}</span>`).join("") + `</div>`);
    h += pie("Rebalanceo mensual: cada mes se vuelve al reparto elegido. Son 10.000 € de ejemplo, no tu importe real.");

    // Diagnóstico
    const primeras = Object.assign({}, R.primeras);
    const obs = DG.diagnosticar(R.wMia, n, mu, cov, R.corr, primeras, R.rent.fechas.length, R.hasta,
      { r: R.rMia, v: R.vMia, r_mas: R.rMas, v_menos: R.vMenos }, R.caidas["Ahora"]);
    h += etiqueta("DIAGNÓSTICO — SACADO DE LOS DATOS DEL PASADO · SON OBSERVACIONES, NO ÓRDENES");
    h += resumen(DG.resumenSimple(obs).map(([ic, f]) => [ic === DG.AVISO, f]));
    h += plegable("Ver los detalles y los números", obs.map((o, i) =>
      `<p class="obs-titulo">${String(i + 1).padStart(2, "0")} · ${esc(o.titulo)}</p>${A.html(o.texto)}`).join("<hr>"));
    const contrib = DG.contribucionRiesgo(R.wMia, cov), k = contrib.indexOf(Math.max(...contrib));
    const mover = (w) => w.reduce((s, x, i) => s + Math.max(0, x - R.wMia[i]), 0) * R.total;
    h += aprende("Aprende — contribución al riesgo y ratio de diversificación", A.diagnostico(n[k], R.wMia[k], contrib[k], M.punto(R.wMia, R.vol), R.vMia));
    h += aprende("Aprende — tu cartera frente a la frontera", A.miCartera(R.total, R.rMia, R.vMia, R.rMas, R.vMenos, mover(R.wMas), mover(R.wMenos), R.rent.fechas.length));
    h += aprende("Aprende — las caídas y el camino", A.caidas(R.caidas["Ahora"], R.vMia));
    h += aprende("Aprende — alargar el historial con otro fondo", A.sustitutos(R.sustitutos));
    return h;
  }

  // ------------------------------------------------------------ añadir activos a la lista (GitHub)
  function botonAnadir(tickers) {
    const t = tickers.join(", ");
    return `Para añadir${tickers.length > 1 ? "los" : "lo"}: pulsa <a href="${ACCION}" target="_blank" rel="noopener" data-copiar="${esc(t)}">Añadir en GitHub</a>, luego «Run workflow», escribe <b>${esc(t)}</b> (ya va copiado) y pulsa el botón verde. En unos 2 minutos, vuelve aquí y recarga.`;
  }

  // ------------------------------------------------------------ Ajustes (barra lateral)
  function vistaAjustes(R) {
    const lista = INFO ? (INFO.lista || []) : [];
    const csv = Object.keys(E.csv || {});
    const todos = [...new Set(lista.concat(csv).concat(E.tickers))];
    let h = `<div class="tirador"></div><div class="logo"><img src="iconos/icono-192.png" alt=""><span>MARCOWITZ</span></div>`;
    h += `<p class="intro">Compara carteras con datos del pasado. No predice el futuro.</p>`;
    h += `<div class="bloque">${etiqueta("ACTIVOS A COMPARAR")}<div class="chips">` + todos.map((t) => {
      const disponible = !!(CATALOGO[t] || (E.csv || {})[t]);
      const nombre = CATALOGO[t] ? CATALOGO[t].nombre : (E.csv || {})[t] ? "CSV importado" : "Sin precios todavía";
      return `<button class="chip" data-ticker="${esc(t)}" aria-pressed="${E.tickers.includes(t)}" title="${esc(nombre)}"${disponible ? "" : ' style="opacity:.55"'}>${esc(t)}</button>`;
    }).join("") + `</div>`;
    if (R && R.extra.length) h += `<p class="ayuda">Incluidos automáticamente desde Mi cartera: ${esc(R.extra.join(", "))}</p>`;
    h += `<div class="fila" style="margin-top:10px"><input class="campo" id="nuevo-ticker" placeholder="Otro ticker (ej. IWDA.AS)" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="boton" id="anadir-ticker">Añadir</button></div>`;
    h += `<p class="mensaje" id="msg-ticker"></p>`;
    h += `<button class="boton fino ancho" id="famosas" style="margin-top:6px">Usar activos de las carteras famosas</button></div>`;
    h += `<div class="bloque">${etiqueta("PERIODO")}<div class="segmento" id="periodo">` + [[5, "5 años"], [10, "10 años"], [20, "20 años"], [0, "Todo"]].map(([v, t]) =>
      `<button data-v="${v}" aria-pressed="${(E.periodo || 0) === v}">${t}</button>`).join("") + `</div></div>`;
    h += `<div class="bloque">${etiqueta("TIPO SIN RIESGO (% ANUAL)")}<input class="campo" id="rf" type="number" min="0" max="10" step="0.25" inputmode="decimal" value="${E.rf}">
      <p class="ayuda">Lo que ganarías sin arriesgar (letras del Tesoro, cuenta remunerada). Solo se usa para el ratio de Sharpe.</p></div>`;
    h += `<div class="bloque">${etiqueta("MÁXIMO POR ACTIVO")}<div class="segmento" id="maximo">` + [25, 40, 60, 100].map((v) =>
      `<button data-v="${v}" aria-pressed="${E.maximo === v}">${v} %</button>`).join("") + `</div>
      <p class="ayuda">Ninguna cartera optimizada pondrá más de este porcentaje en un solo activo, para que el optimizador no lo apueste todo a lo que mejor fue en el pasado.</p></div>`;
    const nombresListas = Object.keys(E.listas || {});
    h += `<details class="plegable"><summary>Listas guardadas</summary><div class="dentro">`;
    if (nombresListas.length) h += `<select class="campo" id="lista-elegida">${nombresListas.map((x) => `<option>${esc(x)}</option>`).join("")}</select>
      <div class="fila" style="margin:8px 0 14px"><button class="boton" id="cargar-lista">Cargar</button><button class="boton fino" id="borrar-lista">Borrar</button></div>`;
    h += `<div class="fila"><input class="campo" id="nombre-lista" placeholder="Guardar la lista actual como…"><button class="boton" id="guardar-lista">Guardar</button></div><p class="mensaje" id="msg-lista"></p></div></details>`;
    h += `<details class="plegable"><summary>Importar CSV (plan B)</summary><div class="dentro">
      <p class="ayuda" style="margin-top:0">Para un activo que no esté en la lista: un CSV con columnas de fecha y precio. Se toma como precio en euros y se guarda solo en este aparato.</p>
      <input class="campo" id="nombre-csv" placeholder="Nombre del activo" autocapitalize="characters" style="margin:8px 0">
      <input type="file" id="archivo-csv" accept=".csv,text/csv" hidden><button class="boton ancho" id="elegir-csv">Elegir CSV e importar</button>
      ${csv.length ? `<p class="ayuda">Importados: ${csv.map((c) => `${esc(c)} <a href="#" data-borrar-csv="${esc(c)}">quitar</a>`).join(" · ")}</p>` : ""}
      <p class="mensaje" id="msg-csv"></p></div></details>`;
    h += `<details class="plegable"><summary>Copia (Mac ↔ iPhone)</summary><div class="dentro">
      <p class="ayuda" style="margin-top:0">Tu cartera, tus listas y tus ajustes se guardan solo en este aparato. Para pasarlos al otro, comparte una copia (AirDrop) y ábrela allí con «Cargar copia».</p>
      <div class="fila" style="margin-top:10px"><button class="boton" id="compartir">Compartir</button><button class="boton fino" id="cargar-copia">Cargar copia</button></div>
      <input type="file" id="archivo-copia" accept=".json,application/json" hidden><p class="mensaje" id="msg-copia"></p></div></details>`;
    h += `<p class="ayuda" style="margin-top:18px;font-family:var(--mono);font-size:11px;text-transform:uppercase;letter-spacing:.05em">` +
      (INFO ? `Precios del ${new Date(INFO.actualizado).toLocaleDateString("es-ES")} · ${Object.keys(CATALOGO).filter((t) => !t.endsWith("=X")).length} activos` : "Sin precios todavía") +
      ` · <a href="${REPO}/blob/main/tickers.txt" target="_blank" rel="noopener">ver la lista</a></p>`;
    h += `<button class="boton ancho cerrar-hoja" id="cerrar-ajustes" style="margin-top:12px">Listo</button>`;
    return h;
  }

  // ------------------------------------------------------------ pintar
  const VISTAS = { 1: vistaActivos, 2: vistaEstadisticas, 3: vistaFrontera };
  let R = null;

  function avisosErrores(R) {
    const fuera = Object.entries(R.errores).filter(([, m]) => m === "no está en la lista de precios").map(([t]) => t);
    let h = Object.entries(R.errores).filter(([, m]) => m !== "no está en la lista de precios")
      .map(([t, m]) => `<div class="aviso"><b>${esc(t)}</b>: ${esc(m)}</div>`).join("");
    if (fuera.length) h += `<div class="aviso lima"><b>${esc(fuera.join(", "))}</b> ${fuera.length > 1 ? "no están" : "no está"} en la lista de precios. ${botonAnadir(fuera)}</div>`;
    return h;
  }

  function pintar(animar = true) {
    const P = $("#contenido");
    P.classList.toggle("sin-anim", !animar);
    FIGURAS = {};
    if (!INFO && !Object.keys(E.csv || {}).length) { P.innerHTML = `<p class="carga">Cargando precios…</p>`; return; }
    R = calcular();
    ponerAjustes(R);
    let h = avisosErrores(R);
    if (R.insuficiente) {
      h = cajetin(UI.pestana, ["", "Activos", "Estadísticas", "Frontera", "Mi cartera"][UI.pestana], null) + h +
        `<div class="aviso">Necesito al menos 2 activos con más de un año de historial en común para comparar. Elige activos en Ajustes.</div>`;
      if (UI.pestana === 4) h += editorCartera();
      P.innerHTML = h;
      return;
    }
    if (UI.pestana === 4) {
      h = cajetin(4, "Mi cartera", R) + h + `<div id="cartera-arriba">${vistaCarteraArriba(R)}</div>${editorCartera()}<div id="cartera-abajo">${vistaCarteraAbajo(R)}</div>`;
    } else h += VISTAS[UI.pestana](R);
    P.innerHTML = h;
    dibujarFiguras(P);
  }

  /** Repinta Ajustes sin cerrar los plegables abiertos ni perder la posición. */
  function ponerAjustes(R) {
    const el = $("#ajustes");
    const abiertos = [...el.querySelectorAll("details[open] summary")].map((x) => x.textContent);
    const y = el.scrollTop;
    el.innerHTML = vistaAjustes(R);
    el.querySelectorAll("details summary").forEach((x) => { if (abiertos.includes(x.textContent)) x.parentElement.open = true; });
    el.scrollTop = y;
  }

  /** Tras cambiar la cartera: repinta los resultados sin tocar el editor (no se pierde el foco). */
  function repintarCartera() {
    FIGURAS = {};
    R = calcular();
    const arriba = $("#cartera-arriba"), abajo = $("#cartera-abajo");
    if (!arriba || R.insuficiente) { pintar(false); return; }
    $("#contenido").classList.add("sin-anim");
    arriba.innerHTML = vistaCarteraArriba(R);
    abajo.innerHTML = vistaCarteraAbajo(R);
    ponerAjustes(R);
    dibujarFiguras(abajo);
  }

  function irA(n) {
    UI.pestana = n;
    document.querySelectorAll(".pestana[data-p]").forEach((b) => b.setAttribute("aria-selected", String(Number(b.dataset.p) === n)));
    pintar(true);
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  const recalcular = () => { pintar(false); };
  function mensaje(id, texto, error = false) { const el = $("#" + id); if (el) { el.textContent = texto; el.classList.toggle("error", error); } }

  // ------------------------------------------------------------ eventos
  function leerEditor() {
    const filas = [...document.querySelectorAll(".editor tbody tr")].map((tr) => {
      const v = (c) => tr.querySelector(`[data-c="${c}"]`).value.trim();
      const imp = v("importe").replace(/\s|€/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
      return { activo: v("activo").toUpperCase(), importe: imp === "" ? "" : Number(imp), antes: v("antes").toUpperCase() };
    });
    return filas;
  }
  function guardarEditor(repintarEditor = false) {
    const filas = leerEditor();
    E.cartera = filas.filter((f) => f.activo || f.importe !== "");
    guardar();
    if (repintarEditor) pintar(false); else repintarCartera();
  }

  function compartir() {
    const texto = D.copia(E), nombre = `marcowitz-copia-${new Date().toISOString().slice(0, 10)}.json`;
    const archivo = new File([texto], nombre, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      navigator.share({ files: [archivo], title: "Copia de Marcowitz" }).catch(() => {});
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(archivo); a.download = nombre; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      mensaje("msg-copia", "Copia descargada.");
    }
  }

  function abrirAjustes(si) {
    $("#ajustes").classList.toggle("abierta", si);
    $("#velo").classList.toggle("ver", si);
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("button, a, tr.pulsable");
    if (!t) return;
    if (t.id === "boton-ajustes") return abrirAjustes(true);
    if (t.matches(".pestana")) return irA(Number(t.dataset.p));
    if (t.id === "cerrar-ajustes") return abrirAjustes(false);
    if (t.matches("[data-copiar]")) { try { navigator.clipboard.writeText(t.dataset.copiar); } catch (_) { /* sin portapapeles */ } return; }
    if (t.matches(".chip[data-ticker]")) {
      const k = t.dataset.ticker;
      E.tickers = E.tickers.includes(k) ? E.tickers.filter((x) => x !== k) : E.tickers.concat([k]);
      guardar(); return recalcular();
    }
    if (t.id === "anadir-ticker") {
      const k = $("#nuevo-ticker").value.trim().toUpperCase();
      if (!k) return;
      if (CATALOGO[k] || (E.csv || {})[k]) {
        if (!E.tickers.includes(k)) E.tickers.push(k);
        guardar(); recalcular(); return mensaje("msg-ticker", `${k} añadido.`);
      }
      const el = $("#msg-ticker");
      el.classList.add("error");
      el.innerHTML = `${esc(k)} no está en la lista de precios. ${botonAnadir([k])}`;
      if (!E.tickers.includes(k)) { E.tickers.push(k); guardar(); }
      return;
    }
    if (t.id === "famosas") { E.tickers = UNIVERSO_CLASICO.slice(); guardar(); return recalcular(); }
    if (t.closest("#periodo")) { E.periodo = Number(t.dataset.v) || 0; guardar(); return recalcular(); }
    if (t.closest("#maximo")) { E.maximo = Number(t.dataset.v); guardar(); return recalcular(); }
    if (t.id === "guardar-lista") {
      const n = $("#nombre-lista").value.trim();
      if (!n) return mensaje("msg-lista", "Escribe un nombre.", true);
      E.listas = Object.assign({}, E.listas, { [n]: E.tickers.slice() }); guardar(); recalcular();
      return;
    }
    if (t.id === "cargar-lista") { const n = $("#lista-elegida").value; E.tickers = E.listas[n].slice(); guardar(); return recalcular(); }
    if (t.id === "borrar-lista") { const n = $("#lista-elegida").value; delete E.listas[n]; guardar(); return recalcular(); }
    if (t.id === "elegir-csv") {
      if (!$("#nombre-csv").value.trim()) return mensaje("msg-csv", "Primero escribe el nombre del activo.", true);
      return $("#archivo-csv").click();
    }
    if (t.matches("[data-borrar-csv]")) { ev.preventDefault(); delete E.csv[t.dataset.borrarCsv]; guardar(); return recalcular(); }
    if (t.id === "compartir") return compartir();
    if (t.id === "cargar-copia") return $("#archivo-copia").click();
    if (t.id === "anadir-fila") { E.cartera = leerEditor().concat([{ activo: "", importe: "", antes: "" }]); return pintar(false); }
    if (t.matches("[data-quitar]")) {
      const filas = leerEditor(); filas.splice(Number(t.dataset.quitar), 1);
      E.cartera = filas.filter((f) => f.activo || f.importe !== ""); guardar(); return pintar(false);
    }
    if (t.matches("[data-opcion]")) { UI.eleccion3 = t.dataset.opcion; return pintar(false); }
    if (t.matches("[data-mezcla]") || (t.matches("tr.pulsable") && R && R.carteras && t.dataset.fila in R.carteras)) {
      UI.mezcla = t.dataset.mezcla || t.dataset.fila; return repintarCartera();
    }
  });

  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "rf") { const v = Number(String(t.value).replace(",", ".")); if (Number.isFinite(v)) { E.rf = Math.min(10, Math.max(0, v)); guardar(); recalcular(); } return; }
    if (t.closest(".editor")) {
      const cambiaActivo = t.dataset.c !== "importe";
      return guardarEditor(cambiaActivo && false);
    }
    if (t.id === "archivo-csv" && t.files[0]) {
      const nombre = $("#nombre-csv").value.trim().toUpperCase();
      t.files[0].text().then((txt) => {
        try {
          E.csv = Object.assign({}, E.csv, { [nombre]: D.importarCsv(txt) });
          if (!E.tickers.includes(nombre)) E.tickers.push(nombre);
          guardar(); recalcular(); mensaje("msg-csv", "Importado.");
        } catch (e) { mensaje("msg-csv", e.message, true); }
      });
      t.value = "";
      return;
    }
    if (t.id === "archivo-copia" && t.files[0]) {
      t.files[0].text().then((txt) => {
        try {
          const nuevo = D.leerCopia(txt);
          Object.keys(E).forEach((k) => delete E[k]); Object.assign(E, nuevo);
          guardar(); recalcular(); mensaje("msg-copia", "Copia cargada.");
        } catch (e) { mensaje("msg-copia", e.message || "No he podido leer ese archivo.", true); }
      });
      t.value = "";
    }
  });
  document.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.matches(".deslizador")) {
      UI.punto = Number(t.value);
      clearTimeout(t._espera);
      t._espera = setTimeout(() => { const y = window.scrollY; pintar(false); window.scrollTo(0, y); const d = $(".deslizador"); if (d) d.focus(); }, 60);
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "nuevo-ticker") $("#anadir-ticker").click();
    if (ev.key === "Enter" && ev.target.closest && ev.target.closest(".editor")) ev.target.blur();
    if (ev.key === "Escape") abrirAjustes(false);
  });
  $("#velo").addEventListener("click", () => abrirAjustes(false));
  let anchoPrevio = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(window._redim);
    window._redim = setTimeout(() => {
      if (Math.abs(window.innerWidth - anchoPrevio) < 20) return;
      anchoPrevio = window.innerWidth;
      $("#contenido").classList.add("sin-anim");
      dibujarFiguras($("#contenido"));
    }, 150);
  });

  // ------------------------------------------------------------ arranque
  async function cargarPrecios() {
    try {
      const r = await fetch("precios.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      INFO = await r.json();
      CATALOGO = D.leerPrecios(INFO);
    } catch (e) {
      INFO = null; CATALOGO = {};
      $("#contenido").innerHTML = `<div class="aviso">No he podido cargar los precios (${esc(e.message)}). Si es la primera vez que abres la app, necesita conexión una vez.</div>`;
      return false;
    }
    return true;
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  cargarPrecios().then((ok) => { if (ok || Object.keys(E.csv || {}).length) pintar(true); else $("#ajustes").innerHTML = vistaAjustes(null); });
})();
