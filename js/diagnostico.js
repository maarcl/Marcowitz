/*
 * Diagnóstico automático de "Mi cartera" (traducido del Python original).
 * Son OBSERVACIONES basadas en los datos del pasado, nunca órdenes de compra o venta.
 * Cada observación: {icono: "aviso"|"info", titulo, texto (con **negritas**), simple, prioridad}.
 * Funciones "puras": solo cuentas con lo que reciben, para poder comprobarlas.
 */
(function (raiz) {
  "use strict";
  const M = raiz.Mates || (typeof require !== "undefined" ? require("./mates.js") : null);
  const AVISO = "aviso", INFO = "info";
  const MIN_PESO = 0.005;   // por debajo de 0,5 % consideramos que no tienes ese activo

  const pct = (x, dec = 1) => (x * 100).toFixed(dec).replace(".", ",") + " %";
  const num = (x, dec = 2) => x.toFixed(dec).replace(".", ",");
  const miles = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const mmaaaa = (f) => `${f.slice(5, 7)}/${f.slice(0, 4)}`;

  /** Parte del riesgo total que aporta cada activo (suman 1): w_i · (Σw)_i / (wᵀΣw). */
  function contribucionRiesgo(w, cov) {
    const Sw = M.matVec(cov, w), v = M.punto(w, Sw);
    return w.map((x, i) => x * Sw[i] / v);
  }

  /** Media ponderada de las volatilidades ÷ volatilidad de la cartera. */
  function ratioDiversificacion(w, cov) {
    const vols = cov.map((f, i) => Math.sqrt(f[i]));
    return M.punto(w, vols) / Math.sqrt(M.cuad(w, cov));
  }

  function diagnosticar(pesos, nombres, mu, cov, corr, primerasFechas, mesesComun,
    fin = null, frontera = null, caida = null) {
    const w = pesos;
    const tengo = w.map((x, i) => i).filter((i) => w[i] > MIN_PESO);
    const obs = [];
    const anadir = (icono, titulo, texto, simple = null, prioridad = 99) =>
      obs.push({ icono, titulo, texto, simple, prioridad });

    // 1. Solapamiento: activos que se mueven casi igual
    const casi = [], parecidos = [];
    for (let a = 0; a < tengo.length; a++)
      for (let b = a + 1; b < tengo.length; b++) {
        const i = tengo[a], j = tengo[b], c = corr[i][j];
        if (c >= 0.9) casi.push([nombres[i], nombres[j], c]);
        else if (c >= 0.8) parecidos.push([nombres[i], nombres[j], c]);
      }
    if (casi.length || parecidos.length) {
      const lineas = casi.map(([x, y, c]) => `- **${x} y ${y}**: ${num(c)} (casi iguales)`)
        .concat(parecidos.map(([x, y, c]) => `- **${x} y ${y}**: ${num(c)} (muy parecidos)`));
      let simple;
      const mayor = (l) => l.reduce((m, t) => (t[2] > m[2] ? t : m));
      if (casi.length) {
        const [x, y] = mayor(casi);
        simple = `${x} y ${y} son casi el mismo fondo: tener los dos es como tener más de uno solo.`;
      } else {
        const [x, y] = mayor(parecidos);
        simple = `${x} y ${y} se parecen mucho: se compensan poco entre ellos.`;
      }
      anadir(casi.length ? AVISO : INFO, "Activos que se mueven parecido",
        "Correlación (1 = se mueven exactamente igual):\n" + lineas.join("\n") +
        "\n\n*Por qué importa:* tener dos que se mueven igual apenas reduce el riesgo.",
        [casi.length ? AVISO : INFO, simple], casi.length ? 1 : 6);
    }

    // 2. Historial corto
    const conFecha = nombres.filter((n) => primerasFechas && primerasFechas[n]);
    if (mesesComun < 60 && conFecha.length) {
      const joven = conFecha.reduce((m, n) => (primerasFechas[n] > primerasFechas[m] ? n : m));
      let texto = `Solo hay **${mesesComun} meses** de datos en común (${num(mesesComun / 12, 1)} años). ` +
        `El que más recorta es **${joven}**, que tiene datos desde ${mmaaaa(primerasFechas[joven])}.`;
      const resto = conFecha.filter((n) => n !== joven).map((n) => primerasFechas[n]);
      if (resto.length && fin) {
        const sinEl = M.mesesEntre(resto.reduce((a, b) => (a > b ? a : b)), fin);
        if (sinEl > mesesComun) texto += ` Sin él habría unos **${sinEl} meses** (dentro del periodo elegido, quizá menos).`;
      }
      texto += "\n\n*Por qué importa:* con menos de 5 años, un par de meses cambian mucho el resultado.";
      anadir(AVISO, "Poco historial", texto,
        [AVISO, `Ojo: solo hay ${num(mesesComun / 12, 1)} años de datos porque ${joven} es muy nuevo. Tómalo con pinzas.`], 4);
    }

    // 3. Concentración
    for (const i of tengo)
      if (w[i] > 0.5)
        anadir(AVISO, `Mucho peso en ${nombres[i]}`,
          `**${nombres[i]}** es el **${pct(w[i])}** de tu dinero.\n\n*Por qué importa:* el resultado depende sobre todo de ese activo.`,
          [AVISO, `El ${(w[i] * 100).toFixed(0)} % de tu dinero depende de un solo fondo (${nombres[i]}).`], 2);

    // 4. Pesos pequeños
    const pequenos = tengo.filter((i) => w[i] < 0.05);
    if (pequenos.length)
      anadir(INFO, "Posiciones muy pequeñas",
        pequenos.map((i) => `**${nombres[i]}** (${pct(w[i])})`).join(", ") +
        ".\n\n*Por qué importa:* con menos del 5 %, casi no se nota en el total.");

    // 5. Contribución al riesgo
    if (tengo.length >= 2) {
      const contrib = contribucionRiesgo(w, cov);
      let i = tengo[0];
      for (const k of tengo) if (contrib[k] / w[k] > contrib[i] / w[i]) i = k;
      const exceso = contrib[i] / w[i];
      const lineas = tengo.slice().sort((a, b) => contrib[b] - contrib[a])
        .map((k) => `- ${nombres[k]}: ${pct(w[k])} del dinero → ${pct(contrib[k])} del riesgo`).join("\n");
      anadir(exceso > 1.5 ? AVISO : INFO, "Quién aporta el riesgo",
        `${lineas}\n\n**${nombres[i]}** es el que más riesgo aporta respecto a su peso: ` +
        `con el ${pct(w[i])} del dinero pone el ${pct(contrib[i])} del riesgo.\n\n` +
        `*Por qué importa:* las caídas vienen sobre todo de los primeros de la lista.`,
        exceso > 1.5 ? [INFO, `${nombres[i]} pesa más en los sustos que en el dinero que tienes en él.`] : null, 5);
    }

    // 6. Diversificación
    if (tengo.length >= 2) {
      const vols = cov.map((f, i) => Math.sqrt(f[i]));
      const vMedia = M.punto(w, vols), vCart = Math.sqrt(M.cuad(w, cov));
      const ratio = vMedia / vCart;
      let texto = `Si tus activos se movieran exactamente igual, tu volatilidad sería la media de ` +
        `las suyas: **${pct(vMedia)}**. Como no lo hacen, es **${pct(vCart)}**: mezclar te ` +
        `ahorra **${num((vMedia - vCart) * 100, 1)} puntos** de volatilidad ` +
        `(ratio de diversificación ${num(ratio)}).`;
      let n = 0, d = 0;
      for (const a of tengo) for (const b of tengo) if (a !== b) { n += w[a] * w[b] * corr[a][b]; d += w[a] * w[b]; }
      const cMedia = d ? n / d : 0;
      let icono = INFO, simple = null;
      if (cMedia > 0.75) {
        simple = [AVISO, "Tus fondos suben y bajan casi a la vez: en los malos momentos caen juntos."];
        icono = AVISO;
        texto += ` La correlación media entre tus activos es **${num(cMedia)}**: todos se ` +
          `mueven bastante juntos. Como dato: en la frontera, lo que suele marcar la ` +
          `diferencia son activos de otro tipo (bonos, oro…), que se mueven distinto.`;
      }
      texto += "\n\n*Por qué importa:* es la «comida gratis» de Markowitz: menos riesgo sin perder rentabilidad.";
      anadir(icono, "Cuánto te ayuda mezclar", texto, simple, 3);
    }

    // 7. Distancia a la frontera
    if (frontera) {
      const gana = frontera.r_mas - frontera.r, baja = frontera.v - frontera.v_menos;
      if (gana < 0.0005 && baja < 0.0005)
        anadir(INFO, "Sobre la frontera",
          "Con estos activos y este periodo, tu cartera está prácticamente sobre la " +
          "frontera.\n\n*Por qué importa:* no había una mezcla claramente mejor con estos datos.");
      else
        anadir(INFO, "Distancia a la frontera",
          `Con tu mismo riesgo, otra mezcla habría rendido **${pct(gana)} más al año**; ` +
          `o la misma rentabilidad con **${num(baja * 100, 1)} puntos menos** de volatilidad.\n\n` +
          `*Por qué importa:* mide cuánto margen había en el pasado, no lo que pasará.`);
    }

    // 8. La peor caída
    if (caida && caida.caida < -0.005) {
      const queda = 10000 * (1 + caida.caida);
      const cuando = mmaaaa(caida.valle);
      const rec = caida.meses_recuperar !== null
        ? `Tardó **${caida.meses_recuperar} meses** en volver a ese máximo.`
        : "Al final del periodo **todavía no había vuelto** a ese máximo.";
      const texto = `Con tu reparto, en el peor momento (${cuando}) cada 10.000 € llegaron a valer ` +
        `**${miles(queda)} €**: una caída del **${pct(-caida.caida)}** desde el máximo anterior. ${rec}\n\n` +
        `*Por qué importa:* la volatilidad es una media; la caída es lo que de verdad ` +
        `se ve en la cuenta en un mal momento. La pregunta útil es si lo aguantarías sin vender.`;
      const fuerte = caida.caida <= -0.2;
      const simple = caida.caida <= -0.1
        ? [fuerte ? AVISO : INFO, `En el peor momento (${cuando}), 10.000 € de tu cartera llegaron a valer ${miles(queda)} €.`]
        : null;
      anadir(fuerte ? AVISO : INFO, "La peor caída", texto, simple, fuerte ? 2.5 : 4.5);
    }
    return obs;
  }

  /** Las frases de calle del resumen, de la más importante a la menos: [[icono, frase]]. */
  function resumenSimple(observaciones, maximo = 4) {
    const con = observaciones.filter((o) => o.simple).sort((a, b) => a.prioridad - b.prioridad);
    const frases = con.map((o) => o.simple).slice(0, maximo);
    return frases.length ? frases : [[INFO, "Con estos datos no salta ninguna alarma: tu reparto está equilibrado."]];
  }

  const Diagnostico = { AVISO, INFO, contribucionRiesgo, ratioDiversificacion, diagnosticar, resumenSimple };
  if (typeof module !== "undefined" && module.exports) module.exports = Diagnostico;
  else raiz.Diagnostico = Diagnostico;
})(typeof window !== "undefined" ? window : globalThis);
