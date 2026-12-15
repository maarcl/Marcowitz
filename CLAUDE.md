# Marcowitz (web app)

App personal de Marc (no programador, habla español) para comparar carteras de inversión
con datos históricos (teoría de Markowitz: rentabilidades medias + covarianzas → frontera
eficiente). **No predice nada.** Además de dar resultados, enseña las matemáticas (paneles
«Aprende»). Viene de una versión Python + Streamlit para Mac (15/12/2026 se pasó a web);
los cálculos se tradujeron a JavaScript y dan lo mismo (comparado con el Python original).

## Reglas
- Todo en español, sin jerga; lo técnico, siempre plegado. Marc quiere todo MUY sencillo.
- Sinceridad: si algo es mala idea o no se sabe, decirlo. Nunca «compra/vende»: observaciones.
- Repositorio PÚBLICO: nunca subir carteras, importes ni datos personales. La cartera, las
  listas y los ajustes viven solo en el navegador de cada aparato (localStorage `marcowitz.v1`).
- **Subir `VERSION` en sw.js en cada cambio.**

## Tecnología
- HTML + CSS + JS sin librerías ni compilación. Publicado con GitHub Pages (main, /root):
  https://maarcl.github.io/Marcowitz/ · instalable (PWA) en el Dock del Mac y en el iPhone.
- `js/mates.js`: μ, Σ, correlaciones, optimización. Motor propio: minimiza wᵀΣw − λ·μ·w con
  pesos entre 0 y el máximo que suman 1 (conjunto activo). λ=0 → mínimo riesgo; bisección en λ
  para una rentabilidad o un riesgo objetivo; máx. Sharpe = mejor punto de la frontera.
- `js/datos.js`: precios.json → series mensuales, paso a euros (÷ EURxxx=X del mes), empalme con
  un sustituto («Usar antes los datos de»), CSV importado (en euros, guardado en el aparato),
  limpiar cartera, guardado y copia (Compartir / Cargar copia, para pasar del Mac al iPhone).
- `js/diagnostico.js` (observaciones de Mi cartera), `js/aprende.js` (textos),
  `js/graficos.js` (gráficos SVG hechos a mano), `js/app.js` (pantallas y eventos).
- Precios: `.github/workflows/precios.yml` ejecuta `scripts/precios.py` (L-S 6:40 UTC): lee
  `tickers.txt`, pide a Yahoo (API chart, precio ajustado diario → último de cada mes, sin el mes
  en curso) y guarda `precios.json` con moneda e historial; añade solo los EURxxx=X que hagan falta.
  Para añadir un activo: Actions → «Actualizar precios» → Run workflow con el ticker
  (la app lleva ahí con un botón). Yahoo bloquea el navegador (CORS); por eso se hace en GitHub.
- Pruebas: `node pruebas/pruebas.js` (las 21 del Python original traducidas).

## Estilo (decidido por Marc, no cambiarlo por iniciativa propia)
«Plano + cifra»: papel milimetrado marino #0E1A2E, superficies #132339, líneas #22324D,
texto crema #EEEAE1, secundario #93A2BA y un ÚNICO acento lima #C6F25E (nada de cian, violeta
ni degradados). Instrument Sans (cifras enormes) + IBM Plex Mono (etiquetas), en `fuentes/`.
Cajetín MARCOWITZ, pestañas 01–04 (la activa en lima; en el iPhone, abajo), figuras con marco y
«FIG. n —», cotas A/B, barras de piezas segmentadas, listas 01, 02… Sin emojis. Las letras no
pisan los gráficos. Animaciones sutiles una sola vez; respeta «reducir movimiento».
Logo: el elegido por Marc (nube de carteras + frontera), en `iconos/`.

## Pendiente / ideas
- Agrupar por clase de activo, backtest, métodos robustos.
