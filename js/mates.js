/*
 * Las matemáticas de Marcowitz (versión web, traducida del Python original).
 *
 * Todo parte de una tabla de PRECIOS mensuales (una columna por activo).
 * De ahí sacamos:
 *   1. Rentabilidades mensuales: cuánto subió o bajó cada mes.
 *   2. Media (μ, "mu"): la rentabilidad típica de cada activo, pasada a anual.
 *   3. Covarianza (Σ, "sigma"): cuánto oscila cada activo y cuánto se mueven juntos.
 * Con μ y Σ podemos medir CUALQUIER cartera:
 *   rentabilidad = suma de (peso × media de cada activo)      ->  w · μ
 *   riesgo       = raíz de (pesos × covarianzas × pesos)       ->  √(wᵀ Σ w)
 * Y optimizar = buscar los pesos que mejor cumplen un objetivo.
 *
 * Formato: los vectores son arrays de números y las matrices, arrays de filas.
 * Una "tabla" de precios es {fechas: ["2020-01-31", ...], columnas: [...], datos: [[fila], ...]}.
 */
(function (raiz) {
  "use strict";
  const MESES_POR_ANO = 12;

  // ------------------------------------------------------------------ utilidades
  const suma = (v) => v.reduce((a, b) => a + b, 0);
  const punto = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const matVec = (M, v) => M.map((fila) => punto(fila, v));
  const cuad = (w, M) => punto(w, matVec(M, w));          // wᵀ M w

  // ------------------------------------------------- 1. De precios a estadísticas
  /** Rentabilidad de cada mes: (precio hoy / precio mes anterior) - 1. */
  function rentabilidades(tabla) {
    const datos = [], fechas = [];
    for (let t = 1; t < tabla.datos.length; t++) {
      const fila = tabla.datos[t].map((p, j) => p / tabla.datos[t - 1][j] - 1);
      if (fila.every(Number.isFinite)) { datos.push(fila); fechas.push(tabla.fechas[t]); }
    }
    return { fechas, columnas: tabla.columnas.slice(), datos };
  }

  /** Devuelve {mu, cov} anuales: media × 12 y covarianza × 12 (ddof = 1, como pandas). */
  function estadisticas(rent) {
    const X = rent.datos, T = X.length, n = rent.columnas.length;
    const media = new Array(n).fill(0);
    for (const fila of X) for (let j = 0; j < n; j++) media[j] += fila[j] / T;
    const cov = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const fila of X)
      for (let i = 0; i < n; i++) {
        const di = fila[i] - media[i];
        for (let j = i; j < n; j++) cov[i][j] += di * (fila[j] - media[j]);
      }
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++) { cov[i][j] = cov[i][j] / (T - 1) * MESES_POR_ANO; cov[j][i] = cov[i][j]; }
    return { mu: media.map((m) => m * MESES_POR_ANO), cov };
  }

  /** La covarianza "traducida" a una escala de -1 a 1. */
  function correlaciones(cov) {
    const d = cov.map((f, i) => Math.sqrt(f[i]));
    return cov.map((f, i) => f.map((c, j) => (i === j ? 1 : c / (d[i] * d[j]))));
  }

  // ---------------------------------------------------------- 2. Medir una cartera
  const rentabilidadCartera = (w, mu) => punto(w, mu);
  const riesgoCartera = (w, cov) => Math.sqrt(Math.max(0, cuad(w, cov)));
  /** Ratio de Sharpe: rentabilidad extra (sobre el activo sin riesgo) por unidad de riesgo. */
  const sharpe = (w, mu, cov, rf) => (rentabilidadCartera(w, mu) - rf) / riesgoCartera(w, cov);

  // ------------------------------------------------------------------ 3. Optimizar
  // Reglas que cumplen todas las carteras:
  //   - cada peso entre 0 y un máximo (sin posiciones cortas; por defecto hasta el 100 %)
  //   - los pesos suman 1 (se invierte el 100 % del dinero)
  /** Con n activos no se puede poner un máximo menor que 1/n (no sumarían 100 %). */
  const limitePosible = (maximo, n) => Math.min(1, Math.max(maximo, 1 / n + 1e-9));

  /** Resuelve un sistema lineal pequeño (eliminación de Gauss con pivote). */
  function resolver(A, b) {
    const n = b.length, M = A.map((f, i) => f.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[p][c])) p = f;
      [M[c], M[p]] = [M[p], M[c]];
      const piv = M[c][c] || 1e-300;
      for (let f = c + 1; f < n; f++) {
        const k = M[f][c] / piv;
        if (k) for (let j = c; j <= n; j++) M[f][j] -= k * M[c][j];
      }
    }
    const x = new Array(n).fill(0);
    for (let f = n - 1; f >= 0; f--) {
      let s = M[f][n];
      for (let j = f + 1; j < n; j++) s -= M[f][j] * x[j];
      x[f] = s / (M[f][f] || 1e-300);
    }
    return x;
  }

  /**
   * El "motor": busca los pesos que hacen lo más pequeño posible
   *     wᵀ Σ w  −  λ · (w · μ)
   * con pesos entre 0 y 'tope' que suman 1.
   * λ = 0 da la cartera de mínimo riesgo; cuanto mayor es λ, más se premia la
   * rentabilidad y más arriba se sube por la frontera eficiente.
   * Método de "conjunto activo": se prueba qué activos quedan en 0 o en el tope y,
   * con el resto libres, la mejor solución sale de resolver un sistema de ecuaciones.
   */
  function motor(cov, mu, lambda, tope) {
    const n = cov.length;
    // Un pelín de "colchón" en la diagonal por si dos activos son casi idénticos.
    const traza = cov.reduce((s, f, i) => s + f[i], 0);
    const eps = 1e-12 * (traza / n || 1);
    const Q = cov.map((f, i) => f.map((c, j) => 2 * c + (i === j ? 2 * eps : 0)));
    const c = mu.map((m) => -lambda * m);
    let w = new Array(n).fill(1 / n);
    const fijo = new Array(n).fill(0);   // 0 libre, -1 en el suelo (0), +1 en el tope
    for (let iter = 0; iter < 200 + 20 * n; iter++) {
      const g = matVec(Q, w).map((x, i) => x + c[i]);
      const libres = [];
      for (let i = 0; i < n; i++) if (!fijo[i]) libres.push(i);
      let d = new Array(n).fill(0), nu;
      if (libres.length) {
        // [Q_LL 1; 1ᵀ 0] [d; ν] = [-g_L; 0]
        const m = libres.length;
        const K = Array.from({ length: m + 1 }, () => new Array(m + 1).fill(0));
        const rhs = new Array(m + 1).fill(0);
        libres.forEach((i, a) => {
          libres.forEach((j, b) => { K[a][b] = Q[i][j]; });
          K[a][m] = 1; K[m][a] = 1; rhs[a] = -g[i];
        });
        const sol = resolver(K, rhs);
        libres.forEach((i, a) => { d[i] = sol[a]; });
        nu = sol[m];
      }
      const paso = Math.sqrt(punto(d, d));
      if (paso < 1e-13) {
        // ¿Conviene soltar algún activo de su límite? (multiplicadores con el signo equivocado)
        if (nu === undefined) {
          // Todos en un límite: ν puede ser cualquiera entre estos dos valores.
          let bajo = -Infinity, alto = Infinity;
          for (let i = 0; i < n; i++) {
            if (fijo[i] === -1) bajo = Math.max(bajo, -g[i]);
            else alto = Math.min(alto, -g[i]);
          }
          nu = bajo <= alto ? bajo : (bajo + alto) / 2;
        }
        let peor = -1, valor = 1e-12;
        for (let i = 0; i < n; i++) {
          const r = g[i] + nu;
          const mal = fijo[i] === -1 ? -r : fijo[i] === 1 ? r : 0;
          if (mal > valor) { valor = mal; peor = i; }
        }
        if (peor < 0) break;
        fijo[peor] = 0;
        continue;
      }
      // Avanzar lo más posible sin salirse de [0, tope]
      let alfa = 1, bloquea = -1, lado = 0;
      for (const i of libres) {
        if (d[i] < -1e-15) {
          const a = -w[i] / d[i];
          if (a < alfa) { alfa = a; bloquea = i; lado = -1; }
        } else if (d[i] > 1e-15) {
          const a = (tope - w[i]) / d[i];
          if (a < alfa) { alfa = a; bloquea = i; lado = 1; }
        }
      }
      alfa = Math.max(0, alfa);
      for (const i of libres) w[i] += alfa * d[i];
      if (bloquea >= 0) { fijo[bloquea] = lado; w[bloquea] = lado === -1 ? 0 : tope; }
    }
    w = w.map((x) => Math.min(tope, Math.max(0, x)));
    const s = suma(w);
    return w.map((x) => x / s);
  }

  /** La cartera con la menor volatilidad posible. */
  function minimoRiesgo(cov, maximo = 1) {
    return motor(cov, new Array(cov.length).fill(0), 0, limitePosible(maximo, cov.length));
  }

  /** La mayor rentabilidad alcanzable con el máximo por activo: se llena primero
   *  el que más rinde hasta el tope, luego el siguiente, y así. */
  function rentabilidadMaximaPosible(mu, maximo = 1) {
    const orden = mu.slice().sort((a, b) => b - a), tope = limitePosible(maximo, mu.length);
    let queda = 1, total = 0;
    for (const m of orden) {
      const p = Math.min(tope, queda);
      total += p * m; queda -= p;
      if (queda <= 1e-12) break;
    }
    return total;
  }

  /** λ suficientemente grande como para llegar arriba del todo de la frontera. */
  function lambdaMaximo(mu, cov, tope) {
    const rmax = rentabilidadMaximaPosible(mu, tope);
    let L = 1;
    for (let k = 0; k < 60; k++) {
      const w = motor(cov, mu, L, tope);
      if (punto(w, mu) >= rmax - 1e-10) break;
      L *= 2;
    }
    return L;
  }

  /** Busca por bisección el λ que cumple una condición que va de "sí" a "no" al subir λ. */
  function biseccion(cumple, L) {
    let a = 0, b = L;
    for (let k = 0; k < 80 && b - a > 1e-14 * (1 + b); k++) {
      const m = (a + b) / 2;
      if (cumple(m)) a = m; else b = m;
    }
    return a;
  }

  /** Menor riesgo posible que consiga AL MENOS la rentabilidad 'objetivo'. */
  function carteraParaObjetivo(mu, cov, objetivo, maximo = 1) {
    const tope = limitePosible(maximo, mu.length);
    const w0 = motor(cov, mu, 0, tope);
    if (punto(w0, mu) >= objetivo) return w0;
    const L = lambdaMaximo(mu, cov, tope);
    const wL = motor(cov, mu, L, tope);
    if (punto(wL, mu) <= objetivo) return wL;
    // λ más pequeño cuya rentabilidad llega al objetivo
    let a = 0, b = L;
    for (let k = 0; k < 100 && b - a > 1e-15 * (1 + b); k++) {
      const m = (a + b) / 2;
      if (punto(motor(cov, mu, m, tope), mu) >= objetivo) b = m; else a = m;
    }
    return motor(cov, mu, b, tope);
  }

  /** La cartera con el mejor ratio de Sharpe. Está siempre sobre la frontera, así que
   *  se recorre la frontera (con λ) buscando el punto de mejor Sharpe (sección áurea). */
  function maximoSharpe(mu, cov, rf, maximo = 1) {
    const tope = limitePosible(maximo, mu.length);
    const L = lambdaMaximo(mu, cov, tope);
    const f = (u) => { const w = motor(cov, mu, L * u, tope); return { w, s: sharpe(w, mu, cov, rf) }; };
    // Primero un barrido grueso para no quedarse en un falso máximo, luego afinar.
    const N = 40;
    let mejorK = 0, mejor = f(0);
    for (let k = 1; k <= N; k++) {
      const u = (k / N) ** 3;
      const r = f(u);
      if (r.s > mejor.s) { mejor = r; mejorK = k; }
    }
    let a = (Math.max(0, mejorK - 1) / N) ** 3, b = (Math.min(N, mejorK + 1) / N) ** 3;
    const fi = (Math.sqrt(5) - 1) / 2;
    let x1 = b - fi * (b - a), x2 = a + fi * (b - a), f1 = f(x1), f2 = f(x2);
    for (let k = 0; k < 90 && b - a > 1e-13; k++) {
      if (f1.s < f2.s) { a = x1; x1 = x2; f1 = f2; x2 = a + fi * (b - a); f2 = f(x2); }
      else { b = x2; x2 = x1; f2 = f1; x1 = b - fi * (b - a); f1 = f(x1); }
    }
    for (const r of [f1, f2]) if (r.s > mejor.s) mejor = r;
    return mejor.w;
  }

  /** La cartera que MÁS rinde sin pasarse de un riesgo (volatilidad) máximo.
   *  Es la pregunta al revés que carteraParaObjetivo: fijamos el riesgo y buscamos
   *  la mayor rentabilidad. */
  function maximaRentabilidadConRiesgo(mu, cov, riesgoMax, inicio = null, maximo = 1) {
    const tope = limitePosible(maximo, mu.length);
    const L = lambdaMaximo(mu, cov, tope);
    let w;
    if (riesgoCartera(motor(cov, mu, L, tope), cov) <= riesgoMax) w = motor(cov, mu, L, tope);
    else {
      const l = biseccion((m) => riesgoCartera(motor(cov, mu, m, tope), cov) <= riesgoMax, L);
      w = motor(cov, mu, l, tope);
    }
    // Seguridad: si no mejora el punto de partida (y este cumple el máximo), nos quedamos con él.
    if (inicio) {
      const w0 = inicio.slice();
      const cumple = Math.max(...w0) <= tope + 1e-9;
      if (cumple && (punto(w, mu) < punto(w0, mu) || riesgoCartera(w, cov) > riesgoMax + 1e-6)) {
        const s = suma(w0);
        return w0.map((x) => x / s);
      }
    }
    return w;
  }

  /** Recorre rentabilidades objetivo desde la de mínimo riesgo hasta la máxima posible.
   *  Para cada una busca la cartera de menor riesgo. Unir esos puntos dibuja la frontera. */
  function fronteraEficiente(mu, cov, puntos = 40, maximo = 1) {
    const wMin = minimoRiesgo(cov, maximo);
    const desde = punto(wMin, mu);
    const hasta = rentabilidadMaximaPosible(mu, maximo) - 1e-6;
    if (hasta <= desde + 1e-9) return [wMin];
    const F = [wMin];
    for (let k = 1; k < puntos; k++) {
      const r = desde + (hasta - desde) * k / (puntos - 1);
      F.push(carteraParaObjetivo(mu, cov, r, maximo));
    }
    return F;
  }

  // ---------------------------------------------------- carteras al azar (la nube)
  /** Generador de números al azar con semilla (siempre la misma nube). */
  function azar(semilla) {
    let s = semilla >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(r) {
    let u = 0; while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  }
  function gamma(r, a) {           // Marsaglia–Tsang
    if (a < 1) return gamma(r, a + 1) * Math.pow(r() || 1e-300, 1 / a);
    const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = normal(r); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = r();
      if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  /** Repartos al azar que suman 100 % (Dirichlet). Mezclamos repartos uniformes con
   *  otros más concentrados para que la nube llegue también a las esquinas. */
  function carterasAleatorias(n, cuantas = 3000, semilla = 42) {
    const r = azar(semilla), W = [];
    for (let k = 0; k < cuantas; k++) {
      const a = k < Math.floor(cuantas / 2) ? 1 : 0.3;
      const g = Array.from({ length: n }, () => gamma(r, a));
      const s = suma(g);
      W.push(g.map((x) => x / s));
    }
    return W;
  }

  /** Rentabilidad y riesgo de muchas carteras a la vez. */
  function medirMuchas(W, mu, cov) {
    return { rent: W.map((w) => punto(w, mu)), riesgo: W.map((w) => riesgoCartera(w, cov)) };
  }

  // ------------------------------------- 4. El camino: evolución del dinero y caídas
  /** Fin del mes anterior a una fecha "AAAA-MM-DD". */
  function finMesAnterior(fecha) {
    const [a, m] = fecha.split("-").map(Number);
    const d = new Date(Date.UTC(a, m - 1, 0));
    return d.toISOString().slice(0, 10);
  }

  /** Valor de una cartera mes a mes, empezando con 'inicial' €. Rebalanceo mensual:
   *  cada mes se vuelve al reparto elegido. Devuelve {fechas, valores}. */
  function evolucion(rent, w, inicial = 10000) {
    const fechas = [finMesAnterior(rent.fechas[0])].concat(rent.fechas);
    const valores = [inicial];
    let v = inicial;
    for (const fila of rent.datos) { v *= 1 + punto(fila, w); valores.push(v); }
    return { fechas, valores };
  }

  /** En cada mes, cuánto se está por debajo del máximo anterior (0 = en máximos). */
  function caidas(serie) {
    let max = -Infinity;
    return serie.valores.map((v) => { max = Math.max(max, v); return v / max - 1; });
  }

  const mesesEntre = (a, b) => {
    const [ya, ma] = a.split("-").map(Number), [yb, mb] = b.split("-").map(Number);
    return (yb - ya) * 12 + (mb - ma);
  };

  /** La peor caída desde un máximo y cuánto se tardó en recuperarlo. */
  function peorCaida(serie) {
    const c = caidas(serie), v = serie.valores, f = serie.fechas;
    let iv = 0;
    for (let i = 1; i < c.length; i++) if (c[i] < c[iv]) iv = i;
    let ip = 0;
    for (let i = 1; i <= iv; i++) if (v[i] > v[ip]) ip = i;
    let ir = -1;
    for (let i = iv; i < v.length; i++) if (v[i] >= v[ip]) { ir = i; break; }
    return {
      caida: c[iv], pico: f[ip], valle: f[iv],
      recuperado: ir >= 0 ? f[ir] : null,
      meses_recuperar: ir >= 0 ? mesesEntre(f[iv], f[ir]) : null,
    };
  }

  const Mates = {
    MESES_POR_ANO, punto, matVec, cuad, suma, rentabilidades, estadisticas, correlaciones,
    rentabilidadCartera, riesgoCartera, sharpe, limitePosible, minimoRiesgo, maximoSharpe,
    carteraParaObjetivo, maximaRentabilidadConRiesgo, rentabilidadMaximaPosible,
    fronteraEficiente, carterasAleatorias, medirMuchas, evolucion, caidas, peorCaida,
    mesesEntre, finMesAnterior,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Mates;
  else raiz.Mates = Mates;
})(typeof window !== "undefined" ? window : globalThis);
