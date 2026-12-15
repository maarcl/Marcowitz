/*
 * Datos de Marcowitz (versión web).
 *
 * - Los precios vienen de precios.json, que GitHub descarga cada mañana para los
 *   activos de tickers.txt (el navegador no puede pedírselos a Yahoo directamente).
 * - Un CSV importado se guarda en este aparato y se toma como precios en euros.
 * - Tu cartera, tus listas y tus ajustes se guardan SOLO en este aparato
 *   (localStorage). Nunca salen de aquí salvo que tú compartas una copia.
 *
 * Una "serie" es {fechas: ["2020-01-31", ...], valores: [...]}: último precio de cada mes.
 */
(function (raiz) {
  "use strict";
  const CLAVE = "marcowitz.v1";
  const SUFIJOS_EUR = [".DE", ".MI", ".PA", ".AS", ".MC", ".BR", ".VI", ".LS", ".HE", ".IR", ".F", ".SG"];

  // ------------------------------------------------------------------ fechas
  /** "2020-02" -> "2020-02-29" (último día del mes). */
  function finDeMes(mes) {
    const [a, m] = mes.split("-").map(Number);
    return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  }
  const mesDe = (fecha) => fecha.slice(0, 7);
  /** "2020-02-29" -> "02/2020" */
  const mmaaaa = (fecha) => `${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;
  /** Resta años a una fecha de fin de mes (como pd.DateOffset(years=...)). */
  function restarAnos(fecha, anos) {
    const [a, m] = fecha.split("-").map(Number);
    const d = Number(fecha.slice(8, 10));
    const ultimo = new Date(Date.UTC(a - anos, m, 0)).getUTCDate();
    return `${a - anos}-${String(m).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
  }

  // ---------------------------------------------------------- precios.json
  /** Convierte el JSON descargado en {ticker: {nombre, moneda, serie}}. */
  function leerPrecios(json) {
    const out = {};
    for (const [t, a] of Object.entries((json && json.activos) || {})) {
      out[t] = {
        nombre: a.nombre || t, moneda: a.moneda || monedaPorSufijo(t), origen: "lista",
        serie: { fechas: a.meses.map((x) => finDeMes(x[0])), valores: a.meses.map((x) => x[1]) },
      };
    }
    return out;
  }

  function monedaPorSufijo(t) {
    t = t.toUpperCase();
    if (SUFIJOS_EUR.some((s) => t.endsWith(s))) return "EUR";
    if (t.endsWith(".L")) return "GBP";
    if (t.endsWith(".SW")) return "CHF";
    return "USD";
  }

  // --------------------------------------------------------------- divisas
  /** Precio en euros = precio en su moneda ÷ (unidades de esa moneda por 1 €).
   *  Solo quedan los meses con los dos datos. cambio = null: ya está en euros. */
  function aEuros(serie, cambio) {
    if (!cambio) return serie;
    const fx = new Map(cambio.fechas.map((f, i) => [f, cambio.valores[i]]));
    const fechas = [], valores = [];
    serie.fechas.forEach((f, i) => {
      if (fx.has(f)) { fechas.push(f); valores.push(serie.valores[i] / fx.get(f)); }
    });
    return { fechas, valores };
  }

  /** Alarga hacia atrás una serie con las subidas y bajadas de otro fondo que sigue
   *  el mismo índice, partiendo del primer precio real (sin saltos en el empalme). */
  function empalmar(serie, sustituto) {
    const inicio = serie.fechas[0];
    const k = sustituto.fechas.indexOf(inicio);
    if (k < 1) return serie;
    const escala = serie.valores[0] / sustituto.valores[k];
    return {
      fechas: sustituto.fechas.slice(0, k).concat(serie.fechas),
      valores: sustituto.valores.slice(0, k).map((v) => v * escala).concat(serie.valores),
    };
  }

  /**
   * Junta los precios de varios activos en una tabla, solo en los meses que TODOS
   * tienen datos. Devuelve {tabla, errores, primeras}.
   *   catalogo: {ticker: {moneda, serie}} (de precios.json + CSV importados)
   *   anos: 5, 10, 20 o null (todo)
   *   sustitutos: {ticker: otro ticker} para alargar su historial hacia atrás
   *   hoy: "AAAA-MM-DD" (para quitar el mes en curso si viniera)
   */
  function tablaPrecios(catalogo, tickers, anos, sustitutos = {}, hoy = null) {
    const errores = {}, primeras = {};
    hoy = hoy || new Date().toISOString().slice(0, 10);

    function preparar(t) {
      const a = catalogo[t];
      if (!a) throw new Error("no está en la lista de precios");
      let s = a.serie;
      if (a.moneda !== "EUR") {
        const fx = catalogo[`EUR${a.moneda}=X`];
        if (!fx) throw new Error(`falta el tipo de cambio EUR${a.moneda}=X`);
        s = aEuros(s, fx.serie);
      }
      return s;
    }

    const series = [], nombres = [];
    for (const t of tickers) {
      try {
        let s = preparar(t);
        primeras[t] = s.fechas[0];
        const otro = sustitutos[t];
        if (otro) {
          try {
            const so = preparar(otro);
            s = empalmar(s, so);
            if (so.fechas[0] < primeras[t]) primeras[t] = so.fechas[0];
          } catch (e) { errores[otro] = `No se pudo usar para alargar ${t}: ${e.message}`; }
        }
        series.push(s); nombres.push(t);
      } catch (e) { errores[t] = e.message; }
    }
    const vacia = { fechas: [], columnas: [], datos: [] };
    if (!series.length) return { tabla: vacia, errores, primeras };
    // Meses comunes a todos
    const mapas = series.map((s) => new Map(s.fechas.map((f, i) => [f, s.valores[i]])));
    let fechas = series[0].fechas.filter((f) => mapas.every((m) => m.has(f)));
    fechas = fechas.filter((f) => f <= hoy);   // el mes en curso, si viniera, es un mes a medias
    if (anos && fechas.length) {
      const desde = restarAnos(fechas[fechas.length - 1], anos);
      fechas = fechas.filter((f) => f >= desde);
    }
    const datos = fechas.map((f) => mapas.map((m) => m.get(f)));
    return { tabla: { fechas, columnas: nombres, datos }, errores, primeras };
  }

  /** Columna de una tabla como serie. */
  function columna(tabla, nombre) {
    const j = tabla.columnas.indexOf(nombre);
    return { fechas: tabla.fechas.slice(), valores: tabla.datos.map((f) => f[j]) };
  }

  // ---------------------------------------------------------------- CSV
  /** Lee un CSV con una columna de fechas y otra de precios (o Adj Close / Close). */
  function importarCsv(texto) {
    const lineas = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim());
    if (lineas.length < 3) throw new Error("El CSV está vacío o casi.");
    const sep = [";", ",", "\t"].map((s) => [s, lineas[0].split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const cab = lineas[0].split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const bajo = cab.map((c) => c.toLowerCase());
    let iF = bajo.findIndex((c) => c === "date" || c === "fecha");
    if (iF < 0) iF = 0;
    const cand = ["adj close", "adj_close", "close", "cierre", "precio"];
    let iP = -1;
    for (const c of cand) { iP = bajo.indexOf(c); if (iP >= 0) break; }
    if (iP < 0) iP = cab.length - 1;
    const porMes = new Map();
    for (const l of lineas.slice(1)) {
      const p = l.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
      const f = leerFecha(p[iF]);
      let v = p[iP];
      if (v === undefined) continue;
      if (sep === ";" || (/,\d+$/.test(v) && !/\./.test(v))) v = v.replace(/\./g, "").replace(",", ".");
      v = Number(v);
      if (!f || !Number.isFinite(v) || v <= 0) continue;
      const mes = mesDe(f);
      const ya = porMes.get(mes);
      if (!ya || f >= ya[0]) porMes.set(mes, [f, v]);
    }
    const meses = [...porMes.keys()].sort();
    if (meses.length < 13) throw new Error("El CSV tiene menos de 13 meses de datos; hace falta más historial.");
    return { fechas: meses.map(finDeMes), valores: meses.map((m) => porMes.get(m)[1]) };
  }

  /** Acepta 2020-01-31, 31/01/2020, 31-01-2020 (día primero, como en España). */
  function leerFecha(s) {
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return null;
  }

  // ------------------------------------------------------------ Mi cartera
  /** Quita filas vacías, pasa los tickers a mayúsculas y junta los repetidos.
   *  "antes" (opcional): otro fondo del mismo índice para alargar el historial. */
  function limpiarCartera(filas) {
    const juntas = new Map();
    for (const f of filas || []) {
      const activo = typeof f.activo === "string" ? f.activo.trim().toUpperCase() : "";
      let importe = Number(f.importe);
      if (!Number.isFinite(importe)) importe = 0;
      const antes = typeof f.antes === "string" ? f.antes.trim().toUpperCase() : "";
      if (activo && importe > 0) {
        if (!juntas.has(activo)) juntas.set(activo, { activo, importe: 0 });
        const fila = juntas.get(activo);
        fila.importe += importe;
        if (antes && antes !== activo && !("antes" in fila)) fila.antes = antes;
      }
    }
    return [...juntas.values()];
  }

  // ---------------------------------------------- guardado en este aparato
  const PORDEFECTO = () => ({
    version: 1,
    tickers: ["VOO", "VXUS", "BND", "GLD"],
    periodo: 10, rf: 2, maximo: 100,
    cartera: [], listas: {}, csv: {},
  });

  function cargarEstado() {
    try {
      const e = JSON.parse(raiz.localStorage.getItem(CLAVE) || "null");
      return Object.assign(PORDEFECTO(), e || {});
    } catch (_) { return PORDEFECTO(); }
  }
  function guardarEstado(e) {
    try { raiz.localStorage.setItem(CLAVE, JSON.stringify(e)); return true; }
    catch (_) { return false; }
  }

  /** Copia para compartir (cartera, listas, ajustes y CSV importados). */
  function copia(e) {
    return JSON.stringify({ app: "Marcowitz", version: 1, fecha: new Date().toISOString(), datos: e }, null, 1);
  }
  function leerCopia(texto) {
    const j = JSON.parse(texto);
    if (!j || j.app !== "Marcowitz" || !j.datos) throw new Error("Este archivo no es una copia de Marcowitz.");
    const e = Object.assign(PORDEFECTO(), j.datos);
    e.cartera = limpiarCartera(e.cartera);
    return e;
  }

  const Datos = {
    finDeMes, mesDe, mmaaaa, restarAnos, leerPrecios, monedaPorSufijo, aEuros, empalmar,
    tablaPrecios, columna, importarCsv, leerFecha, limpiarCartera, cargarEstado, guardarEstado,
    copia, leerCopia, PORDEFECTO,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Datos;
  else raiz.Datos = Datos;
})(typeof window !== "undefined" ? window : globalThis);
