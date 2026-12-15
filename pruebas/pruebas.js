/* Las mismas comprobaciones que tests/ del Marcowitz de Python, para la versión web.
 * Ejecutar con:  node pruebas/pruebas.js  */
"use strict";
globalThis.Mates = require("../js/mates.js");
const M = globalThis.Mates;
const D = require("../js/datos.js");
const G = require("../js/diagnostico.js");

let ok = 0, mal = 0;
function prueba(nombre, fn) {
  try { fn(); ok++; console.log("  ok  " + nombre); }
  catch (e) { mal++; console.log("  MAL " + nombre + "\n      " + e.message); }
}
const cierto = (c, msg = "falla") => { if (!c) throw new Error(msg); };
const cerca = (a, b, tol, msg) => cierto(Math.abs(a - b) < tol, `${msg || ""} ${a} != ${b}`);
const todosCerca = (a, b, tol) => a.forEach((x, i) => cerca(x, b[i], tol, `[${i}]`));

// Generador normal con semilla (para no depender del azar)
function datosAzar(semilla, medias, sigmas, T) {
  let s = semilla >>> 0;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
  const n = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
  const datos = Array.from({ length: T }, () => medias.map((m, j) => m + sigmas[j] * n()));
  return { fechas: datos.map(() => "x"), columnas: medias.map((_, j) => "A" + j), datos };
}
const covDe = (vols, corr) => vols.map((a, i) => vols.map((b, j) => a * b * corr[i][j]));

console.log("Mates");
prueba("dos activos independientes iguales", () => {
  const cov = [[0.04, 0], [0, 0.04]];
  const w = M.minimoRiesgo(cov);
  todosCerca(w, [0.5, 0.5], 1e-4);
  cerca(M.riesgoCartera(w, cov), 0.2 / Math.SQRT2, 1e-4);
});
prueba("mínimo riesgo coincide con la fórmula", () => {
  const cov = [[0.04, 0.006, 0.002], [0.006, 0.09, 0.01], [0.002, 0.01, 0.0225]];
  // Σ⁻¹·1 / (1ᵀ Σ⁻¹ 1), resuelto aquí a mano con Gauss
  const A = cov.map((f) => f.concat([1]));
  for (let c = 0; c < 3; c++) for (let f = 0; f < 3; f++) if (f !== c) {
    const k = A[f][c] / A[c][c]; for (let j = 0; j < 4; j++) A[f][j] -= k * A[c][j];
  }
  const inv = A.map((f, i) => f[3] / f[i]), s = inv.reduce((a, b) => a + b);
  todosCerca(M.minimoRiesgo(cov), inv.map((x) => x / s), 1e-6);
});
prueba("pesos válidos y frontera creciente; nada por encima de ella", () => {
  const rent = datosAzar(0, [0.006, 0.004, 0.002, 0.005], [0.045, 0.03, 0.01, 0.05], 240);
  const { mu, cov } = M.estadisticas(rent);
  const F = M.fronteraEficiente(mu, cov, 25);
  for (const w of F) { cierto(w.every((x) => x >= -1e-9)); cerca(M.suma(w), 1, 1e-6); }
  const r = F.map((w) => M.punto(w, mu)), v = F.map((w) => M.riesgoCartera(w, cov));
  for (let i = 1; i < F.length; i++) { cierto(r[i] >= r[i - 1] - 1e-6); cierto(v[i] >= v[i - 1] - 1e-6); }
  const W = M.carterasAleatorias(4, 2000), m = M.medirMuchas(W, mu, cov);
  m.riesgo.forEach((vw, k) => {
    let techo = Math.max(...r);
    for (let i = 1; i < v.length; i++) if (vw >= v[i - 1] && vw <= v[i]) techo = r[i - 1] + (r[i] - r[i - 1]) * (vw - v[i - 1]) / ((v[i] - v[i - 1]) || 1);
    if (vw < v[0]) techo = r[0];
    cierto(m.rent[k] <= techo + 1e-4, "cartera al azar por encima de la frontera");
  });
});
prueba("máximo Sharpe mejor que cualquier cartera al azar", () => {
  const rent = datosAzar(1, [0.007, 0.003, 0.004], [0.05, 0.012, 0.03], 180);
  const { mu, cov } = M.estadisticas(rent);
  const mejor = M.sharpe(M.maximoSharpe(mu, cov, 0.02), mu, cov, 0.02);
  const m = M.medirMuchas(M.carterasAleatorias(3, 3000), mu, cov);
  cierto(mejor >= Math.max(...m.rent.map((x, i) => (x - 0.02) / m.riesgo[i])) - 1e-4);
});
prueba("máxima rentabilidad con un riesgo dado", () => {
  const rent = datosAzar(2, [0.007, 0.003, 0.005, 0.002], [0.05, 0.012, 0.035, 0.02], 180);
  const { mu, cov } = M.estadisticas(rent);
  const mia = [0.1, 0.2, 0.3, 0.4], riesgo = M.riesgoCartera(mia, cov);
  const w = M.maximaRentabilidadConRiesgo(mu, cov, riesgo, mia);
  cierto(w.every((x) => x >= -1e-9)); cerca(M.suma(w), 1, 1e-6);
  cierto(M.riesgoCartera(w, cov) <= riesgo + 1e-6);
  cierto(M.punto(w, mu) >= M.punto(mia, mu) - 1e-9);
  const m = M.medirMuchas(M.carterasAleatorias(4, 3000), mu, cov);
  m.rent.forEach((x, i) => { if (m.riesgo[i] <= riesgo) cierto(x <= M.punto(w, mu) + 1e-4); });
  const w2 = M.maximaRentabilidadConRiesgo(mu, cov, riesgo);
  cerca(M.punto(w2, mu), M.punto(w, mu), 1e-4);
});
prueba("se respeta el máximo por activo", () => {
  const mu = [0.15, 0.08, 0.04], cov = [[0.04, 0, 0], [0, 0.02, 0], [0, 0, 0.005]];
  for (const w of [M.maximoSharpe(mu, cov, 0, 0.4), M.minimoRiesgo(cov, 0.4),
    M.carteraParaObjetivo(mu, cov, 0.09, 0.4), M.maximaRentabilidadConRiesgo(mu, cov, 0.15, null, 0.4)]) {
    cerca(M.suma(w), 1, 1e-9); cierto(Math.max(...w) <= 0.4 + 1e-6);
  }
  cierto(Math.max(...M.minimoRiesgo(cov)) > 0.4);
  M.minimoRiesgo(cov, 0.25).forEach((x) => cerca(x, 1 / 3, 1e-6));
  cerca(M.rentabilidadMaximaPosible(mu, 0.4), 0.4 * 0.15 + 0.4 * 0.08 + 0.2 * 0.04, 1e-12);
  const F = M.fronteraEficiente(mu, cov, 8, 0.4);
  cierto(Math.max(...F.map((w) => Math.max(...w))) <= 0.4 + 1e-6);
});
prueba("evolución y peor caída", () => {
  const fechas = ["2020-02-29", "2020-03-31", "2020-04-30", "2020-05-31", "2020-06-30"];
  const rent = { fechas, columnas: ["A", "B"], datos: [0.1, -0.5, 0.2, 0.5, 0.4].map((a) => [a, 0]) };
  const v = M.evolucion(rent, [1, 0], 10000);
  cierto(v.valores.length === 6 && v.valores[0] === 10000 && v.fechas[0] === "2020-01-31");
  cerca(v.valores[1], 11000, 1e-9);
  cerca(M.evolucion(rent, [0.5, 0.5]).valores[1], 10500, 1e-9);
  const c = M.peorCaida(v);
  cerca(c.caida, -0.5, 1e-12);
  cierto(c.pico === fechas[0] && c.valle === fechas[1]);
  cierto(c.meses_recuperar === 3);
  const corto = { fechas: fechas.slice(0, 3), columnas: ["A", "B"], datos: rent.datos.slice(0, 3) };
  const sin = M.peorCaida(M.evolucion(corto, [1, 0]));
  cierto(sin.recuperado === null && sin.meses_recuperar === null);
});

console.log("Datos");
const serie = (valores, desde) => {
  const [a, m] = desde.split("-").map(Number), fechas = [];
  for (let i = 0; i < valores.length; i++) fechas.push(D.finDeMes(`${a + Math.floor((m - 1 + i) / 12)}-${String((m - 1 + i) % 12 + 1).padStart(2, "0")}`));
  return { fechas, valores };
};
prueba("quita el mes en curso", () => {
  const cat = { A: { moneda: "EUR", serie: serie([1, 2, 3], "2026-10") }, B: { moneda: "EUR", serie: serie([1, 2, 3], "2026-10") } };
  const { tabla, errores } = D.tablaPrecios(cat, ["A", "B"], null, {}, "2026-12-15");
  cierto(Object.keys(errores).length === 0);
  cierto(tabla.fechas.length === 2 && tabla.fechas[1] === "2026-11-30");
});
prueba("limpiar cartera", () => {
  const f = D.limpiarCartera([{ activo: " voo ", importe: 1000 }, { activo: "VOO", importe: 500 },
    { activo: null, importe: 300 }, { activo: "BND", importe: NaN }, { activo: "GLD", importe: 0 }, { activo: NaN, importe: null }]);
  cierto(JSON.stringify(f) === JSON.stringify([{ activo: "VOO", importe: 1500 }]), JSON.stringify(f));
});
prueba("a euros divide por el tipo de cambio", () => {
  const usd = serie([110, 121, 100], "2020-01"), eurusd = serie([1.1, 1.21, 1, 1.05], "2019-12");
  const e = D.aEuros(usd, eurusd);
  todosCerca(e.valores, [110 / 1.21, 121 / 1, 100 / 1.05], 1e-12);
  cierto(D.aEuros(usd, null) === usd);
});
prueba("un dólar que se abarata resta rentabilidad", () => {
  const cat = { USA: { moneda: "USD", serie: serie([100, 110], "2020-01") },
    "EURUSD=X": { moneda: "USD", serie: serie([1, 1.1], "2020-01") },
    EUROPA: { moneda: "EUR", serie: serie([50, 55], "2020-01") } };
  const { tabla } = D.tablaPrecios(cat, ["USA", "EUROPA"], null, {}, "2026-12-15");
  cerca(tabla.datos[1][0] / tabla.datos[0][0] - 1, 0, 1e-12);
  cerca(tabla.datos[1][1] / tabla.datos[0][1] - 1.1, 0, 1e-12);
});
prueba("moneda por sufijo", () => {
  cierto(D.monedaPorSufijo("VWCE.DE") === "EUR" && D.monedaPorSufijo("VUAA.MI") === "EUR");
  cierto(D.monedaPorSufijo("VOO") === "USD" && D.monedaPorSufijo("VUSA.L") === "GBP");
});
prueba("empalmar alarga sin saltos", () => {
  const largo = D.empalmar(serie([200, 220], "2020-03"), serie([10, 12, 11, 13], "2020-01"));
  cierto(largo.valores.length === 4 && largo.valores[2] === 200);
  cerca(largo.valores[1] / largo.valores[0], 1.2, 1e-12);
  cerca(largo.valores[2] / largo.valores[1], 11 / 12, 1e-12);
});
prueba("limpiar cartera guarda el sustituto", () => {
  const f = D.limpiarCartera([{ activo: "vuaa.mi", importe: 100, antes: " voo " }, { activo: "VWCE.DE", importe: 50, antes: null }]);
  cierto(JSON.stringify(f) === JSON.stringify([{ activo: "VUAA.MI", importe: 100, antes: "VOO" }, { activo: "VWCE.DE", importe: 50 }]));
});
prueba("importar CSV (fechas españolas, último precio de cada mes)", () => {
  let txt = "Fecha;Precio\n";
  for (let i = 0; i < 15; i++) { const m = String(i % 12 + 1).padStart(2, "0"), a = 2020 + Math.floor(i / 12); txt += `01/${m}/${a};1,5\n28/${m}/${a};${100 + i},25\n`; }
  const s = D.importarCsv(txt);
  cierto(s.fechas.length === 15 && s.fechas[0] === "2020-01-31" && s.valores[0] === 100.25, JSON.stringify(s.valores.slice(0, 2)));
});

console.log("Diagnóstico");
const titulos = (o) => o.map((x) => x.titulo);
prueba("contribución suma 1 y ratio", () => {
  const c = G.contribucionRiesgo([0.5, 0.5], covDe([0.2, 0.05], [[1, 0], [0, 1]]));
  cerca(c[0] + c[1], 1, 1e-12); cierto(c[0] > 0.9);
  cerca(G.ratioDiversificacion([0.5, 0.5], covDe([0.2, 0.2], [[1, 0], [0, 1]])), Math.SQRT2, 1e-9);
  cerca(G.ratioDiversificacion([0.5, 0.5], covDe([0.2, 0.1], [[1, 1], [1, 1]])), 1, 1e-9);
});
const corr4 = [[1, 0.95, 0.85, 0.1], [0.95, 1, 0.8, 0.1], [0.85, 0.8, 1, 0.1], [0.1, 0.1, 0.1, 1]];
const fechas4 = { A: "2010-01-31", B: "2012-01-31", C: "2015-01-31", D: "2023-06-30" };
prueba("observaciones básicas", () => {
  const obs = G.diagnosticar([0.6, 0.2, 0.17, 0.03], ["A", "B", "C", "D"], [0.1, 0.1, 0.12, 0.03],
    covDe([0.15, 0.16, 0.2, 0.05], corr4), corr4, fechas4, 30, "2026-11-30",
    { r: 0.09, v: 0.14, r_mas: 0.1, v_menos: 0.12 });
  const t = titulos(obs), de = (x) => obs.find((o) => o.titulo === x);
  cierto(de("Activos que se mueven parecido").icono === G.AVISO);
  cierto(de("Activos que se mueven parecido").texto.includes("**A y C**") && de("Activos que se mueven parecido").texto.includes("**B y C**"));
  cierto(de("Poco historial").texto.includes("**D**") && de("Poco historial").texto.includes("142 meses"));
  cierto(t.includes("Mucho peso en A"));
  cierto(de("Posiciones muy pequeñas").texto.includes("**D**") && !de("Posiciones muy pequeñas").texto.includes("**C**"));
  cierto(de("Quién aporta el riesgo").texto.includes("**C** es el que más riesgo aporta"));
  cierto(t.includes("Cuánto te ayuda mezclar") && t.includes("Distancia a la frontera"));
  for (const o of obs) cierto(o.texto.includes("Por qué importa") && [G.AVISO, G.INFO].includes(o.icono));
  const todo = obs.map((o) => o.texto.toLowerCase()).join(" ");
  cierto(!todo.includes("compra ") && !todo.includes("vende "));
});
prueba("cartera tranquila no avisa de más", () => {
  const corr = [[1, 0.1], [0.1, 1]];
  const obs = G.diagnosticar([0.5, 0.5], ["X", "Y"], [0.08, 0.08], covDe([0.15, 0.15], corr), corr,
    { X: "2005-01-31", Y: "2005-01-31" }, 120, null, { r: 0.08, v: 0.11, r_mas: 0.08, v_menos: 0.11 });
  const t = titulos(obs);
  for (const no of ["Activos que se mueven parecido", "Poco historial", "Posiciones muy pequeñas"]) cierto(!t.includes(no));
  cierto(!t.some((x) => x.startsWith("Mucho peso")) && t.includes("Sobre la frontera"));
  const mz = obs.find((o) => o.titulo === "Cuánto te ayuda mezclar");
  cierto(mz.icono === G.INFO && !mz.texto.includes("todos se mueven"));
});
prueba("correlación media alta avisa", () => {
  const corr = [[1, 0.85, 0.85], [0.85, 1, 0.85], [0.85, 0.85, 1]];
  const obs = G.diagnosticar([0.4, 0.3, 0.3], ["P", "Q", "R"], [0.1, 0.1, 0.1], covDe([0.15, 0.16, 0.17], corr), corr, {}, 120);
  const mz = obs.find((o) => o.titulo === "Cuánto te ayuda mezclar");
  cierto(mz.icono === G.AVISO && mz.texto.includes("bonos, oro"));
});
prueba("resumen sencillo", () => {
  const corr = [[1, 0.95, 0.85, 0.8], [0.95, 1, 0.8, 0.8], [0.85, 0.8, 1, 0.8], [0.8, 0.8, 0.8, 1]];
  const obs = G.diagnosticar([0.6, 0.2, 0.17, 0.03], ["A", "B", "C", "D"], [0.1, 0.1, 0.12, 0.03],
    covDe([0.15, 0.16, 0.2, 0.05], corr), corr, fechas4, 30, "2026-11-30", { r: 0.09, v: 0.14, r_mas: 0.1, v_menos: 0.12 });
  const fr = G.resumenSimple(obs);
  cierto(fr.length >= 1 && fr.length <= 4);
  cierto(fr[0][1].startsWith("A y B son casi el mismo fondo"));
  cierto(fr[1][1].includes("60 % de tu dinero"));
  for (const [ic, f] of fr) {
    cierto([G.AVISO, G.INFO].includes(ic) && f.split(/\s+/).length <= 20);
    cierto(!["correlaci", "volatilidad", "ratio", "desviaci", "covarianza", "sharpe", "frontera", "pequeñ"].some((p) => f.toLowerCase().includes(p)));
  }
  const c2 = [[1, 0.1], [0.1, 1]];
  cierto(G.resumenSimple(G.diagnosticar([0.5, 0.5], ["X", "Y"], [0.08, 0.08], covDe([0.15, 0.15], c2), c2, {}, 120)).length === 1);
});
prueba("la peor caída va al resumen si es grande", () => {
  const corr = [[1, 0.3], [0.3, 1]], cov = covDe([0.15, 0.15], corr);
  const obs = G.diagnosticar([0.5, 0.5], ["A", "B"], [0.07, 0.07], cov, corr, {}, 120, null, null,
    { caida: -0.25, valle: "2022-09-30", meses_recuperar: 14 });
  cierto(titulos(obs).includes("La peor caída"));
  cierto(G.resumenSimple(obs).some(([, f]) => f.includes("7.500 €")));
  const obs2 = G.diagnosticar([0.5, 0.5], ["A", "B"], [0.07, 0.07], cov, corr, {}, 120, null, null,
    { caida: -0.04, valle: "2022-09-30", meses_recuperar: null });
  cierto(!G.resumenSimple(obs2).some(([, f]) => f.includes("10.000")));
});

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
