/*
 * Gráficos de Marcowitz dibujados a mano en SVG, con el estilo «Plano + cifra»:
 * ejes crema finos, rejilla en línea marina, etiquetas mono, nombres en cajitas que
 * no se pisan. Cada función devuelve {svg, puntos, modo} y Graficos.montar() lo
 * pone en la página con su globo de valores (pasar el ratón o tocar).
 */
(function (raiz) {
  "use strict";
  const C = {
    fondo: "#0E1A2E", superficie: "#132339", linea: "#22324D", texto: "#EEEAE1",
    secundario: "#93A2BA", lima: "#C6F25E", azulMedio: "#5D7499", azulOscuro: "#3A4E6E",
  };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const coma = (x, d = 1) => x.toFixed(d).replace(".", ",");
  const miles = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const anchoTexto = (t, tam = 11) => t.length * tam * 0.6;

  /** Marcas "redondas" para un eje (1, 2, 2,5 o 5 × 10^k). */
  function marcas(min, max, cuantas = 6) {
    if (!(max > min)) { max = min + 1; }
    const paso0 = (max - min) / cuantas, pot = Math.pow(10, Math.floor(Math.log10(paso0)));
    const paso = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((p) => p >= paso0) || 10 * pot;
    const out = [];
    for (let v = Math.ceil(min / paso - 1e-9) * paso; v <= max + 1e-9 * paso; v += paso) out.push(+v.toFixed(12));
    return out;
  }
  const rango = (vals, aire = 0.05) => {
    let a = Math.min(...vals), b = Math.max(...vals);
    if (a === b) { a -= Math.abs(a) * 0.1 || 1; b += Math.abs(b) * 0.1 || 1; }
    const d = (b - a) * aire;
    return [a - d, b + d];
  };
  const pctEje = (v, paso) => (v * 100).toFixed(paso < 0.01 ? 1 : 0).replace(".", ",") + " %";

  /** Ejes de plano: devuelve escalas y el SVG de rejilla + ejes + títulos. */
  function ejes(o) {
    const { ancho, alto, m } = o;
    const X = (v) => m.l + (v - o.x[0]) / (o.x[1] - o.x[0]) * (ancho - m.l - m.r);
    const Y = (v) => alto - m.b - (v - o.y[0]) / (o.y[1] - o.y[0]) * (alto - m.t - m.b);
    let s = "";
    const tY = o.marcasY || marcas(o.y[0], o.y[1], o.nY || 5);
    const pasoY = tY.length > 1 ? tY[1] - tY[0] : 1;
    for (const v of tY) {
      const y = Y(v);
      s += `<line x1="${m.l}" x2="${ancho - m.r}" y1="${y}" y2="${y}" stroke="${C.linea}" stroke-width="1"/>`;
      s += `<line x1="${m.l - 4}" x2="${m.l}" y1="${y}" y2="${y}" stroke="${C.texto}" stroke-width="1.2"/>`;
      s += `<text x="${m.l - 8}" y="${y + 3.5}" text-anchor="end" font-size="11" fill="${C.secundario}">${esc(o.fmtY(v, pasoY))}</text>`;
    }
    const tX = o.marcasX || marcas(o.x[0], o.x[1], o.nX || 6).map((v) => ({ v, t: o.fmtX(v) }));
    let ultimo = -1e9;
    for (const { v, t } of tX) {
      const x = X(v);
      if (x < m.l - 1 || x > ancho - m.r + 1) continue;
      if (o.rejillaX !== false) s += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${alto - m.b}" stroke="${C.linea}" stroke-width="1"/>`;
      s += `<line x1="${x}" x2="${x}" y1="${alto - m.b}" y2="${alto - m.b + 4}" stroke="${C.texto}" stroke-width="1.2"/>`;
      if (x - ultimo > anchoTexto(t) + 10) {
        s += `<text x="${x}" y="${alto - m.b + 17}" text-anchor="middle" font-size="11" fill="${C.secundario}">${esc(t)}</text>`;
        ultimo = x;
      }
    }
    s += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${alto - m.b}" stroke="${C.texto}" stroke-width="1.2"/>`;
    s += `<line x1="${m.l}" x2="${ancho - m.r}" y1="${alto - m.b}" y2="${alto - m.b}" stroke="${C.texto}" stroke-width="1.2"/>`;
    if (o.tituloY) s += `<text x="${m.l}" y="${m.t - 10}" font-size="10.5" fill="${C.secundario}" letter-spacing=".06em">${esc(o.tituloY)}</text>`;
    if (o.tituloX) s += `<text x="${ancho - m.r}" y="${alto - m.b + 34}" text-anchor="end" font-size="10.5" fill="${C.secundario}" letter-spacing=".06em">${esc(o.tituloX)}</text>`;
    return { X, Y, svg: s };
  }

  const abrir = (ancho, alto) => `<svg viewBox="0 0 ${ancho} ${alto}" width="${ancho}" height="${alto}" xmlns="http://www.w3.org/2000/svg" role="img">`;

  /** Cajita mono con borde (nombres, cotas). */
  function caja(x, y, texto, color = C.texto, borde = C.linea, anclaje = "middle", tam = 11) {
    const w = anchoTexto(texto, tam) + 10, h = tam + 9;
    const x0 = anclaje === "start" ? x : anclaje === "end" ? x - w : x - w / 2;
    return `<rect x="${x0}" y="${y - h / 2}" width="${w}" height="${h}" fill="${C.fondo}" stroke="${borde}" stroke-width="1"/>` +
      `<text x="${x0 + w / 2}" y="${y + tam * 0.36}" text-anchor="middle" font-size="${tam}" fill="${color}">${esc(texto)}</text>`;
  }

  /** Nombres de los puntos en cajitas que no se pisan entre ellas ni tapan otros puntos. */
  function etiquetar(px, py, nombres, obstaculos = [], limites = null) {
    const huecos = [[0, -22], [0, 22], [50, 0], [-50, 0], [54, -28], [-54, -28], [54, 28], [-54, 28],
      [78, -50], [-78, -50], [78, 50], [-78, 50], [100, 0], [-100, 0], [0, -58], [0, 58]];
    const obst = px.map((x, i) => [x, py[i]]).concat(obstaculos);
    const cajas = [];
    let s = "";
    const orden = px.map((_, i) => i).sort((a, b) => py[a] - py[b]);
    for (const i of orden) {
      const w = anchoTexto(nombres[i]) + 14, h = 22;
      let elegido = huecos[huecos.length - 1];
      for (const [dx, dy] of huecos) {
        const cx = px[i] + dx, cy = py[i] + dy;
        if (limites && (cx - w / 2 < limites[0] || cx + w / 2 > limites[1] || cy - h / 2 < limites[2] || cy + h / 2 > limites[3])) continue;
        const pisaCaja = cajas.some(([a, b, bw]) => Math.abs(cx - a) < (w + bw) / 2 && Math.abs(cy - b) < h);
        const pisaPunto = obst.some(([ox, oy]) => Math.abs(cx - ox) < w / 2 + 6 && Math.abs(cy - oy) < h / 2 + 6);
        if (!pisaCaja && !pisaPunto) { elegido = [dx, dy]; break; }
      }
      const [dx, dy] = elegido, cx = px[i] + dx, cy = py[i] + dy;
      cajas.push([cx, cy, w]);
      // rayita desde el punto hasta el borde de la caja
      const ex = Math.abs(dx) < 1 ? cx : cx - Math.sign(dx) * (w / 2 - 6);
      const ey = Math.abs(dx) < 1 ? cy - Math.sign(dy) * 11 : cy;
      const d = Math.hypot(ex - px[i], ey - py[i]);
      if (d > 8) {
        const k = 4 / d;
        s += `<line x1="${px[i] + (ex - px[i]) * k}" y1="${py[i] + (ey - py[i]) * k}" x2="${ex}" y2="${ey}" stroke="${C.secundario}" stroke-width="1"/>`;
      }
      s += caja(cx, cy, nombres[i], C.texto, C.linea);
    }
    return s;
  }

  /** Nombres al final de cada línea, separados para que no se pisen. */
  function etiquetasFinales(x, ys, textos, colores, conCaja = false) {
    const orden = ys.map((_, i) => i).sort((a, b) => ys[b] - ys[a]);   // de abajo (y px grande) arriba
    const pos = {};
    let ultimo = 1e9;
    const sep = conCaja ? 24 : 15;
    for (const i of orden) { pos[i] = Math.min(ys[i], ultimo - sep); ultimo = pos[i]; }
    let s = "";
    for (const i of orden) {
      if (Math.abs(pos[i] - ys[i]) > 2) s += `<line x1="${x + 2}" y1="${ys[i]}" x2="${x + 7}" y2="${pos[i]}" stroke="${colores[i]}" stroke-width="1"/>`;
      s += conCaja ? caja(x + 8, pos[i], textos[i], colores[i], colores[i], "start")
        : `<text x="${x + 9}" y="${pos[i] + 4}" font-size="11" fill="${colores[i]}">${esc(textos[i])}</text>`;
    }
    return s;
  }

  // ---------------------------------------------------------------- fechas
  const tiempo = (f) => Number(f.slice(0, 4)) + (Number(f.slice(5, 7)) - 1) / 12;
  const mmaaaa = (f) => `${f.slice(5, 7)}/${f.slice(0, 4)}`;
  function marcasAnos(t0, t1, ancho) {
    const anos = t1 - t0, cabe = Math.max(2, Math.floor(ancho / 60));
    const paso = [1, 2, 5, 10].find((p) => anos / p <= cabe) || 10;
    const out = [];
    for (let a = Math.ceil(t0); a <= t1; a++) if (a % paso === 0) out.push({ v: a, t: String(a) });
    return out;
  }

  // ============================================================ FIG. 1 / FIG. 5: líneas
  /** series: [{nombre, valores, color, grosor}] sobre las mismas fechas. */
  function lineas(o) {
    const { ancho, fechas, series } = o;
    const alto = o.alto || 420;
    const largo = Math.max(...series.map((s) => (o.etiquetaFinal ? o.etiquetaFinal(s) : s.nombre).length));
    const m = { l: o.margenIzq || 52, r: o.margenDer !== undefined ? o.margenDer : Math.min(220, anchoTexto("x".repeat(largo)) + (o.cajas ? 30 : 20)), t: 26, b: o.sinEjeX ? 10 : 40 };
    const t = fechas.map(tiempo);
    const todos = series.flatMap((s) => s.valores);
    const e = ejes({ ancho, alto, m, x: [t[0], t[t.length - 1]], y: o.rangoY || rango(todos, 0.06), nY: o.nY || 5,
      marcasX: marcasAnos(t[0], t[t.length - 1], ancho - m.l - m.r), fmtX: String, fmtY: o.fmtY, tituloY: o.tituloY,
      tituloX: o.tituloX });
    let s = abrir(ancho, alto) + e.svg;
    if (o.lineaCero) s += `<line x1="${m.l}" x2="${ancho - m.r}" y1="${e.Y(0)}" y2="${e.Y(0)}" stroke="${C.secundario}" stroke-width="1" stroke-dasharray="3 3"/>`;
    for (const se of series) {
      const d = se.valores.map((v, i) => `${i ? "L" : "M"}${e.X(t[i]).toFixed(1)},${e.Y(v).toFixed(1)}`).join("");
      if (se.relleno) s += `<path d="${d}L${e.X(t[t.length - 1])},${e.Y(0)}L${e.X(t[0])},${e.Y(0)}Z" fill="rgba(238,234,225,.10)"/>`;
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.grosor || 1.4}" stroke-linejoin="round"/>`;
    }
    if (o.etiquetas !== false) {
      const finales = series.map((se) => e.Y(se.valores[se.valores.length - 1]));
      s += etiquetasFinales(ancho - m.r, finales, series.map((se) => (o.etiquetaFinal ? o.etiquetaFinal(se) : se.nombre)),
        series.map((se) => se.color), o.cajas);
    }
    s += `<line class="guia" x1="0" x2="0" y1="${m.t}" y2="${alto - m.b}" stroke="${C.lima}" stroke-width="1" opacity="0"/>`;
    s += "</svg>";
    const puntos = fechas.map((f, i) => ({
      px: e.X(t[i]), py: m.t,
      html: `<span class="k">${mmaaaa(f)}</span><br>` + series.map((se) =>
        `<span style="color:${se.color}">${esc(se.nombre)}</span> ${esc(o.fmtGlobo(se.valores[i]))}`).join("<br>"),
    }));
    return { svg: s, puntos, modo: "x" };
  }

  // ============================================================ FIG. 2: dispersión
  function dispersion(o) {
    const { ancho, x, y, nombres } = o;
    const alto = o.alto || 340;
    const m = { l: 52, r: 16, t: 26, b: 44 };
    const rx = rango(x, 0.18), ry = rango(y, 0.2);
    const e = ejes({ ancho, alto, m, x: rx, y: ry, fmtX: (v) => pctEje(v, 0.01), fmtY: pctEje, tituloX: o.tituloX, tituloY: o.tituloY, nX: Math.max(3, Math.floor(ancho / 90)) });
    let s = abrir(ancho, alto) + e.svg;
    const px = x.map(e.X), py = y.map(e.Y);
    px.forEach((p, i) => { s += `<rect x="${p - 4.5}" y="${py[i] - 4.5}" width="9" height="9" fill="${C.texto}"/>`; });
    s += etiquetar(px, py, nombres, [], [m.l, ancho - m.r + 10, m.t - 6, alto - m.b]);
    s += "</svg>";
    return { svg: s, modo: "cerca", puntos: px.map((p, i) => ({ px: p, py: py[i], html: `${esc(nombres[i])}<br><span class="k">rent.</span> ${coma(y[i] * 100)} % · <span class="k">oscila</span> ${coma(x[i] * 100)} %` })) };
  }

  // ============================================================ FIG. 3: correlaciones
  function mezcla(a, b, t) {
    const h = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
    const A = h(a), B = h(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`;
  }
  function calor(o) {
    const { ancho, nombres, corr } = o, n = nombres.length;
    const izq = Math.min(110, anchoTexto("x".repeat(Math.max(...nombres.map((x) => x.length)))) + 12);
    const lado = Math.max(18, Math.min(72, (ancho - izq - 6) / n));
    const arriba = 8, alto = arriba + lado * n + 70;
    let s = abrir(ancho, alto);
    const tam = lado >= 44 ? 11 : lado >= 30 ? 9.5 : 0;
    for (let i = 0; i < n; i++) {
      s += `<text x="${izq - 8}" y="${arriba + lado * i + lado / 2 + 4}" text-anchor="end" font-size="11" fill="${C.secundario}">${esc(nombres[i])}</text>`;
      for (let j = 0; j < n; j++) {
        const c = corr[i][j];
        const col = c >= 0 ? mezcla(C.superficie, C.lima, c) : mezcla(C.superficie, C.texto, -c);
        const x = izq + lado * j, y = arriba + lado * i;
        s += `<rect x="${x + 1}" y="${y + 1}" width="${lado - 2}" height="${lado - 2}" fill="${col}"/>`;
        if (tam) s += `<text x="${x + lado / 2}" y="${y + lado / 2 + tam * 0.36}" text-anchor="middle" font-size="${tam}" fill="${Math.abs(c) > 0.55 ? C.fondo : C.texto}">${coma(c, 2)}</text>`;
      }
    }
    // nombres de abajo, girados
    for (let j = 0; j < n; j++) {
      const x = izq + lado * j + lado / 2, y = arriba + lado * n + 8;
      s += `<text transform="translate(${x + 3},${y}) rotate(45)" font-size="11" fill="${C.secundario}">${esc(nombres[j])}</text>`;
    }
    s += "</svg>";
    const puntos = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j)
      puntos.push({ px: izq + lado * j + lado / 2, py: arriba + lado * i + lado / 2, html: `${esc(nombres[i])} · ${esc(nombres[j])}<br><span class="k">correlación</span> ${coma(corr[i][j], 2)}` });
    return { svg: s, puntos, modo: "cerca", radio: lado / 2 };
  }

  // ============================================================ FIG. 4: frontera
  function frontera(o) {
    const { ancho } = o;
    const alto = o.alto || (ancho < 520 ? 440 : 560);
    const m = { l: 52, r: 16, t: 26, b: 44 };
    const xs = o.nube.riesgo.concat(o.vF, o.vol, o.extras.map((p) => p.v));
    const ys = o.nube.rent.concat(o.rF, o.mu, o.extras.map((p) => p.r));
    const e = ejes({ ancho, alto, m, x: rango(xs, 0.06), y: rango(ys, 0.08), fmtX: (v) => pctEje(v, 0.01), fmtY: pctEje,
      tituloX: "RIESGO (OSCILACIÓN ANUAL)", tituloY: "RENTABILIDAD MEDIA ANUAL", nX: Math.max(3, Math.floor(ancho / 90)) });
    let s = abrir(ancho, alto) + e.svg;
    // nube de carteras al azar
    let nube = "";
    o.nube.riesgo.forEach((v, i) => { nube += `M${(e.X(v) - 1.6).toFixed(1)},${(e.Y(o.nube.rent[i]) - 1.6).toFixed(1)}h3.2v3.2h-3.2z`; });
    s += `<path d="${nube}" fill="${C.secundario}" opacity=".32"/>`;
    // la frontera, que se dibuja al aparecer
    const d = o.vF.map((v, i) => `${i ? "L" : "M"}${e.X(v).toFixed(1)},${e.Y(o.rF[i]).toFixed(1)}`).join("");
    s += `<path class="trazo-frontera" pathLength="1" d="${d}" fill="none" stroke="${C.lima}" stroke-width="2"/>`;
    // activos sueltos (cuadrados huecos)
    const px = o.vol.map(e.X), py = o.mu.map(e.Y);
    px.forEach((p, i) => { s += `<rect x="${p - 4}" y="${py[i] - 4}" width="8" height="8" fill="none" stroke="${C.texto}" stroke-width="1.5"/>`; });
    // carteras famosas (aspas)
    for (const f of o.famosas) {
      const x = e.X(f.v), y = e.Y(f.r);
      s += `<path d="M${x - 5},${y - 5}L${x + 5},${y + 5}M${x - 5},${y + 5}L${x + 5},${y - 5}" stroke="${C.texto}" stroke-width="1.5"/>`;
    }
    const obst = [];
    // seleccionada (círculo lima)
    const sel = o.seleccionada;
    if (sel) { const x = e.X(sel.v), y = e.Y(sel.r); obst.push([x, y]); s += `<circle cx="${x}" cy="${y}" r="8" fill="none" stroke="${C.lima}" stroke-width="2"/>`; }
    // tu cartera (A) y la posible con tu mismo riesgo (B)
    if (o.mia) {
      const ax = e.X(o.mia.v), ay = e.Y(o.mia.r);
      obst.push([ax, ay]);
      if (o.posible && o.posible.r - o.mia.r > 0.0005) {
        const bx = e.X(o.posible.v), by = e.Y(o.posible.r);
        obst.push([bx, by]);
        const ang = Math.atan2(by - ay, bx - ax), L = Math.hypot(bx - ax, by - ay);
        const fx = ax + Math.cos(ang) * (L - 7), fy = ay + Math.sin(ang) * (L - 7);
        s += `<line x1="${ax}" y1="${ay}" x2="${fx}" y2="${fy}" stroke="${C.lima}" stroke-width="1.5" stroke-dasharray="5 4"/>`;
        s += `<path d="M${fx},${fy}l${-8 * Math.cos(ang - 0.45)},${-8 * Math.sin(ang - 0.45)}M${fx},${fy}l${-8 * Math.cos(ang + 0.45)},${-8 * Math.sin(ang + 0.45)}" stroke="${C.lima}" stroke-width="1.5" fill="none"/>`;
        s += `<circle cx="${bx}" cy="${by}" r="4.5" fill="${C.lima}"/>`;
        const tB = o.posible.texto;
        const wB = anchoTexto(tB) + 10;
        const cxB = Math.max(m.l + 4, Math.min(bx - 30 - wB, ancho - m.r - wB)), cyB = Math.max(m.t + 12, by - 40);
        s += `<line x1="${bx - 4}" y1="${by - 3}" x2="${cxB + wB}" y2="${cyB}" stroke="${C.lima}" stroke-width="1"/>` + caja(cxB, cyB, tB, C.lima, C.lima, "start");
      }
      s += `<circle cx="${ax}" cy="${ay}" r="4.5" fill="${C.texto}"/>`;
      const tA = o.mia.texto, wA = anchoTexto(tA) + 10;
      const cxA = Math.min(ax + 40, ancho - m.r - wA), cyA = Math.min(ay + 46, alto - m.b - 14);
      s += `<line x1="${ax + 4}" y1="${ay + 3}" x2="${cxA}" y2="${cyA}" stroke="${C.texto}" stroke-width="1"/>` + caja(cxA, cyA, tA, C.texto, C.texto, "start");
    }
    s += etiquetar(px, py, o.nombres, obst, [m.l, ancho - m.r + 10, m.t - 6, alto - m.b]);
    s += "</svg>";
    const puntos = px.map((p, i) => ({ px: p, py: py[i], html: `${esc(o.nombres[i])}<br><span class="k">rent.</span> ${coma(o.mu[i] * 100)} % · <span class="k">oscila</span> ${coma(o.vol[i] * 100)} %` }))
      .concat(o.famosas.map((f) => ({ px: e.X(f.v), py: e.Y(f.r), html: `${esc(f.nombre)}<br><span class="k">rent.</span> ${coma(f.r * 100)} % · <span class="k">oscila</span> ${coma(f.v * 100)} %` })))
      .concat(o.extras.filter((p) => p.nombre).map((p) => ({ px: e.X(p.v), py: e.Y(p.r), html: `${esc(p.nombre)}<br><span class="k">rent.</span> ${coma(p.r * 100)} % · <span class="k">oscila</span> ${coma(p.v * 100)} %` })))
      .concat(o.vF.map((v, i) => ({ px: e.X(v), py: e.Y(o.rF[i]), lejos: true, html: `<span style="color:${C.lima}">Frontera</span><br><span class="k">rent.</span> ${coma(o.rF[i] * 100)} % · <span class="k">oscila</span> ${coma(v * 100)} %` })));
    return { svg: s, puntos, modo: "cerca" };
  }

  // ============================================================ montar con globo
  /** Pone el gráfico dentro de 'cont' (un .figura) y activa el globo de valores. */
  function montar(cont, g) {
    const lienzo = cont.querySelector(".lienzo");
    lienzo.innerHTML = g.svg;
    const svg = lienzo.querySelector("svg");
    let globo = cont.querySelector(".globo");
    if (!globo) { globo = document.createElement("div"); globo.className = "globo"; cont.appendChild(globo); }
    const guia = svg.querySelector(".guia");
    if (!g.puntos || !g.puntos.length) return;
    const mover = (ev) => {
      const r = svg.getBoundingClientRect(), esc_ = r.width / svg.viewBox.baseVal.width;
      const x = (ev.clientX - r.left) / esc_, y = (ev.clientY - r.top) / esc_;
      let mejor = null, dist = Infinity;
      for (const p of g.puntos) {
        const d = g.modo === "x" ? Math.abs(p.px - x) : Math.hypot(p.px - x, p.py - y) + (p.lejos ? 6 : 0);
        if (d < dist) { dist = d; mejor = p; }
      }
      const tope = g.modo === "x" ? 40 : (g.radio || 22);
      if (!mejor || dist > tope) { globo.classList.remove("ver"); if (guia) guia.setAttribute("opacity", "0"); return; }
      globo.innerHTML = mejor.html;
      if (guia) { guia.setAttribute("x1", mejor.px); guia.setAttribute("x2", mejor.px); guia.setAttribute("opacity", ".7"); }
      const rc = cont.getBoundingClientRect();
      const gx = r.left - rc.left + mejor.px * esc_, gy = r.top - rc.top + (g.modo === "x" ? y : mejor.py) * esc_;
      globo.classList.add("ver");
      const w = globo.offsetWidth, h = globo.offsetHeight;
      let left = gx + 14; if (left + w > rc.width - 4) left = gx - 14 - w;
      let top = gy - h - 12; if (top < 4) top = gy + 14;
      globo.style.left = Math.max(4, left) + "px"; globo.style.top = top + "px";
    };
    const salir = () => { globo.classList.remove("ver"); if (guia) guia.setAttribute("opacity", "0"); };
    svg.addEventListener("pointermove", mover);
    svg.addEventListener("pointerdown", mover);
    svg.addEventListener("pointerleave", salir);
  }

  raiz.Graficos = { C, lineas, dispersion, calor, frontera, montar, coma, miles, marcas };
})(window);
